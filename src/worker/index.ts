import { Hono } from 'hono';
import type { Context } from 'hono';
import type { Env } from './env';
import type { LessonState, User } from '../shared/types';
import {
  beginSignup,
  confirmSignup,
  endSession,
  getSessionUser,
  resendSignupCode,
  startSession,
  toPublicUser,
  verifyLogin,
  type SignupChallenge,
} from './auth';
import {
  DEFAULT_WATCHLIST,
  ensureSchema,
  getWatchlist,
  newId,
  saveWatchlist,
  type UserRow,
} from './db';
import { analyze } from './analysis';
import { UNIVERSE, getQuote, getQuotes, nyClock } from './market';
import { edithReply } from './edith';
import { LESSONS } from './lessons';
import { getBrokerLink, getPortfolio } from './portfolio';
import { sendSignupCode } from './mailer';
import { synthesize } from './tts';

type AppEnv = { Bindings: Env; Variables: { user: UserRow } };

const app = new Hono<AppEnv>();

app.get('/api/health', (c) => c.json({ ok: true }));

app.use('/api/*', async (c, next) => {
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD') {
    const origin = c.req.header('origin');
    if (origin) {
      try {
        if (new URL(origin).host !== new URL(c.req.url).host) {
          return c.json({ error: 'Cross-origin request blocked.' }, 403);
        }
      } catch {
        return c.json({ error: 'Bad origin header.' }, 403);
      }
    }
  }
  await next();
});

app.use('/api/*', async (c, next) => {
  await ensureSchema(c.env.DB);
  if (c.req.path.startsWith('/api/auth/')) return next();
  const user = await getSessionUser(c.env.DB, c);
  if (!user) return c.json({ error: 'Please sign in.' }, 401);
  c.set('user', user);
  await next();
});

const emailOk = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email);

/**
 * Sends a challenge code and shapes the response. Locally (no email provider) the code is
 * returned so the sign-up can be completed without a mailbox; it is never returned when a
 * provider is configured.
 */
async function deliverChallenge(c: Context<AppEnv>, challenge: SignupChallenge) {
  const providerConfigured = Boolean(c.env.RESEND_API_KEY);
  const delivered = await sendSignupCode(c.env, challenge.email, challenge.code);
  if (!delivered && providerConfigured) {
    return c.json({ error: 'Could not send the verification email. Try again in a moment.' }, 502);
  }
  return c.json({
    ok: true as const,
    email: challenge.email,
    expiresInMs: challenge.expiresInMs,
    devCode: delivered ? undefined : challenge.code,
  });
}

app.post('/api/auth/signup', async (c) => {
  const body = (await c.req.json<{ email?: string; password?: string; displayName?: string }>().catch(() => ({}))) as {
    email?: string;
    password?: string;
    displayName?: string;
  };
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const displayName = String(body.displayName ?? '').trim().slice(0, 40) || email.split('@')[0] || 'Trader';

  if (!emailOk(email)) return c.json({ error: 'Enter a valid email address.' }, 400);
  if (password.length < 8) return c.json({ error: 'Use at least 8 characters for your password.' }, 400);

  const result = await beginSignup(c.env.DB, email, password, displayName);
  if ('error' in result) return c.json({ error: result.error }, 409);
  return deliverChallenge(c, result.challenge);
});

app.post('/api/auth/signup/resend', async (c) => {
  const body = (await c.req.json<{ email?: string }>().catch(() => ({}))) as { email?: string };
  const email = String(body.email ?? '').trim().toLowerCase();
  if (!emailOk(email)) return c.json({ error: 'Enter a valid email address.' }, 400);

  const result = await resendSignupCode(c.env.DB, email);
  if ('error' in result) {
    return c.json({ error: result.error }, result.retryAfterMs ? 429 : 400);
  }
  return deliverChallenge(c, result.challenge);
});

app.post('/api/auth/signup/verify', async (c) => {
  const body = (await c.req.json<{ email?: string; code?: string }>().catch(() => ({}))) as {
    email?: string;
    code?: string;
  };
  const email = String(body.email ?? '').trim().toLowerCase();
  const code = String(body.code ?? '').replace(/\s+/g, '');
  if (!emailOk(email)) return c.json({ error: 'Enter a valid email address.' }, 400);
  if (!/^\d{6}$/.test(code)) return c.json({ error: 'Enter the 6-digit code from your email.' }, 400);

  const result = await confirmSignup(c.env.DB, email, code);
  if ('error' in result) return c.json({ error: result.error }, 400);
  await startSession(c.env.DB, c, result.user.id);
  return c.json({ ok: true });
});

app.post('/api/auth/login', async (c) => {
  const body = (await c.req.json<{ email?: string; password?: string }>().catch(() => ({}))) as {
    email?: string;
    password?: string;
  };
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  const result = await verifyLogin(c.env.DB, email, password);
  if ('error' in result) return c.json({ error: result.error }, 401);
  await startSession(c.env.DB, c, result.user.id);
  return c.json({ ok: true });
});

app.post('/api/auth/logout', async (c) => {
  await endSession(c.env.DB, c);
  return c.json({ ok: true });
});

app.get('/api/me', async (c) => {
  const user = c.get('user');
  const [watchlist, broker] = await Promise.all([
    getWatchlist(c.env.DB, user.id),
    getBrokerLink(c.env.DB, user.id),
  ]);
  return c.json({
    user: toPublicUser(user),
    watchlist,
    broker,
    aiEnabled: Boolean(c.env.OPENAI_API_KEY),
    neuralVoice: c.env.TTS_VOICE?.trim() || 'en-US-JennyNeural',
    universe: UNIVERSE,
  });
});

/** Speaks a reply with the neural voice. 503 tells the client to fall back to the browser voice. */
app.post('/api/tts', async (c) => {
  const body = (await c.req.json<{ text?: string }>().catch(() => ({}))) as { text?: string };
  const text = String(body.text ?? '').replace(/\s+/g, ' ').trim().slice(0, 500);
  if (!text) return c.json({ error: 'Nothing to speak.' }, 400);

  const audio = await synthesize(c.env, text);
  if (!audio) return c.json({ error: 'Neural voice is unavailable.' }, 503);

  return new Response(audio.buffer as ArrayBuffer, {
    headers: {
      'content-type': 'audio/mpeg',
      'content-length': String(audio.byteLength),
      'cache-control': 'private, max-age=600',
    },
  });
});

app.patch('/api/me', async (c) => {
  const user = c.get('user');
  const body = (await c.req
    .json<{
      displayName?: string;
      experience?: string;
      riskTolerance?: string;
      watchlist?: string[];
    }>()
    .catch(() => ({}))) as {
    displayName?: string;
    experience?: string;
    riskTolerance?: string;
    watchlist?: string[];
  };

  const sets: string[] = [];
  const values: unknown[] = [];

  if (typeof body.displayName === 'string' && body.displayName.trim()) {
    sets.push('display_name = ?');
    values.push(body.displayName.trim().slice(0, 40));
  }
  if (body.experience && ['beginner', 'intermediate', 'advanced'].includes(body.experience)) {
    sets.push('experience = ?');
    values.push(body.experience);
  }
  if (
    body.riskTolerance &&
    ['conservative', 'moderate', 'aggressive'].includes(body.riskTolerance)
  ) {
    sets.push('risk_tolerance = ?');
    values.push(body.riskTolerance);
  }

  if (sets.length) {
    values.push(user.id);
    await c.env.DB.prepare(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`)
      .bind(...values)
      .run();
  }

  if (Array.isArray(body.watchlist)) {
    const allowed = new Set(UNIVERSE.map((u) => u.symbol));
    const cleaned = [...new Set(body.watchlist.map((s) => String(s).toUpperCase()))]
      .filter((s) => allowed.has(s))
      .slice(0, 12);
    await saveWatchlist(c.env.DB, user.id, cleaned.length ? cleaned : DEFAULT_WATCHLIST);
  }

  return c.json({ ok: true });
});

app.get('/api/quotes', async (c) => {
  const user = c.get('user');
  const requested = (c.req.query('symbols') ?? '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  const watchlist = await getWatchlist(c.env.DB, user.id);
  const symbols = requested.length ? requested : watchlist;
  const quotes = await getQuotes(symbols);
  const clock = nyClock();
  return c.json({
    quotes,
    market: { open: clock.open, label: clock.label },
    refreshedAt: Date.now(),
    nextRefreshMs: 60_000,
  });
});

app.get('/api/analysis', async (c) => {
  const symbol = (c.req.query('symbol') ?? 'AAPL').toUpperCase();
  const quote = await getQuote(symbol);
  return c.json({ quote, signal: analyze(quote) });
});

app.get('/api/lessons', (c) => c.json({ lessons: LESSONS }));

app.get('/api/messages', async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    'SELECT id, role, content, created_at FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 60',
  )
    .bind(user.id)
    .all<{ id: string; role: string; content: string; created_at: number }>();
  const messages = (rows.results ?? [])
    .reverse()
    .map((r) => ({ id: r.id, role: r.role === 'edith' ? 'edith' : 'user', content: r.content, createdAt: r.created_at }));
  return c.json({ messages });
});

app.get('/api/portfolio', async (c) => {
  const user = c.get('user');
  return c.json({ portfolio: await getPortfolio(c.env.DB, user.id) });
});

app.get('/api/trades', async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    'SELECT id, symbol, side, qty, price, created_at FROM trades WHERE user_id = ? ORDER BY created_at DESC LIMIT 40',
  )
    .bind(user.id)
    .all<{ id: string; symbol: string; side: string; qty: number; price: number; created_at: number }>();
  return c.json({
    trades: (rows.results ?? []).map((r) => ({
      id: r.id,
      symbol: r.symbol,
      side: r.side,
      qty: r.qty,
      price: r.price,
      createdAt: r.created_at,
    })),
  });
});

function mentionedSymbols(message: string): string[] {
  const found: string[] = [];
  const upper = message.toUpperCase();
  for (const entry of UNIVERSE) {
    const nameHit = new RegExp(`\\b${entry.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(message);
    const symbolHit = new RegExp(`\\b${entry.symbol}\\b`).test(upper);
    if (nameHit || symbolHit) found.push(entry.symbol);
  }
  return found;
}

app.post('/api/edith', async (c) => {
  const user = c.get('user');
  const body = (await c.req
    .json<{ message?: string; symbol?: string; lesson?: LessonState | null }>()
    .catch(() => ({}))) as { message?: string; symbol?: string; lesson?: LessonState | null };
  const message = String(body.message ?? '').trim().slice(0, 1500);
  if (!message) return c.json({ error: 'Say something first.' }, 400);

  const watchlist = await getWatchlist(c.env.DB, user.id);
  const focusSymbol = String(body.symbol ?? watchlist[0] ?? 'AAPL').toUpperCase();
  const symbols = [...new Set([focusSymbol, ...watchlist, ...mentionedSymbols(message)])].slice(0, 14);
  const quotes = await getQuotes(symbols);
  const focusQuote = quotes.find((q) => q.symbol === focusSymbol) ?? quotes[0];
  const portfolio = await getPortfolio(c.env.DB, user.id);

  const historyRows = await c.env.DB.prepare(
    'SELECT id, role, content, created_at FROM messages WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
  )
    .bind(user.id)
    .all<{ id: string; role: string; content: string; created_at: number }>();
  const history = (historyRows.results ?? [])
    .reverse()
    .map((r) => ({
      id: r.id,
      role: r.role === 'edith' ? ('edith' as const) : ('user' as const),
      content: r.content,
      createdAt: r.created_at,
    }));

  const result = await edithReply(
    c.env,
    {
      user: toPublicUser(user),
      focus: { quote: focusQuote, signal: analyze(focusQuote) },
      watchQuotes: quotes,
      portfolio,
      lesson: body.lesson ?? null,
      history,
    },
    message,
  );

  const now = Date.now();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO messages (id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(newId(), user.id, 'user', message, now),
    c.env.DB.prepare('INSERT INTO messages (id, user_id, role, content, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(newId(), user.id, 'edith', result.reply, now + 1),
  ]);

  return c.json(result);
});

app.post('/api/broker/link', async (c) => {
  const user = c.get('user');
  const body = (await c.req.json<{ startBalance?: number }>().catch(() => ({}))) as {
    startBalance?: number;
  };
  const raw = Number(body.startBalance ?? 25_000);
  const startBalance = Math.min(1_000_000, Math.max(1_000, Number.isFinite(raw) ? raw : 25_000));
  const accountRef = `MP-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const now = Date.now();

  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM positions WHERE user_id = ?').bind(user.id),
    c.env.DB.prepare('DELETE FROM trades WHERE user_id = ?').bind(user.id),
    c.env.DB.prepare(
      `INSERT INTO broker_links (user_id, broker, account_ref, mode, cash, start_equity, created_at)
       VALUES (?, 'MarketPulse Paper', ?, 'paper', ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET broker = excluded.broker, account_ref = excluded.account_ref,
         mode = excluded.mode, cash = excluded.cash, start_equity = excluded.start_equity, created_at = excluded.created_at`,
    ).bind(user.id, accountRef, startBalance, startBalance, now),
  ]);

  return c.json({ portfolio: await getPortfolio(c.env.DB, user.id) });
});

app.post('/api/broker/unlink', async (c) => {
  const user = c.get('user');
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM broker_links WHERE user_id = ?').bind(user.id),
    c.env.DB.prepare('DELETE FROM positions WHERE user_id = ?').bind(user.id),
    c.env.DB.prepare('DELETE FROM trades WHERE user_id = ?').bind(user.id),
  ]);
  return c.json({ portfolio: await getPortfolio(c.env.DB, user.id) });
});

app.post('/api/trade', async (c) => {
  const user = c.get('user');
  const body = (await c.req.json<{ symbol?: string; side?: string; qty?: number }>().catch(() => ({}))) as {
    symbol?: string;
    side?: string;
    qty?: number;
  };
  const symbol = String(body.symbol ?? '').toUpperCase().slice(0, 8);
  const side = body.side === 'sell' ? 'sell' : body.side === 'buy' ? 'buy' : null;
  const qty = Math.floor(Number(body.qty));
  if (!symbol || !side) return c.json({ error: 'Choose a symbol and side.' }, 400);
  if (!Number.isFinite(qty) || qty <= 0) return c.json({ error: 'Quantity must be at least 1 share.' }, 400);

  const link = await c.env.DB.prepare('SELECT cash FROM broker_links WHERE user_id = ?')
    .bind(user.id)
    .first<{ cash: number }>();
  if (!link) return c.json({ error: 'Link a paper trading account first.' }, 400);

  const quote = await getQuote(symbol);
  const price = quote.price;
  const existing = await c.env.DB.prepare(
    'SELECT qty, avg_price FROM positions WHERE user_id = ? AND symbol = ?',
  )
    .bind(user.id, symbol)
    .first<{ qty: number; avg_price: number }>();

  const statements: D1PreparedStatement[] = [];

  if (side === 'buy') {
    const cost = price * qty;
    if (cost > link.cash) {
      return c.json({ error: `Not enough cash — that order costs $${cost.toFixed(2)} of $${link.cash.toFixed(2)}.` }, 400);
    }
    const newQty = (existing?.qty ?? 0) + qty;
    const newAvg = ((existing?.qty ?? 0) * (existing?.avg_price ?? 0) + cost) / newQty;
    statements.push(
      c.env.DB.prepare('UPDATE broker_links SET cash = cash - ? WHERE user_id = ?').bind(cost, user.id),
      c.env.DB.prepare(
        `INSERT INTO positions (user_id, symbol, qty, avg_price) VALUES (?, ?, ?, ?)
         ON CONFLICT(user_id, symbol) DO UPDATE SET qty = excluded.qty, avg_price = excluded.avg_price`,
      ).bind(user.id, symbol, newQty, newAvg),
    );
  } else {
    if (!existing || existing.qty < qty) {
      return c.json({ error: `You only hold ${existing?.qty ?? 0} shares of ${symbol}.` }, 400);
    }
    const proceeds = price * qty;
    const remaining = existing.qty - qty;
    statements.push(
      c.env.DB.prepare('UPDATE broker_links SET cash = cash + ? WHERE user_id = ?').bind(proceeds, user.id),
    );
    if (remaining > 0) {
      statements.push(
        c.env.DB.prepare('UPDATE positions SET qty = ? WHERE user_id = ? AND symbol = ?').bind(
          remaining,
          user.id,
          symbol,
        ),
      );
    } else {
      statements.push(
        c.env.DB.prepare('DELETE FROM positions WHERE user_id = ? AND symbol = ?').bind(user.id, symbol),
      );
    }
  }

  statements.push(
    c.env.DB.prepare(
      'INSERT INTO trades (id, user_id, symbol, side, qty, price, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).bind(newId(), user.id, symbol, side, qty, price, Date.now()),
  );

  await c.env.DB.batch(statements);

  const portfolio = await getPortfolio(c.env.DB, user.id);
  return c.json({
    ok: true,
    fill: { symbol, side, qty, price },
    portfolio,
  });
});

app.onError((err, c) => {
  console.error('API error', err);
  return c.json({ error: 'Something went wrong on the server.' }, 500);
});

app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default app;
