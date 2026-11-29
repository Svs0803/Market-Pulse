import type { BrokerLink, Portfolio, Position } from '../shared/types';
import { getQuote } from './market';

type LinkRow = {
  broker: string;
  account_ref: string;
  mode: string;
  cash: number;
  start_equity: number;
  created_at: number;
};

export async function getBrokerLink(db: D1Database, userId: string): Promise<BrokerLink | null> {
  const row = await db.prepare('SELECT * FROM broker_links WHERE user_id = ?').bind(userId).first<LinkRow>();
  if (!row) return null;
  return {
    broker: row.broker,
    accountRef: row.account_ref,
    mode: 'paper',
    startEquity: row.start_equity,
    createdAt: row.created_at,
  };
}

export async function getPortfolio(db: D1Database, userId: string): Promise<Portfolio> {
  const link = await db
    .prepare('SELECT * FROM broker_links WHERE user_id = ?')
    .bind(userId)
    .first<LinkRow>();
  const rows = await db
    .prepare('SELECT symbol, qty, avg_price FROM positions WHERE user_id = ? ORDER BY symbol')
    .bind(userId)
    .all<{ symbol: string; qty: number; avg_price: number }>();

  if (!link) {
    return {
      linked: false,
      cash: 0,
      startEquity: 0,
      positions: [],
      marketValue: 0,
      equity: 0,
      totalPnl: 0,
      totalPnlPct: 0,
    };
  }

  const positions: Position[] = await Promise.all(
    (rows.results ?? []).map(async (row) => {
      const quote = await getQuote(row.symbol);
      const marketValue = quote.price * row.qty;
      const cost = row.avg_price * row.qty;
      return {
        symbol: row.symbol,
        qty: row.qty,
        avgPrice: row.avg_price,
        price: quote.price,
        marketValue: Math.round(marketValue * 100) / 100,
        pnl: Math.round((marketValue - cost) * 100) / 100,
        pnlPct: cost ? Math.round(((marketValue - cost) / cost) * 10000) / 100 : 0,
      };
    }),
  );

  const marketValue = positions.reduce((sum, p) => sum + p.marketValue, 0);
  const equity = link.cash + marketValue;
  return {
    linked: true,
    cash: Math.round(link.cash * 100) / 100,
    startEquity: link.start_equity,
    positions,
    marketValue: Math.round(marketValue * 100) / 100,
    equity: Math.round(equity * 100) / 100,
    totalPnl: Math.round((equity - link.start_equity) * 100) / 100,
    totalPnlPct: link.start_equity
      ? Math.round(((equity - link.start_equity) / link.start_equity) * 10000) / 100
      : 0,
  };
}
