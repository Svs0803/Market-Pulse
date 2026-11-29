import { useState } from 'react';
import type { Portfolio } from '../../shared/types';
import { api } from '../api';
import { money } from '../format';

const BALANCES = [10_000, 25_000, 100_000, 250_000];

type Props = {
  onClose: () => void;
  onLinked: () => Promise<void> | void;
  current: Portfolio | null;
};

export default function BrokerModal({ onClose, onLinked, current }: Props) {
  const [balance, setBalance] = useState(BALANCES[1]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const link = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.linkBroker(balance);
      await onLinked();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not link the account.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <span className="eyebrow">Edith requests access</span>
            <h3>Link a trading account</h3>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>

        <p className="modal-copy">
          A linked account lets Edith see your cash, positions and P&amp;L in real time, so her answers
          are sized to your actual book instead of a generic example.
        </p>

        <div className="modal-note">
          <strong>Simulated, not a real brokerage.</strong> MarketPulse links a paper account funded
          with virtual cash. Live brokerage linking needs your broker’s API credentials and is not part
          of this build — nothing here can touch real money.
        </div>

        {current?.linked && (
          <p className="hint">
            You currently have {money(current.equity)} of paper equity. Linking again resets the account.
          </p>
        )}

        <div className="balance-grid">
          {BALANCES.map((b) => (
            <button
              key={b}
              className={`balance-chip ${balance === b ? 'active' : ''}`}
              onClick={() => setBalance(b)}
              type="button"
            >
              {money(b, 0)}
              <small>starting cash</small>
            </button>
          ))}
        </div>

        {error && <p className="form-error">{error}</p>}

        <div className="modal-actions">
          <button className="btn ghost" onClick={onClose} type="button">
            Not now
          </button>
          <button className="btn primary" onClick={() => void link()} disabled={busy} type="button">
            {busy ? 'Linking…' : `Link ${money(balance, 0)} paper account`}
          </button>
        </div>

        <p className="fineprint">You can unlink at any time from the Account tab.</p>
      </div>
    </div>
  );
}
