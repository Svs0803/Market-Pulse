import { useEffect, useState } from 'react';
import type { Portfolio, Quote } from '../../shared/types';
import { money } from '../format';

type Props = {
  quote: Quote | null;
  portfolio: Portfolio | null;
  onLink: () => void;
  onSubmit: (side: 'buy' | 'sell', qty: number) => Promise<void>;
};

export default function TradePanel({ quote, portfolio, onLink, onSubmit }: Props) {
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState<'buy' | 'sell' | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setQty(1);
    setError(null);
  }, [quote?.symbol]);

  if (!portfolio?.linked) {
    return (
      <div className="card trade-panel">
        <div className="panel-head">
          <h3>Paper trading</h3>
          <span className="pill">not linked</span>
        </div>
        <p className="trade-copy">
          Link a simulated account and Edith can size every trade against your real balance, follow your
          open positions and coach you while you trade. No real money, ever.
        </p>
        <button className="btn primary" onClick={onLink}>
          Link trading account
        </button>
      </div>
    );
  }

  const position = portfolio.positions.find((p) => p.symbol === quote?.symbol);
  const estimate = quote ? quote.price * Math.max(0, qty || 0) : 0;
  const insufficient = quote ? estimate > portfolio.cash : false;

  const submit = async (side: 'buy' | 'sell') => {
    if (!quote) return;
    setError(null);
    setBusy(side);
    try {
      await onSubmit(side, Math.max(1, Math.floor(qty || 1)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order rejected.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="card trade-panel">
      <div className="panel-head">
        <h3>Paper trading</h3>
        <span className="pill ok">{portfolio.positions.length} open</span>
      </div>

      <div className="book-stats">
        <div>
          <span>Cash</span>
          <b>{money(portfolio.cash)}</b>
        </div>
        <div>
          <span>Equity</span>
          <b>{money(portfolio.equity)}</b>
        </div>
        <div>
          <span>Total P&amp;L</span>
          <b className={portfolio.totalPnl >= 0 ? 'up' : 'down'}>
            {portfolio.totalPnl >= 0 ? '+' : ''}
            {money(portfolio.totalPnl)}
          </b>
        </div>
      </div>

      {position && (
        <div className="position-strip">
          Holding <b>{position.qty}</b> {position.symbol} at {money(position.avgPrice)} ·{' '}
          <span className={position.pnl >= 0 ? 'up' : 'down'}>
            {position.pnl >= 0 ? '+' : ''}
            {money(position.pnl)} ({position.pnlPct.toFixed(2)}%)
          </span>
        </div>
      )}

      <div className="ticket">
        <label className="qty">
          <span>Shares</span>
          <div className="stepper">
            <button type="button" onClick={() => setQty((q) => Math.max(1, (q || 1) - 1))} aria-label="Fewer shares">
              −
            </button>
            <input
              type="number"
              min={1}
              value={qty}
              onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            />
            <button type="button" onClick={() => setQty((q) => (q || 1) + 1)} aria-label="More shares">
              +
            </button>
          </div>
        </label>
        <div className="estimate">
          <span>Estimated {quote?.symbol ?? ''} order</span>
          <b>{money(estimate)}</b>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}
      {insufficient && <p className="hint">That buy exceeds your cash balance.</p>}

      <div className="trade-actions">
        <button
          className="btn buy"
          disabled={!quote || busy !== null || insufficient}
          onClick={() => void submit('buy')}
        >
          {busy === 'buy' ? 'Filling…' : `Buy ${quote?.symbol ?? ''}`}
        </button>
        <button
          className="btn sell"
          disabled={!quote || busy !== null || !position}
          onClick={() => void submit('sell')}
        >
          {busy === 'sell' ? 'Filling…' : `Sell ${quote?.symbol ?? ''}`}
        </button>
      </div>
      <p className="micro-note">Fills at the latest quote. Paper account — no real brokerage order is sent.</p>
    </div>
  );
}
