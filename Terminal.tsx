import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Me, Portfolio, Quote, Signal } from '../../shared/types';
import { api } from '../api';
import { money, pct } from '../format';
import Watchlist from './Watchlist';
import PriceChart from './PriceChart';
import SignalCard from './SignalCard';
import TradePanel from './TradePanel';
import EdithPanel from './EdithPanel';
import BrokerModal from './BrokerModal';

export type AskSeed = { id: number; text: string };

type Props = {
  me: Me;
  onMeChange: () => Promise<void>;
  initialSymbol?: string;
  active?: boolean;
};

export default function Terminal({ me, onMeChange, initialSymbol, active = true }: Props) {
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [symbol, setSymbol] = useState(initialSymbol || me.watchlist[0] || 'AAPL');
  const [signal, setSignal] = useState<Signal | null>(null);
  const [market, setMarket] = useState<{ open: boolean; label: string } | null>(null);
  const [seconds, setSeconds] = useState(60);
  const [lastUpdated, setLastUpdated] = useState<number | null>(null);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [brokerOpen, setBrokerOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [askSeed, setAskSeed] = useState<AskSeed | null>(null);

  const symbols = useMemo(
    () => [...new Set([...me.watchlist, symbol])],
    [me.watchlist, symbol],
  );
  const symbolsKey = symbols.join(',');
  const symbolRef = useRef(symbol);
  symbolRef.current = symbol;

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
      } catch (err) {
        if (!quiet) setError(err instanceof Error ? err.message : 'Could not refresh the tape.');
      }
    },
    [symbolsKey],
  );

  const activeRef = useRef(active);
  useEffect(() => {
    if (active && !activeRef.current) void refresh(true);
    activeRef.current = active;
  }, [active, refresh]);

  useEffect(() => {
    let cancelled = false;
    const secondsRef = { value: 60 };
    setSeconds(60);
    void refresh();
    const id = window.setInterval(() => {
      if (cancelled) return;
      secondsRef.value -= 1;
      if (secondsRef.value <= 0) {
        secondsRef.value = 60;
        void refresh(true);
      }
      setSeconds(secondsRef.value);
    }, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [refresh]);

  const loadPortfolio = useCallback(async () => {
    if (!me.broker) {
      setPortfolio(null);
      return;
    }
    try {
      const data = await api.portfolio();
      setPortfolio(data.portfolio);
    } catch {
      /* keep the last known book */
    }
  }, [me.broker]);

  useEffect(() => {
    void loadPortfolio();
  }, [loadPortfolio]);

  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(id);
  }, [toast]);

  const quote = quotes[symbol] ?? null;

  const placeTrade = async (side: 'buy' | 'sell', qty: number) => {
    const res = await api.trade({ symbol, side, qty });
    setPortfolio(res.portfolio);
    setToast(
      `${side === 'buy' ? 'Bought' : 'Sold'} ${qty} ${symbol} at ${money(res.fill.price)} — paper fill.`,
    );
  };

  const onLinked = async () => {
    setBrokerOpen(false);
    await onMeChange();
    await loadPortfolio();
    setToast('Paper account linked. Edith can now follow your cash, positions and P&L.');
  };

  const indexes = ['SPY', 'QQQ'].map((s) => quotes[s]).filter(Boolean) as Quote[];

  return (
    <div className="terminal">
      <div className="tapebar card">
        <div className="tape-group">
          <span className={`mkt-dot ${market?.open ? 'live' : 'closed'}`} />
          <strong>{market?.open ? 'Market open' : 'Market closed'}</strong>
          <span className="muted">{market?.label ?? '—'} · recurring 60s scan</span>
        </div>

        <div className="tape-group tape-indexes">
          {indexes.map((q) => (
            <span key={q.symbol} className="index-chip">
              <span>{q.symbol}</span>
              <b>{money(q.price)}</b>
              <em className={q.changePct >= 0 ? 'up' : 'down'}>{pct(q.changePct)}</em>
            </span>
          ))}
        </div>

        <div className="tape-group tape-right">
          <span className="muted">
            {lastUpdated
              ? `Scanned ${new Date(lastUpdated).toLocaleTimeString('en-US', {
                  hour: '2-digit',
                  minute: '2-digit',
                  second: '2-digit',
                })}`
              : 'Scanning…'}
          </span>
          <div className="countdown" title="Time until the next tape scan">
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
            Scan now
          </button>
        </div>
      </div>

      {error && <div className="banner error">{error}</div>}

      <div className="terminal-grid">
        <section className="card panel watch-panel">
          <Watchlist
            quotes={quotes}
            symbols={me.watchlist}
            selected={symbol}
            onSelect={setSymbol}
          />
        </section>

        <section className="col-mid">
          <div className="card chart-card">
            <div className="instrument-head">
              <div className="instrument-id">
                <h2>{quote?.symbol ?? symbol}</h2>
                <span className="muted">{quote?.name ?? 'Loading…'}</span>
                {quote && (
                  <span className={`src-badge ${quote.source}`} title="Data source">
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
                  <b>{quote ? Intl.NumberFormat('en-US', { notation: 'compact' }).format(quote.volume) : '—'}</b>
                </div>
              </div>
            </div>
            {quote ? (
              <PriceChart quote={quote} signal={signal} />
            ) : (
              <div className="chart-skeleton">Loading the tape…</div>
            )}
          </div>

          <SignalCard
            signal={signal}
            quote={quote}
            onAsk={() =>
              setAskSeed({
                id: Date.now(),
                text: `Should I buy or sell ${symbol} right now, and where do you put the stop?`,
              })
            }
          />

          <TradePanel
            quote={quote}
            portfolio={portfolio}
            onLink={() => setBrokerOpen(true)}
            onSubmit={placeTrade}
          />
        </section>

        <aside className="col-right">
          <EdithPanel
            me={me}
            quote={quote}
            signal={signal}
            portfolio={portfolio}
            seed={askSeed}
            onOpenBroker={() => setBrokerOpen(true)}
          />
        </aside>
      </div>

      {brokerOpen && (
        <BrokerModal
          onClose={() => setBrokerOpen(false)}
          onLinked={onLinked}
          current={portfolio}
        />
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
