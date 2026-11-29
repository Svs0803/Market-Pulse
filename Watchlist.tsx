import type { Quote } from '../../shared/types';
import { money, pct } from '../format';

function Sparkline({ quote }: { quote: Quote }) {
  const values = quote.candles.slice(-45).map((c) => c.c);
  if (values.length < 2) return <span className="spark-placeholder" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((v, i) => `${(i / (values.length - 1)) * 60},${18 - ((v - min) / span) * 16}`)
    .join(' ');
  const up = quote.changePct >= 0;
  return (
    <svg className={`spark ${up ? 'up' : 'down'}`} viewBox="0 0 60 20" preserveAspectRatio="none">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

type Props = {
  quotes: Record<string, Quote>;
  symbols: string[];
  selected: string;
  onSelect: (symbol: string) => void;
};

export default function Watchlist({ quotes, symbols, selected, onSelect }: Props) {
  return (
    <div className="watchlist">
      <div className="panel-head">
        <h3>Watchlist</h3>
        <span className="muted small">refreshes 60s</span>
      </div>

      <div className="watch-rows">
        {symbols.map((sym) => {
          const q = quotes[sym];
          return (
            <button
              key={sym}
              className={`watch-row ${selected === sym ? 'active' : ''}`}
              onClick={() => onSelect(sym)}
            >
              <span className="watch-sym">
                <b>{sym}</b>
                <small>{q?.name ?? '—'}</small>
              </span>
              <span className="watch-spark">
                {q ? <Sparkline quote={q} /> : null}
              </span>
              <span className="watch-nums">
                <b>{q ? money(q.price) : '—'}</b>
                <em className={q && q.changePct < 0 ? 'down' : 'up'}>{q ? pct(q.changePct) : '—'}</em>
              </span>
            </button>
          );
        })}
      </div>

      <div className="watch-foot">
        <span className="pulse-dot" />
        Edith monitors {symbols.length} ticker{symbols.length === 1 ? '' : 's'} between scans
      </div>
    </div>
  );
}
