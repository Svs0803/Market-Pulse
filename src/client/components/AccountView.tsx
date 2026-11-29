import { useEffect, useState } from 'react';
import type { Me, Portfolio } from '../../shared/types';
import { api } from '../api';
import { money } from '../format';
import BrokerModal from './BrokerModal';

type Props = {
  me: Me;
  onMeChange: () => Promise<void>;
  onSignOut: () => void;
};

export default function AccountView({ me, onMeChange, onSignOut }: Props) {
  const [displayName, setDisplayName] = useState(me.user.displayName);
  const [experience, setExperience] = useState(me.user.experience);
  const [riskTolerance, setRiskTolerance] = useState(me.user.riskTolerance);
  const [watchlist, setWatchlist] = useState<string[]>(me.watchlist);
  const [portfolio, setPortfolio] = useState<Portfolio | null>(null);
  const [brokerOpen, setBrokerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!me.broker) {
      setPortfolio(null);
      return;
    }
    api
      .portfolio()
      .then(({ portfolio: p }) => setPortfolio(p))
      .catch(() => undefined);
  }, [me.broker]);

  const available = me.universe.filter((u) => !watchlist.includes(u.symbol));

  const save = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await api.updateMe({ displayName, experience, riskTolerance, watchlist });
      await onMeChange();
      setNotice('Saved to your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    setBusy(true);
    try {
      await api.unlinkBroker();
      setPortfolio(null);
      await onMeChange();
      setNotice('Trading account unlinked. Positions and trades were cleared.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unlink.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="account">
      <div className="account-head">
        <div>
          <span className="eyebrow">Your account</span>
          <h1>{me.user.displayName}</h1>
          <p className="muted">
            {me.user.email} · member since{' '}
            {new Date(me.user.createdAt).toLocaleDateString('en-US', {
              month: 'long',
              year: 'numeric',
            })}
          </p>
        </div>
        <div className="account-actions">
          <span className={`mode-pill ${me.aiEnabled ? 'ai' : 'coach'}`}>
            {me.aiEnabled ? 'Edith · AI model' : 'Edith · local coach'}
          </span>
          <button className="btn ghost" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </div>

      {notice && <div className="banner success">{notice}</div>}
      {error && <div className="banner error">{error}</div>}

      <div className="account-grid">
        <section className="card acct-card">
          <h3>Trader profile</h3>
          <p className="muted small">
            Edith uses this to pitch explanations and risk at the right level.
          </p>

          <label className="field">
            <span>Display name</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} />
          </label>

          <label className="field">
            <span>Experience</span>
            <select value={experience} onChange={(e) => setExperience(e.target.value as typeof experience)}>
              <option value="beginner">Beginner — teach me everything</option>
              <option value="intermediate">Intermediate — I know the basics</option>
              <option value="advanced">Advanced — talk shop</option>
            </select>
          </label>

          <label className="field">
            <span>Risk tolerance</span>
            <select
              value={riskTolerance}
              onChange={(e) => setRiskTolerance(e.target.value as typeof riskTolerance)}
            >
              <option value="conservative">Conservative — 0.5% per trade</option>
              <option value="moderate">Moderate — 1% per trade</option>
              <option value="aggressive">Aggressive — 2% per trade</option>
            </select>
          </label>

          <div className="watch-editor">
            <span className="field-label">Watchlist ({watchlist.length}/12)</span>
            <div className="chip-row">
              {watchlist.map((sym) => (
                <span key={sym} className="symbol-chip">
                  {sym}
                  <button
                    type="button"
                    onClick={() => setWatchlist((list) => list.filter((s) => s !== sym))}
                    disabled={watchlist.length <= 1}
                    aria-label={`Remove ${sym}`}
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
            {available.length > 0 && watchlist.length < 12 && (
              <select
                className="add-symbol"
                value=""
                onChange={(e) => {
                  if (e.target.value) setWatchlist((list) => [...list, e.target.value]);
                }}
              >
                <option value="">Add a ticker…</option>
                {available.map((u) => (
                  <option key={u.symbol} value={u.symbol}>
                    {u.symbol} — {u.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button className="btn primary" onClick={() => void save()} disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </section>

        <section className="card acct-card">
          <h3>Trading account</h3>
          {me.broker && portfolio ? (
            <>
              <div className="link-row">
                <div>
                  <b>{me.broker.broker}</b>
                  <small>
                    {me.broker.accountRef} · linked{' '}
                    {new Date(me.broker.createdAt).toLocaleDateString('en-US')}
                  </small>
                </div>
                <span className="pill ok">paper</span>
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
                  <span>P&amp;L</span>
                  <b className={portfolio.totalPnl >= 0 ? 'up' : 'down'}>
                    {portfolio.totalPnl >= 0 ? '+' : ''}
                    {money(portfolio.totalPnl)}
                  </b>
                </div>
              </div>

              {portfolio.positions.length > 0 ? (
                <table className="positions">
                  <thead>
                    <tr>
                      <th>Symbol</th>
                      <th>Qty</th>
                      <th>Avg</th>
                      <th>Now</th>
                      <th>P&amp;L</th>
                    </tr>
                  </thead>
                  <tbody>
                    {portfolio.positions.map((p) => (
                      <tr key={p.symbol}>
                        <td>{p.symbol}</td>
                        <td>{p.qty}</td>
                        <td>{money(p.avgPrice)}</td>
                        <td>{money(p.price)}</td>
                        <td className={p.pnl >= 0 ? 'up' : 'down'}>
                          {p.pnl >= 0 ? '+' : ''}
                          {money(p.pnl)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="muted small">No open positions. Edith still sees your cash balance.</p>
              )}

              <div className="row-actions">
                <button className="btn ghost" onClick={() => setBrokerOpen(true)} disabled={busy}>
                  Reset with new balance
                </button>
                <button className="btn danger-ghost" onClick={() => void unlink()} disabled={busy}>
                  Unlink
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="muted small">
                Edith can only coach your live book when an account is linked. She’ll ask you in chat
                too — it takes one tap.
              </p>
              <button className="btn primary" onClick={() => setBrokerOpen(true)}>
                Link a paper trading account
              </button>
              <p className="micro-note">
                Simulated only. Live brokerage linking requires broker API credentials and isn’t
                enabled in this build.
              </p>
            </>
          )}
        </section>

        <section className="card acct-card">
          <h3>Edith</h3>
          <div className="kv">
            <span>Model</span>
            <b>{me.aiEnabled ? 'Hosted AI + curated coach' : 'Built-in coach'}</b>
          </div>
          <div className="kv">
            <span>Voice</span>
            <b>Browser speech synthesis</b>
          </div>
          <div className="kv">
            <span>Voice input</span>
            <b>Browser speech recognition</b>
          </div>
          <div className="kv">
            <span>Captions</span>
            <b>Always on</b>
          </div>
          <p className="micro-note">
            {me.aiEnabled
              ? 'Edith is answering with the hosted model, grounded in your live prices and paper book.'
              : 'Edith is running her built-in coaching engine: curated lessons, indicator reads and position sizing from your live quotes. Set an OPENAI_API_KEY on the Worker to switch her to the hosted model.'}
          </p>
        </section>

        <section className="card acct-card">
          <h3>Saved data</h3>
          <ul className="saved-list">
            <li>Profile and risk settings</li>
            <li>Watchlist ({me.watchlist.length} tickers)</li>
            <li>Conversation history with Edith</li>
            <li>Paper positions and trade fills</li>
          </ul>
          <p className="micro-note">
            Everything above is stored against this account, so signing back in restores your desk
            exactly as you left it.
          </p>
        </section>
      </div>

      {brokerOpen && (
        <BrokerModal
          current={portfolio}
          onClose={() => setBrokerOpen(false)}
          onLinked={async () => {
            setBrokerOpen(false);
            await onMeChange();
            const p = await api.portfolio().catch(() => null);
            setPortfolio(p?.portfolio ?? null);
            setNotice('Paper account linked.');
          }}
        />
      )}
    </div>
  );
}
