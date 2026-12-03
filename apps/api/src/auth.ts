import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { SignJWT, jwtVerify } from 'jose'
import type { NextFunction, Request, Response } from 'express'
import { env } from './env.js'
import { get } from './db.js'

export type Role = 'admin' | 'chair' | 'member'
export interface AuthUser { id: string; username: string; name: string; initials: string; role: Role; unit: string; firstLogin?: boolean }
export interface AuthedRequest extends Request { user?: AuthUser }

const secret = new TextEncoder().encode(env.JWT_SECRET)

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const derived = scryptSync(password, salt, 64).toString('hex')
  return `${salt}:${derived}`
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const derived = scryptSync(password, salt, 64)
  const expected = Buffer.from(hash, 'hex')
  return expected.length === derived.length && timingSafeEqual(expected, derived)
}

export async function signToken(user: AuthUser): Promise<string> {
  return new SignJWT({
    username: user.username,
    name: user.name,
    initials: user.initials,
    role: user.role,
    unit: user.unit,
    firstLogin: Boolean(user.firstLogin),
  })
    .setProtectedHeader({ alg: 'HS256' }).setSubject(user.id).setIssuedAt().setExpirationTime('8h').sign(secret)
}

export async function readToken(token: string): Promise<AuthUser> {
  const verified = await jwtVerify(token, secret)
  const payload = verified.payload
  if (!payload.sub || typeof payload.role !== 'string') throw new Error('Invalid token')
  return {
    id: payload.sub,
    username: String(payload.username),
    name: String(payload.name),
    initials: String(payload.initials),
    role: payload.role as Role,
    unit: String(payload.unit),
    firstLogin: Boolean(payload.firstLogin),
  }
}

export async function authRequired(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization
    if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Bạn cần đăng nhập.' })
    req.user = await readToken(header.slice(7))
    const active = get<{ active: number }>('SELECT active FROM users WHERE id = ?', req.user.id)
    if (!active?.active) return res.status(401).json({ error: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị khóa.' })
    next()
  } catch { return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Phiên đăng nhập không hợp lệ.' }) }
}

export function requireRole(...roles: Role[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) return res.status(403).json({ error: 'FORBIDDEN', message: 'Bạn không có quyền thực hiện thao tác này.' })
    next()
  }
}

export function publicUser(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    username: String(row.username),
    name: String(row.name),
    initials: String(row.initials),
    role: row.role as Role,
    unit: String(row.unit),
    firstLogin: Boolean(row.first_login),
  }
}
