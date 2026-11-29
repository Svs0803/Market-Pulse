import type { Candle, Quote, Signal } from '../shared/types';

function sma(values: number[], period: number): number {
  const slice = values.slice(-period);
  if (!slice.length) return 0;
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

export function rsi(values: number[], period = 14): number {
  if (values.length <= period) return 50;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  if (losses === 0) return gains === 0 ? 50 : 100;
  const rs = gains / period / (losses / period);
  return 100 - 100 / (1 + rs);
}

function round(n: number, dp = 2): number {
  const f = 10 ** dp;
  return Math.round(n * f) / f;
}

export function analyze(quote: Quote): Signal {
  const closes: number[] = (quote.candles ?? []).map((c: Candle) => c.c).filter((n) => Number.isFinite(n));
  const price = quote.price;
  const series = closes.length ? closes : [price];
  const last = series[series.length - 1];

  const fast = sma(series, 20) || last;
  const slow = sma(series, 50) || fast;
  const rsiValue = rsi(series, 14);

  // Average absolute minute move as a simple volatility proxy.
  let sum = 0;
  let n = 0;
  for (let i = 1; i < series.length; i++) {
    sum += Math.abs(series[i] - series[i - 1]);
    n++;
  }
  const atr = n ? sum / n : price * 0.002;
  const volatility = Math.max(0.0008, atr / Math.max(price, 1));

  const window = series.slice(-40);
  const support = window.length ? Math.min(...window) : price * 0.98;
  const resistance = window.length ? Math.max(...window) : price * 1.02;

  const momentum = series.length > 12
    ? (last - series[series.length - 12]) / series[series.length - 12]
    : 0;

  const reasons: string[] = [];
  let score = 0;

  if (fast > slow) {
    score += 2;
    reasons.push(`Price is above its 20-period average (${round(fast)}), so the short-term trend is up.`);
  } else if (fast < slow) {
    score -= 2;
    reasons.push(`Price is below its 20-period average (${round(fast)}), so the short-term trend is down.`);
  }

  if (price > resistance * 0.998 && momentum > 0) {
    score += 2;
    reasons.push(`It is pressing the top of its recent range near ${round(resistance)}, a potential breakout level.`);
  } else if (price < support * 1.002) {
    score -= 2;
    reasons.push(`It is testing support near ${round(support)}; a break below that would weaken the setup.`);
  }

  if (rsiValue >= 68) {
    score -= 1;
    reasons.push(`RSI is ${round(rsiValue, 0)} — stretched, so chasing here is risky.`);
  } else if (rsiValue <= 32) {
    score += 1;
    reasons.push(`RSI is ${round(rsiValue, 0)} — washed out, which often precedes a bounce.`);
  } else {
    reasons.push(`RSI sits at ${round(rsiValue, 0)}, which is neutral — no exhaustion either way.`);
  }

  if (momentum > 0.004) {
    score += 1;
    reasons.push(`Momentum over the last ~12 minutes is positive (${round(momentum * 100, 2)}%).`);
  } else if (momentum < -0.004) {
    score -= 1;
    reasons.push(`Momentum over the last ~12 minutes is negative (${round(momentum * 100, 2)}%).`);
  }

  if (volatility > 0.004) {
    reasons.push(`Volatility is elevated (${round(volatility * 100, 2)}% average minute move), so size smaller.`);
    score -= 0.5;
  }

  let action: Signal['action'] = 'HOLD';
  if (score >= 2) action = 'BUY';
  else if (score <= -2) action = 'SELL';

  const confidence = Math.max(38, Math.min(92, Math.round(52 + Math.abs(score) * 7)));
  const risk = Math.max(price * 0.006, price * volatility * 2.2);
  const direction = action === 'SELL' ? -1 : 1;
  const entry = round(price);
  const stop = round(action === 'HOLD' ? price - risk : price - risk * direction);
  const target = round(action === 'HOLD' ? price + risk * 2 : price + risk * 2 * direction);
  const riskReward = round(Math.abs(target - entry) / Math.max(Math.abs(entry - stop), 0.01), 1);

  return {
    symbol: quote.symbol,
    action,
    confidence,
    reasons: reasons.slice(0, 4),
    entry,
    stop,
    target,
    riskReward,
    rsi: round(rsiValue, 1),
    sma20: round(fast),
    sma50: round(slow),
    trend: fast > slow * 1.001 ? 'uptrend' : fast < slow * 0.999 ? 'downtrend' : 'sideways',
    volatility: round(volatility * 100, 2),
  };
}
