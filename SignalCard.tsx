import type { Quote, Signal } from '../../shared/types';
import { money } from '../format';

type Props = {
  signal: Signal | null;
  quote: Quote | null;
  onAsk: () => void;
};

export default function SignalCard({ signal, quote, onAsk }: Props) {
  if (!signal || !quote) {
    return (
      <div className="card signal-card">
        <div className="panel-head">
          <h3>Edith’s read</h3>
        </div>
        <p className="muted small">Waiting for the next scan…</p>
      </div>
    );
  }

  const tone = signal.action.toLowerCase();

  return (
    <div className={`card signal-card ${tone}`}>
      <div className="signal-head">
        <div>
          <span className="eyebrow">Edith’s read · {quote.symbol}</span>
          <div className="signal-title">
            <span className={`badge ${tone}`}>{signal.action}</span>
            <span className="confidence">{signal.confidence}% conviction</span>
            <span className="trend-tag">{signal.trend}</span>
          </div>
        </div>
        <button className="btn ghost sm" onClick={onAsk}>
          Ask Edith why
        </button>
      </div>

      <div className="conf-bar">
        <i style={{ width: `${signal.confidence}%` }} />
      </div>

      <div className="levels">
        <div>
          <span>Entry</span>
          <b>{money(signal.entry)}</b>
        </div>
        <div>
          <span>Stop</span>
          <b className="stop-text">{money(signal.stop)}</b>
        </div>
        <div>
          <span>Target</span>
          <b className="target-text">{money(signal.target)}</b>
        </div>
        <div>
          <span>R : R</span>
          <b>{signal.riskReward.toFixed(1)} : 1</b>
        </div>
        <div>
          <span>RSI</span>
          <b>{signal.rsi}</b>
        </div>
        <div>
          <span>Avg move</span>
          <b>{signal.volatility}%</b>
        </div>
      </div>

      <ul className="reasons">
        {signal.reasons.map((reason, i) => (
          <li key={i}>{reason}</li>
        ))}
      </ul>

      <p className="micro-note">
        Model output for education, not a recommendation. Levels are derived from this session’s candles.
      </p>
    </div>
  );
}
