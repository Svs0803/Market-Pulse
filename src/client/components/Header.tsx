import type { Me } from '../../shared/types';
import type { View } from '../App';
import { initials } from '../format';

type Props = {
  me: Me;
  view: View;
  onNavigate: (view: View) => void;
  onSignOut: () => void;
};

export default function Header({ me, view, onNavigate, onSignOut }: Props) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden>
          <svg viewBox="0 0 32 32">
            <path
              d="M3 18h5l3-8 4.5 13 3.5-9 2.5 4H29"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
        <span className="brand-name">
          Market<span>Pulse</span>
        </span>
        <span className={`mode-pill ${me.aiEnabled ? 'ai' : 'coach'}`}>
          {me.aiEnabled ? 'Edith · AI' : 'Edith · local coach'}
        </span>
      </div>

      <nav className="nav">
        <button
          className={view === 'terminal' ? 'nav-btn active' : 'nav-btn'}
          onClick={() => onNavigate('terminal')}
        >
          Desk
        </button>
        <button
          className={view === 'account' ? 'nav-btn active' : 'nav-btn'}
          onClick={() => onNavigate('account')}
        >
          Account
        </button>
      </nav>

      <div className="user-chip">
        <span className="avatar">{initials(me.user.displayName)}</span>
        <span className="user-meta">
          <strong>{me.user.displayName}</strong>
          <small>{me.broker ? `Linked · ${me.broker.accountRef}` : 'No trading account linked'}</small>
        </span>
        <button className="icon-btn" title="Sign out" onClick={onSignOut} aria-label="Sign out">
          <svg viewBox="0 0 20 20" width="16" height="16">
            <path
              d="M12.5 3.5h-7v13h7M13.5 10h-8m5-3.2L13.8 10l-3.3 3.2"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
    </header>
  );
}
