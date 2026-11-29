import { useCallback, useEffect, useRef, useState } from 'react';
import type { Me, Portfolio, Quote, Signal, Trade } from '../../shared/types';
import { api } from '../api';
import { clockTime, money, pct } from '../format';
import BrokerModal from './BrokerModal';
import PriceChart from './PriceChart';

type Props = {
  me: Me;
  onMeChange: () => Promise<void>;
  initialSymbol?: string;
  active?: boolean;
};

export default function PracticeView({ me, onMeChange, initialSymbol, active = true }: Props) {
  const [symbol, setSymbol] = useState(initialSymbol || me.watchlist[0] || 'AAPL');
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [signal, setSignal] = useState<Signal | null>(null);
  const [market, setMarket] = useState<{ open: boolean; label: string } | null>(null);
  const [seconds, setSeconds] = useState(60);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [trades, setTrades] = useState<Trade[]>([]);
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false);
  const [brokerOpen, setBrokerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const symbols = [...new Set([...me.watchlist, symbol])];
  const symbolsKey = symbols.join(',');
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;
  const linkedRef = useRef(Boolean(me.broker));
  linkedRef.current = Boolean(me.broker);

  const refresh = useCallback(
    async (quiet = false) => {
      try {
        const focus = symbolRef.current;
        const [tape, analysis] = await Promise.all([
          api.quotes(symbolsKey.split(',')),
          api.analysis(focus),
        ]);
        setQuotes((prev) => {
          const next = { ...prev };
          for (const q of tape.quotes) next[q.symbol] = q;
          next[analysis.quote.symbol] = analysis.quote;
          return next;
        });
        setMarket(tape.market);
        setSignal(analysis.signal);
        setLastUpdated(Date.now());
        setError(null);

        if (linkedRef.current) {
          const [book, fills] = await Promise.all([
            api.portfolio().catch(() => null),
            api.trades().catch(() => null),
          ]);
          if (book) setPortfolio(book.portfolio);
          if (fills) setTrades(fills.trades);
        }
      } catch (err) {
        if (!quiet) setError(err instanceof Error ? err.message : 'Could not reach the market feed.');
      }
    },
    [symbolsKey],
  );

  useEffect(() => {
    let cancelled = false;
    const counter = { value: 60 };
    setSeconds(60);
    void refresh();
    const id = window.setInterval(() => {
      if (cancelled) return;
      counter.value -= 1;
      if (counter.value <= 0) {
        counter.value = 60;
        void refresh(true);
      }
      setSeconds(counter.value);
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [refresh]);

  const activeRef = useRef(active);
  useEffect(() => {
    if (active && !activeRef.current) void refresh(true);
    activeRef.current = active;
  }, [active, refresh]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const quote = quotes[symbol] ?? null;
  const position = portfolio?.positions.find((p) => p.symbol === symbol);
  const estimate = quote ? quote.price * Math.max(1, qty) : 0;
  const openPnl = portfolio?.positions.reduce((sum, p) => sum + p.pnl, 0) ?? 0;

  const place = async (orderSide: 'buy' | 'sell', shares: number) => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.trade({ symbol, side: orderSide, qty: shares });
      setPortfolio(res.portfolio);
      setToast(
        `${orderSide === 'buy' ? 'Bought' : 'Sold'} ${shares} ${symbol} at ${money(res.fill.price)} — simulated fill.`,
      );
      const fills = await api.trades().catch(() => null);
      if (fills) setTrades(fills.trades);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Order rejected.');
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (!quote) return;
    if (side === 'sell' && (!position || position.qty < Math.max(1, qty))) {
      setError(`You only hold ${position?.qty ?? 0} shares of ${symbol}.`);
      return;
    }
    void place(side, Math.max(1, Math.floor(qty || 1)));
  };

  const closePosition = (sym: string, shares: number) => {
    setSymbol(sym);
    void (async () => {
      setBusy(true);
      setError(null);
      try {
        const res = await api.trade({ symbol: sym, side: 'sell', qty: shares });
        setPortfolio(res.portfolio);
        setToast(`Closed ${shares} ${sym} at ${money(res.fill.price)}.`);
        const fills = await api.trades().catch(() => null);
        if (fills) setTrades(fills.trades);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not close the position.');
      } finally {
        setBusy(false);
      }
    })();
  };

  return (
    <div className="practice">
      <div className="tapebar card">
        <div className="tape-group">
          <span className={`mkt-dot ${market?.open ? 'live' : 'closed'}`} />
          <strong>Practice desk</strong>
          <span className="muted">
            {market?.open ? 'market open' : 'market closed'} · fills at the latest quote
          </span>
        </div>

        <div className="tape-group practice-symbol">
          <label htmlFor="practice-symbol" className="sr-only">
            Instrument
          </label>
          <select
            id="practice-symbol"
            value={symbol}
            onChange={(e) => {
              setSymbol(e.target.value);
              setError(null);
              setQty(1);
            }}
          >
            {me.universe.map((u) => (
              <option key={u.symbol} value={u.symbol}>
                {u.symbol} — {u.name}
              </option>
            ))}
          </select>
        </div>

        <div className="tape-group tape-right">
          <span className="muted">
            {lastUpdated ? `Filled from ${clockTime(lastUpdated)} tape` : 'Loading tape…'}
          </span>
          <div className="countdown" title="Next market refresh">
            <svg viewBox="0 0 40 40">
              <circle cx="20" cy="20" r="16" className="ring-bg" />
              <circle
                cx="20"
                cy="20"
                r="16"
                className="ring-fg"
                strokeDasharray={`${(seconds / 60) * 100.53} 100.53`}
              />
            </svg>
            <span>{seconds}s</span>
          </div>
          <button className="btn ghost sm" onClick={() => void refresh()}>
            Refresh
          </button>
        </div>
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="practice-grid">
        <div className="card chart-card">
          <div className="instrument-head">
            <div className="instrument-id">
              <h2>{quote?.symbol ?? symbol}</h2>
              <span className="muted">{quote?.name ?? ''}</span>
              {quote && (
                <span className={`src-badge ${quote.source}`}>
                  {quote.source === 'live' ? 'live feed' : 'simulated feed'}
                </span>
              )}
            </div>
            <div className="instrument-price">
              <strong>{quote ? money(quote.price) : '—'}</strong>
              {quote && (
                <span className={quote.changePct >= 0 ? 'up' : 'down'}>
                  {quote.change >= 0 ? '+' : ''}
                  {money(quote.change)} ({pct(quote.changePct)})
                </span>
              )}
            </div>
            <div className="instrument-stats">
              <div>
                <span>Day range</span>
                <b>{quote ? `${money(quote.dayLow)} – ${money(quote.dayHigh)}` : '—'}</b>
              </div>
              <div>
                <span>Prev close</span>
                <b>{quote ? money(quote.prevClose) : '—'}</b>
              </div>
              <div>
                <span>Volume</span>
                <b>
                  {quote ? Intl.NumberFormat('en-US', { notation: 'compact' }).format(quote.volume) : '—'}
                </b>
              </div>
            </div>
          </div>
          {quote ? <PriceChart quote={quote} signal={signal} /> : <div className="chart-skeleton">Loading…</div>}
        </div>

        <div className="practice-side">
          {me.broker ? (
            <>
              <div className="card order-card">
                <div className="panel-head">
                  <h3>Order ticket</h3>
                  <span className="pill">market order</span>
                </div>

                <div className="side-toggle">
                  <button
                    className={side === 'buy' ? 'active buy' : ''}
                    onClick={() => setSide('buy')}
                    type="button"
                  >
                    Buy
                  </button>
                  <button
                    className={side === 'sell' ? 'active sell' : ''}
                    onClick={() => setSide('sell')}
                    type="button"
                  >
                    Sell
                  </button>
                </div>

                <div className="ticket practice-ticket">
                  <label className="qty">
                    <span>Shares</span>
                    <div className="stepper">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, (q || 1) - 1))}
                        aria-label="Fewer shares"
                      >
                        −
                      </button>
                      <input
                        type="number"
                        min={1}
                        value={qty}
                        onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                      />
                      <button
                        type="button"
                        onClick={() => setQty((q) => (q || 1) + 1)}
                        aria-label="More shares"
                      >
                        +
                      </button>
                    </div>
                  </label>
                  <div className="estimate">
                    <span>Estimated total</span>
                    <b>{money(estimate)}</b>
                  </div>
                </div>

                <div className="quick-qty">
                  {[1, 5, 10, 25].map((n) => (
                    <button key={n} type="button" onClick={() => setQty(n)}>
                      {n}
                    </button>
                  ))}
                  {position && (
                    <button
                      type="button"
                      className="all"
                      onClick={() => {
                        setSide('sell');
                        setQty(Math.max(1, Math.floor(position.qty)));
                      }}
                    >
                      all {position.qty}
                    </button>
                  )}
                </div>

                <button
                  className={`btn ${side === 'buy' ? 'buy' : 'sell'} block`}
                  onClick={submit}
                  disabled={busy || !quote}
                >
                  {busy
                    ? 'Working…'
                    : `${side === 'buy' ? 'Buy' : 'Sell'} ${Math.max(1, Math.floor(qty || 1))} ${symbol}`}
                </button>

                {side === 'buy' && portfolio && estimate > portfolio.cash && (
                  <p className="hint">That order exceeds your cash balance of {money(portfolio.cash)}.</p>
                )}
                {position && (
                  <p className="hint neutral">
                    Holding {position.qty} shares at {money(position.avgPrice)} ·{' '}
                    <span className={position.pnl >= 0 ? 'up' : 'down'}>
                      {position.pnl >= 0 ? '+' : ''}
                      {money(position.pnl)}
                    </span>
                  </p>
                )}
                <p className="micro-note">
                  Simulated fill at {quote ? money(quote.price) : 'the live price'} — no real order is
                  sent anywhere.
                </p>
              </div>

              <div className="card book-card">
                <div className="panel-head">
                  <h3>Account</h3>
                  <button className="text-btn" onClick={() => setBrokerOpen(true)}>
                    reset
                  </button>
                </div>
                <div className="book-stats">
                  <div>
                    <span>Equity</span>
                    <b>{portfolio ? money(portfolio.equity) : '—'}</b>
                  </div>
                  <div>
                    <span>Cash</span>
                    <b>{portfolio ? money(portfolio.cash) : '—'}</b>
                  </div>
                  <div>
                    <span>Total P&amp;L</span>
                    <b className={openPnl >= 0 ? 'up' : 'down'}>
                      {portfolio
                        ? `${portfolio.totalPnl >= 0 ? '+' : ''}${money(portfolio.totalPnl)}`
                        : '—'}
                    </b>
                  </div>
                </div>
                <p className="micro-note">
                  Paper balance {portfolio ? money(portfolio.startEquity, 0) : ''} · {portfolio?.positions.length ?? 0}{' '}
                  open position{(portfolio?.positions.length ?? 0) === 1 ? '' : 's'} · Edith can see this
                  book too.
                </p>
              </div>
            </>
          ) : (
            <div className="card order-card">
              <div className="panel-head">
                <h3>Start practising</h3>
                <span className="pill">not linked</span>
              </div>
              <p className="trade-copy">
                The simulator needs a paper account to trade. Link one — Edith sees it as well, so you can
                jump to the Coaching tab and ask her about any position.
              </p>
              <button className="btn primary block" onClick={() => setBrokerOpen(true)}>
                Link paper account
              </button>
              <p className="micro-note">Virtual cash, real prices, zero risk.</p>
            </div>
          )}
        </div>
      </div>

      <div className="practice-lower">
        <div className="card">
          <div className="panel-head">
            <h3>Open positions</h3>
            <span className="muted small">live marks</span>
          </div>
          {portfolio?.positions.length ? (
            <div className="table-scroll">
              <table className="positions">
                <thead>
                  <tr>
                    <th>Symbol</th>
                    <th>Qty</th>
                    <th>Avg</th>
                    <th>Last</th>
                    <th>P&amp;L</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {portfolio.positions.map((p) => (
                    <tr key={p.symbol}>
                      <td>
                        <button className="table-symbol" onClick={() => setSymbol(p.symbol)}>
                          {p.symbol}
                        </button>
                      </td>
                      <td>{p.qty}</td>
                      <td>{money(p.avgPrice)}</td>
                      <td>{money(p.price)}</td>
                      <td className={p.pnl >= 0 ? 'up' : 'down'}>
                        {p.pnl >= 0 ? '+' : ''}
                        {money(p.pnl)} ({p.pnlPct.toFixed(1)}%)
                      </td>
                      <td>
                        <button
                          className="btn ghost sm"
                          onClick={() => closePosition(p.symbol, p.qty)}
                          disabled={busy}
                        >
                          Close
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted small">No open positions yet. Place your first practice order above.</p>
          )}
        </div>

        <div className="card">
          <div className="panel-head">
            <h3>Recent fills</h3>
            <span className="muted small">{trades.length ? `last ${trades.length}` : 'none yet'}</span>
          </div>
          {trades.length ? (
            <ul className="fill-list">
              {trades.map((t) => (
                <li key={t.id}>
                  <span className={`fill-side ${t.side}`}>{t.side.toUpperCase()}</span>
                  <span className="fill-main">
                    <b>{t.qty}</b> {t.symbol} @ {money(t.price)}
                  </span>
                  <span className="fill-total">{money(t.qty * t.price)}</span>
                  <span className="fill-time">{clockTime(t.createdAt)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">Fills appear here after your first practice trade.</p>
          )}
        </div>
      </div>

      {brokerOpen && (
        <BrokerModal
          current={portfolio}
          onClose={() => setBrokerOpen(false)}
          onLinked={async () => {
            setBrokerOpen(false);
            await onMeChange();
            const book = await api.portfolio().catch(() => null);
            setPortfolio(book?.portfolio ?? null);
            const fills = await api.trades().catch(() => null);
            setTrades(fills?.trades ?? []);
            setToast('Paper account ready — place an order when you like.');
          }}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
