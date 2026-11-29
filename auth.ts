import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { Context } from 'hono';
import type { Env } from './env';
import type { User } from '../shared/types';
import type { UserRow } from './db';
import { newId, saveWatchlist, DEFAULT_WATCHLIST } from './db';

const COOKIE = 'mp_session';
const SESSION_DAYS = 30;

function toHex(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let out = '';
  for (const b of view) out += b.toString(16).padStart(2, '0');
  return out;
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function randomHex(bytes = 32): string {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return toHex(buf);
}

export async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const salt = fromHex(saltHex);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt.buffer as ArrayBuffer, iterations: 150000, hash: 'SHA-256' },
    key,
    256,
  );
  return toHex(bits);
}

export function toPublicUser(row: UserRow): User {
  const experience = ['beginner', 'intermediate', 'advanced'].includes(row.experience)
    ? (row.experience as User['experience'])
    : 'beginner';
  const risk = ['conservative', 'moderate', 'aggressive'].includes(row.risk_tolerance)
    ? (row.risk_tolerance as User['riskTolerance'])
    : 'moderate';
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    experience,
    riskTolerance: risk,
    createdAt: row.created_at,
  };
}

export const CODE_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_CODE_ATTEMPTS = 5;

type PendingSignupRow = {
  email: string;
  password_hash: string;
  salt: string;
  display_name: string;
  code_hash: string;
  code_salt: string;
  attempts: number;
  expires_at: number;
  created_at: number;
  last_sent_at: number;
};

export type SignupChallenge = { email: string; code: string; expiresInMs: number };

function randomCode(): string {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return String(buf[0] % 1_000_000).padStart(6, '0');
}

async function sealCode(code: string): Promise<{ hash: string; salt: string }> {
  const salt = randomHex(16);
  return { hash: await hashPassword(code, salt), salt };
}

/**
 * Validates the details and parks them with a one-time 6-digit code.
 * The account is only created once the emailed code is confirmed.
 */
export async function beginSignup(
  db: D1Database,
  email: string,
  password: string,
  displayName: string,
): Promise<{ challenge: SignupChallenge } | { error: string }> {
  const existing = await db
    .prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) return { error: 'An account with that email already exists. Try signing in.' };

  const salt = randomHex(16);
  const passwordHash = await hashPassword(password, salt);
  const code = randomCode();
  const sealed = await sealCode(code);
  const now = Date.now();

  await db
    .prepare(
      `INSERT INTO pending_signups
         (email, password_hash, salt, display_name, code_hash, code_salt, attempts, expires_at, created_at, last_sent_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET
         password_hash = excluded.password_hash,
         salt = excluded.salt,
         display_name = excluded.display_name,
         code_hash = excluded.code_hash,
         code_salt = excluded.code_salt,
         attempts = 0,
         expires_at = excluded.expires_at,
         created_at = excluded.created_at,
         last_sent_at = excluded.last_sent_at`,
    )
    .bind(email, passwordHash, salt, displayName, sealed.hash, sealed.salt, now + CODE_TTL_MS, now, now)
    .run();

  return { challenge: { email, code, expiresInMs: CODE_TTL_MS } };
}

/** Issues a fresh code for a sign-up that has not been confirmed yet. */
export async function resendSignupCode(
  db: D1Database,
  email: string,
): Promise<{ challenge: SignupChallenge } | { error: string; retryAfterMs?: number }> {
  const pending = await db
    .prepare('SELECT last_sent_at FROM pending_signups WHERE email = ?')
    .bind(email)
    .first<{ last_sent_at: number }>();
  if (!pending) return { error: 'That sign-up expired. Enter your details again.' };

  const wait = pending.last_sent_at + RESEND_COOLDOWN_MS - Date.now();
  if (wait > 0) {
    return { error: `Wait ${Math.ceil(wait / 1000)}s before asking for another code.`, retryAfterMs: wait };
  }

  const code = randomCode();
  const sealed = await sealCode(code);
  const now = Date.now();
  await db
    .prepare(
      `UPDATE pending_signups
       SET code_hash = ?, code_salt = ?, attempts = 0, expires_at = ?, last_sent_at = ?
       WHERE email = ?`,
    )
    .bind(sealed.hash, sealed.salt, now + CODE_TTL_MS, now, email)
    .run();

  return { challenge: { email, code, expiresInMs: CODE_TTL_MS } };
}

/** Checks the one-time code and, if it matches, creates the account. */
export async function confirmSignup(
  db: D1Database,
  email: string,
  code: string,
): Promise<{ user: UserRow } | { error: string }> {
  const pending = await db
    .prepare('SELECT * FROM pending_signups WHERE email = ?')
    .bind(email)
    .first<PendingSignupRow>();
  if (!pending) return { error: 'No pending sign-up for that email. Enter your details again.' };
  if (pending.expires_at < Date.now()) return { error: 'That code expired. Ask for a new one.' };

  const attempt = await hashPassword(code, pending.code_salt);
  if (attempt !== pending.code_hash) {
    const attempts = pending.attempts + 1;
    if (attempts >= MAX_CODE_ATTEMPTS) {
      await db.prepare('DELETE FROM pending_signups WHERE email = ?').bind(email).run();
      return { error: 'Too many wrong codes. Start the sign-up again.' };
    }
    await db
      .prepare('UPDATE pending_signups SET attempts = ? WHERE email = ?')
      .bind(attempts, email)
      .run();
    return { error: `That code is not right. ${MAX_CODE_ATTEMPTS - attempts} tries left.` };
  }

  const existing = await db
    .prepare('SELECT id FROM users WHERE email = ?')
    .bind(email)
    .first<{ id: string }>();
  if (existing) return { error: 'An account with that email already exists. Try signing in.' };

  const id = newId();
  const now = Date.now();
  await db.batch([
    db
      .prepare(
        `INSERT INTO users (id, email, password_hash, salt, display_name, experience, risk_tolerance, created_at)
         VALUES (?, ?, ?, ?, ?, 'beginner', 'moderate', ?)`,
      )
      .bind(id, email, pending.password_hash, pending.salt, pending.display_name, now),
    db.prepare('DELETE FROM pending_signups WHERE email = ?').bind(email),
  ]);

  await saveWatchlist(db, id, DEFAULT_WATCHLIST);

  return {
    user: {
      id,
      email,
      display_name: pending.display_name,
      experience: 'beginner',
      risk_tolerance: 'moderate',
      created_at: now,
    },
  };
}

export async function verifyLogin(
  db: D1Database,
  email: string,
  password: string,
): Promise<{ user: UserRow } | { error: string }> {
  const row = await db
    .prepare('SELECT * FROM users WHERE email = ?')
    .bind(email)
    .first<UserRow & { password_hash: string; salt: string }>();
  if (!row) return { error: 'No account found for that email.' };
  const attempt = await hashPassword(password, row.salt);
  if (attempt !== row.password_hash) return { error: 'That password does not match.' };
  return { user: row };
}

export async function startSession(db: D1Database, c: Context, userId: string) {
  const token = randomHex(32);
  const expiresAt = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  await db
    .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .bind(token, userId, expiresAt)
    .run();
  const secure = new URL(c.req.url).protocol === 'https:';
  setCookie(c, COOKIE, token, {
    path: '/',
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function endSession(db: D1Database, c: Context) {
  const token = getCookie(c, COOKIE);
  if (token) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
  deleteCookie(c, COOKIE, { path: '/' });
}

export async function getSessionUser(db: D1Database, c: Context): Promise<UserRow | null> {
  const token = getCookie(c, COOKIE);
  if (!token) return null;
  const row = await db
    .prepare(
      `SELECT u.*, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
    )
    .bind(token)
    .first<UserRow & { expires_at: number }>();
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    await db.prepare('DELETE FROM sessions WHERE token = ?').bind(token).run();
    return null;
  }
  return row;
}
