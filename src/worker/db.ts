import type { Env } from './env';

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    display_name TEXT NOT NULL,
    experience TEXT NOT NULL DEFAULT 'beginner',
    risk_tolerance TEXT NOT NULL DEFAULT 'moderate',
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS pending_signups (
    email TEXT PRIMARY KEY,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    display_name TEXT NOT NULL,
    code_hash TEXT NOT NULL,
    code_salt TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    last_sent_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS watchlists (
    user_id TEXT PRIMARY KEY,
    symbols TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS broker_links (
    user_id TEXT PRIMARY KEY,
    broker TEXT NOT NULL,
    account_ref TEXT NOT NULL,
    mode TEXT NOT NULL,
    cash REAL NOT NULL,
    start_equity REAL NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS positions (
    user_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    qty REAL NOT NULL,
    avg_price REAL NOT NULL,
    PRIMARY KEY (user_id, symbol)
  )`,
  `CREATE TABLE IF NOT EXISTS trades (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    side TEXT NOT NULL,
    qty REAL NOT NULL,
    price REAL NOT NULL,
    created_at INTEGER NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_user ON messages(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_trades_user ON trades(user_id, created_at)`,
];

let ready: Promise<void> | null = null;

/** Creates the schema on first use inside each isolate. Safe to run repeatedly. */
export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = db
      .batch(SCHEMA.map((sql) => db.prepare(sql)))
      .then(() => undefined)
      .catch((err) => {
        ready = null;
        throw err;
      });
  }
  return ready;
}

export type UserRow = {
  id: string;
  email: string;
  display_name: string;
  experience: string;
  risk_tolerance: string;
  created_at: number;
};

export const DEFAULT_WATCHLIST = ['AAPL', 'NVDA', 'MSFT', 'TSLA', 'SPY', 'AMD'];

export function newId(): string {
  return crypto.randomUUID();
}

export async function getWatchlist(db: D1Database, userId: string): Promise<string[]> {
  const row = await db
    .prepare('SELECT symbols FROM watchlists WHERE user_id = ?')
    .bind(userId)
    .first<{ symbols: string }>();
  if (!row) return DEFAULT_WATCHLIST;
  try {
    const parsed = JSON.parse(row.symbols);
    return Array.isArray(parsed) && parsed.length ? parsed.slice(0, 20) : DEFAULT_WATCHLIST;
  } catch {
    return DEFAULT_WATCHLIST;
  }
}

export async function saveWatchlist(db: D1Database, userId: string, symbols: string[]) {
  await db
    .prepare(
      `INSERT INTO watchlists (user_id, symbols, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET symbols = excluded.symbols, updated_at = excluded.updated_at`,
    )
    .bind(userId, JSON.stringify(symbols), Date.now())
    .run();
}

export type { Env };
