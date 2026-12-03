import { randomUUID } from 'node:crypto'
import { env } from './env.js'
import { get, run, q } from './db.js'

export interface FaceMatch { userId: string | null; confidence: number }

const MODEL_VERSION = 'v2' // InsightFace ArcFace 512-d (v1: FaceNet 128-d, deprecated)

function vectorFromBlob(blob: Uint8Array): number[] {
  return Array.from(new Float32Array(blob.buffer.slice(blob.byteOffset, blob.byteOffset + blob.byteLength)))
}

function blobFromVector(vector: number[]): Buffer {
  return Buffer.from(new Float32Array(vector).buffer)
}

// Cosine similarity — vector đã L2-normalized, nên dot product = cosine.
function cosine(a: number[], b: number[]): number {
  if (a.length !== b.length) return 0
  let dot = 0
  for (let i = 0; i < a.length; i += 1) dot += (a[i] ?? 0) * (b[i] ?? 0)
  return dot
}

export function saveEmbedding(userId: string, vector: number[]): void {
  const id = randomUUID()
  run('DELETE FROM face_embeddings WHERE user_id = ?', userId)
  run('INSERT INTO face_embeddings (id, user_id, vec, model_version) VALUES (?, ?, ?, ?)', id, userId, blobFromVector(vector), MODEL_VERSION)
}

// Nhận diện thành công khi cosine >= FACE_MATCH_THRESHOLD (default 0.8).
export function matchEmbedding(vector: number[]): FaceMatch {
  const rows = q<{ user_id: string; vec: Uint8Array }>(
    'SELECT user_id, vec FROM face_embeddings WHERE model_version = ?',
    MODEL_VERSION,
  )
  let best: FaceMatch = { userId: null, confidence: 0 }
  for (const row of rows) {
    const sim = cosine(vector, vectorFromBlob(row.vec))
    if (sim > best.confidence) {
      best.confidence = sim
      best.userId = sim >= env.FACE_MATCH_THRESHOLD ? row.user_id : null
    }
  }
  // confidence trả về vẫn trong [0,1] (cosine của vector normalize) — UI hiển thị %
  return best
}

export interface FaceRequestRow { id: string; user_id: string; vec?: Uint8Array; status: string; created_at: string; reviewed_at: string | null; model_version?: string }

export function submitFaceRequest(userId: string, vector: number[]): void {
  const id = randomUUID()
  run(
    'INSERT INTO face_requests (id, user_id, vec, status, model_version) VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET vec=excluded.vec, status=\'pending\', reviewed_by=NULL, reviewed_at=NULL, model_version=excluded.model_version',
    id, userId, blobFromVector(vector), 'pending', MODEL_VERSION,
  )
}

export function listFaceRequests(): FaceRequestRow[] {
  return q<FaceRequestRow>('SELECT id, user_id, status, created_at, reviewed_at FROM face_requests ORDER BY created_at DESC')
}

export function reviewFaceRequest(requestId: string, approve: boolean, reviewerId: string): void {
  const row = get<FaceRequestRow>('SELECT id, user_id, vec, status, model_version FROM face_requests WHERE id = ?', requestId)
  if (!row || row.status !== 'pending' || !row.vec) throw new Error('Face request not found or already reviewed')
  if (approve) {
    // Chỉ duyệt vector cùng model (v2). Request v1 (FaceNet) không khớp ArcFace.
    const version = row.model_version ? String(row.model_version) : 'v1'
    if (version === MODEL_VERSION) saveEmbedding(row.user_id, vectorFromBlob(row.vec))
  }
  run('UPDATE face_requests SET status = ?, reviewed_by = ?, reviewed_at = datetime(\'now\') WHERE id = ?', approve ? 'approved' : 'rejected', reviewerId, requestId)
}

export function myFaceRequestStatus(userId: string): { status: string | null; created_at: string | null } {
  const row = get<{ status: string; created_at: string }>('SELECT status, created_at FROM face_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 1', userId)
  const registered = get<{ count: number }>('SELECT COUNT(*) AS count FROM face_embeddings WHERE user_id = ? AND model_version = ?', userId, MODEL_VERSION)?.count ?? 0
  if (!row) return { status: registered ? 'approved' : null, created_at: null }
  return { status: registered ? 'approved' : String(row.status), created_at: String(row.created_at) }
}
