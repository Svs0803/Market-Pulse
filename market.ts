import type { Candle, Quote } from '../shared/types';

export const UNIVERSE: { symbol: string; name: string }[] = [
  { symbol: 'AAPL', name: 'Apple' },
  { symbol: 'NVDA', name: 'NVIDIA' },
  { symbol: 'MSFT', name: 'Microsoft' },
  { symbol: 'TSLA', name: 'Tesla' },
  { symbol: 'SPY', name: 'S&P 500 ETF' },
  { symbol: 'QQQ', name: 'Nasdaq 100 ETF' },
  { symbol: 'AMD', name: 'AMD' },
  { symbol: 'AMZN', name: 'Amazon' },
  { symbol: 'GOOGL', name: 'Alphabet' },
  { symbol: 'META', name: 'Meta' },
  { symbol: 'PLTR', name: 'Palantir' },
  { symbol: 'COIN', name: 'Coinbase' },
  { symbol: 'NFLX', name: 'Netflix' },
  { symbol: 'JPM', name: 'JPMorgan' },
  { symbol: 'DIS', name: 'Disney' },
  { symbol: 'AVGO', name: 'Broadcom' },
];

const NAMES = new Map(UNIVERSE.map((u) => [u.symbol, u.name]));

const BASE_PRICE: Record<string, number> = {
  AAPL: 231,
  NVDA: 138,
  MSFT: 428,
  TSLA: 342,
  SPY: 592,
  QQQ: 508,
  AMD: 137,
  AMZN: 205,
  GOOGL: 176,
  META: 585,
  PLTR: 68,
  COIN: 286,
  NFLX: 892,
  JPM: 246,
  DIS: 112,
  AVGO: 172,
};

const TTL = 50_000;
const cache = new Map<string, { at: number; quote: Quote }>();

type NyClock = { open: boolean; minutesSinceOpen: number; label: string };

export function nyClock(now = new Date()): NyClock {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const weekday = String(parts.weekday);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const isWeekend = weekday === 'Sat' || weekday === 'Sun';
  const minutes = hour * 60 + minute;
  const open = !isWeekend && minutes >= 570 && minutes < 960;
  return {
    open,
    minutesSinceOpen: Math.max(0, minutes - 570),
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} ET`,
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function lcg(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function round(n: number, dp = 2): number {
  const factor = 10 ** dp;
  return Math.round(n * factor) / factor;
}

/** Deterministic per-symbol, per-day walk so the demo tape always has data. */
function simulate(symbol: string, now: Date): Quote {
  const dayKey = now.toISOString().slice(0, 10);
  const base = BASE_PRICE[symbol] ?? 50 + (hashString(symbol) % 400);
  const rand = lcg(hashString(`${symbol}:${dayKey}`));
  const vol = 0.0016 + (hashString(symbol) % 7) * 0.00012;
  const drift = (rand() - 0.48) * 0.0006;
  const prevClose = round(base * (1 + (rand() - 0.5) * 0.012));

  const clock = nyClock(now);
  const sessionStart = new Date(now);
  // Anchor candles at 09:30 ET of the current session day.
  const et = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  const [y, m, d] = et.split('-').map(Number);
  const offset = 4; // EDT; acceptable for a demo tape
  sessionStart.setUTCFullYear(y, m - 1, d);
  sessionStart.setUTCHours(13 + offset - 4, 30, 0, 0);

  const target = clock.open
    ? Math.max(60, Math.min(390, clock.minutesSinceOpen))
    : 390;

  const candles: Candle[] = [];
  let price = prevClose * (1 + (rand() - 0.5) * 0.004);
  for (let i = 0; i < target; i++) {
    const shock = (rand() - 0.5) * vol * prevClose;
    const reversion = (prevClose - price) * 0.012;
    price = Math.max(1, price + shock + reversion + drift * prevClose);
    candles.push({ t: sessionStart.getTime() + i * 60_000, c: round(price) });
  }

  const last = candles[candles.length - 1]?.c ?? prevClose;
  const prices = candles.map((c) => c.c);
  return {
    symbol,
    name: NAMES.get(symbol) ?? symbol,
    price: last,
    prevClose,
    change: round(last - prevClose),
    changePct: round(((last - prevClose) / prevClose) * 100, 2),
    candles,
    source: 'simulated',
    updatedAt: Date.now(),
    dayHigh: Math.max(...prices),
    dayLow: Math.min(...prices),
    volume: Math.round(1_000_000 + rand() * 40_000_000),
  };
}

async function fetchYahoo(symbol: string): Promise<Quote | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol,
  )}?interval=1m&range=1d&includePrePost=false`;
  try {
    const res = await fetch(url, {
      headers: {
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122 Safari/537.36',
        accept: 'application/json',
      },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const result = data?.chart?.result?.[0];
    if (!result) return null;
    const meta = result.meta ?? {};
    const timestamps: number[] = result.timestamp ?? [];
    const closes: (number | null)[] = result.indicators?.quote?.[0]?.close ?? [];
    const candles: Candle[] = [];
    for (let i = 0; i < timestamps.length; i++) {
      const c = closes[i];
      if (typeof c === 'number' && Number.isFinite(c)) candles.push({ t: timestamps[i] * 1000, c });
    }
    if (candles.length < 5) return null;
    const price = Number(meta.regularMarketPrice ?? candles[candles.length - 1].c);
    const prevClose = Number(meta.chartPreviousClose ?? meta.previousClose ?? candles[0].c);
    if (!Number.isFinite(price) || !Number.isFinite(prevClose)) return null;
    const prices = candles.map((c) => c.c);
    return {
      symbol,
      name: NAMES.get(symbol) ?? meta.shortName ?? symbol,
      price: round(price),
      prevClose: round(prevClose),
      change: round(price - prevClose),
      changePct: round(((price - prevClose) / prevClose) * 100, 2),
      candles,
      source: 'live',
      updatedAt: Date.now(),
      dayHigh: round(Number(meta.regularMarketDayHigh ?? Math.max(...prices))),
      dayLow: round(Number(meta.regularMarketDayLow ?? Math.min(...prices))),
      volume: Number(meta.regularMarketVolume ?? 0),
    };
  } catch {
    return null;
  }
}

export async function getQuote(symbol: string): Promise<Quote> {
  const clean = symbol.trim().toUpperCase().replace(/[^A-Z.\-]/g, '').slice(0, 8);
  const hit = cache.get(clean);
  if (hit && Date.now() - hit.at < TTL) return hit.quote;

  const live = await fetchYahoo(clean);
  const quote = live ?? simulate(clean, new Date());
  cache.set(clean, { at: Date.now(), quote });
  return quote;
}

export async function getQuotes(symbols: string[]): Promise<Quote[]> {
  const unique = [...new Set(symbols.map((s) => s.trim().toUpperCase()).filter(Boolean))].slice(0, 16);
  return Promise.all(unique.map((s) => getQuote(s)));
}
