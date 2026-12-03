import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { env } from './env.js'

mkdirSync(env.DATA_DIR, { recursive: true })

export const db = new DatabaseSync(join(env.DATA_DIR, 'danguy.db'))

db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    name TEXT NOT NULL,
    initials TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','chair','member')),
    unit TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    first_login INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    email TEXT NOT NULL,
    otp TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS member_profiles (
    user_id TEXT NOT NULL UNIQUE,
    dob TEXT,
    joined_date TEXT,
    phone TEXT,
    email TEXT,
    party_badge TEXT,
    avatar_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS awards (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    year TEXT NOT NULL,
    added_by TEXT,
    image_url TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS face_embeddings (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    vec BLOB NOT NULL,
    model_version TEXT NOT NULL DEFAULT 'v1',
    consent_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS face_requests (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    vec BLOB NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
    reviewed_by TEXT,
    reviewed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (user_id)
  );
  CREATE TABLE IF NOT EXISTS meetings (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    date_text TEXT NOT NULL,
    time_text TEXT NOT NULL,
    end_time_text TEXT,
    location TEXT NOT NULL,
    chair_user_id TEXT,
    chair_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'upcoming',
    agenda TEXT,
    has_minutes INTEGER NOT NULL DEFAULT 0,
    require_gps INTEGER NOT NULL DEFAULT 1,
    lat REAL,
    lng REAL,
    radius_meters REAL DEFAULT 200,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS meeting_invites (
    meeting_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'invited',
    PRIMARY KEY (meeting_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    method TEXT NOT NULL CHECK (method IN ('face','manual')),
    confidence REAL,
    lat REAL,
    lng REAL,
    distance_meters REAL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (meeting_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS absence_reports (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS recordings (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'queued',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS minutes (
    id TEXT PRIMARY KEY,
    meeting_id TEXT NOT NULL,
    recording_id TEXT,
    status TEXT NOT NULL DEFAULT 'processing',
    transcript TEXT,
    summary TEXT,
    sections_json TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS documents (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    file_path TEXT NOT NULL,
    file_name TEXT NOT NULL,
    mime TEXT,
    size INTEGER,
    uploaded_by TEXT,
    meeting_id TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT NOT NULL,
    actor_name TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    ip TEXT,
    detail TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON audit_logs (created_at);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_id ON audit_logs (actor_id);
  CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action);
`)

// Safe column migrations for existing databases
const migrations = [
  'ALTER TABLE meetings ADD COLUMN require_gps INTEGER NOT NULL DEFAULT 1',
  'ALTER TABLE meetings ADD COLUMN lat REAL',
  'ALTER TABLE meetings ADD COLUMN lng REAL',
  'ALTER TABLE meetings ADD COLUMN radius_meters REAL DEFAULT 200',
  'ALTER TABLE attendance ADD COLUMN lat REAL',
  'ALTER TABLE attendance ADD COLUMN lng REAL',
  'ALTER TABLE attendance ADD COLUMN distance_meters REAL',
  'ALTER TABLE minutes ADD COLUMN sections_json TEXT',
  'ALTER TABLE attendance ADD COLUMN liveness INTEGER',
  'ALTER TABLE face_requests ADD COLUMN model_version TEXT DEFAULT \'v1\'',
  'ALTER TABLE awards ADD COLUMN image_url TEXT',
  'ALTER TABLE meetings ADD COLUMN end_time_text TEXT',
  'ALTER TABLE users ADD COLUMN first_login INTEGER NOT NULL DEFAULT 0',
  'ALTER TABLE member_profiles ADD COLUMN avatar_url TEXT',
  'CREATE TABLE IF NOT EXISTS password_resets (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, email TEXT NOT NULL, otp TEXT NOT NULL, expires_at TEXT NOT NULL, used INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')))',
  'CREATE TABLE IF NOT EXISTS notification_reads (user_id TEXT NOT NULL, notif_id TEXT NOT NULL, read_at TEXT NOT NULL DEFAULT (datetime(\'now\')), PRIMARY KEY (user_id, notif_id))',
]
for (const sql of migrations) {
  try { db.exec(sql) } catch {}
}

// Cập nhật email mặc định cho các tài khoản demo (để có thể test quên mật khẩu ngay)
try {
  db.exec(`
    UPDATE member_profiles SET email = 'admin@danguy.vn' WHERE user_id = 'u-admin' AND (email IS NULL OR email = '');
    UPDATE member_profiles SET email = 'chair@danguy.vn' WHERE user_id = 'u-chair' AND (email IS NULL OR email = '');
    UPDATE member_profiles SET email = 'member@danguy.vn' WHERE user_id = 'u-member' AND (email IS NULL OR email = '');
    UPDATE member_profiles SET email = 'member2@danguy.vn' WHERE user_id = 'u-member2' AND (email IS NULL OR email = '');
    UPDATE member_profiles SET email = 'member3@danguy.vn' WHERE user_id = 'u-member3' AND (email IS NULL OR email = '');
  `)
} catch {}

// Migrate sang face service mới (InsightFace ArcFace v2): vector v1 (FaceNet 128-d)
// không khớp được ArcFace 512-d (không thể convert vector khác mô hình). Tất cả
// yêu cầu khuôn mặt chưa phải v2 được đóng lại (rejected) để người dùng quét lại.
try {
  db.exec("UPDATE face_requests SET status = 'rejected', reviewed_at = datetime('now') WHERE model_version IS NULL OR model_version <> 'v2'")
} catch {}

export type Row = Record<string, unknown>

type SqlValue = null | number | bigint | string | Uint8Array

export function q<T = Row>(sql: string, ...params: unknown[]): T[] {
  return db.prepare(sql).all(...params as SqlValue[]) as T[]
}

export function get<T = Row>(sql: string, ...params: unknown[]): T | undefined {
  return db.prepare(sql).get(...params as SqlValue[]) as T | undefined
}

export function run(sql: string, ...params: unknown[]): void {
  db.prepare(sql).run(...params as SqlValue[])
}
