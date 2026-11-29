import { useEffect, useRef, useState } from 'react';

export type TabKind = 'coaching' | 'practice';

export type WorkspaceTab = {
  id: string;
  kind: TabKind;
};

type Props = {
  tabs: WorkspaceTab[];
  activeId: string;
  maxTabs: number;
  onSelect: (id: string) => void;
  onClose: (id: string) => void;
  onNew: (kind: TabKind) => void;
};

function TabIcon({ kind }: { kind: TabKind }) {
  if (kind === 'practice') {
    return (
      <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden>
        <path
          d="M3 15.5h14M5 15.5V9m4 6.5V5m4 10.5v-4m4 4V7.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden>
      <path
        d="M2.5 11h3l2-5 3 8.5 2.2-5.5 1.6 3h3.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function TabBar({ tabs, activeId, maxTabs, onSelect, onClose, onNew }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const atLimit = tabs.length >= maxTabs;

  return (
    <div className="tabbar">
      <div className="tab-list" role="tablist">
        {tabs.map((tab) => (
          <div
            key={tab.id}
            role="tab"
            aria-selected={tab.id === activeId}
            tabIndex={0}
            className={`tab-item ${tab.kind} ${tab.id === activeId ? 'active' : ''}`}
            onClick={() => onSelect(tab.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(tab.id);
              }
            }}
          >
            <span className="tab-icon">
              <TabIcon kind={tab.kind} />
            </span>
            <span className="tab-label">{tab.kind === 'coaching' ? 'Coaching' : 'Practice trading'}</span>
            <button
              className="tab-close"
              onClick={(e) => {
                e.stopPropagation();
                onClose(tab.id);
              }}
              aria-label={`Close ${tab.kind === 'coaching' ? 'Coaching' : 'Practice trading'} tab`}
              title="Close tab"
            >
              ×
            </button>
          </div>
        ))}

        <div className="newtab-wrap" ref={wrapRef}>
          <button
            className={`newtab ${atLimit ? 'disabled' : ''}`}
            onClick={() => !atLimit && setMenuOpen((open) => !open)}
            aria-label="Open a new tab"
            aria-expanded={menuOpen}
            title={atLimit ? `Limit of ${maxTabs} tabs` : 'New tab'}
          >
            +
          </button>

          {menuOpen && (
            <div className="newtab-menu" role="menu">
              <span className="newtab-title">Open a new tab</span>
              <button
                role="menuitem"
                onClick={() => {
                  onNew('coaching');
                  setMenuOpen(false);
                }}
              >
                <span className="menu-icon">
                  <TabIcon kind="coaching" />
                </span>
                <span className="menu-copy">
                  <strong>Coaching</strong>
                  <small>Live tape, Edith’s reads, lessons and your paper book</small>
                </span>
              </button>
              <button
                role="menuitem"
                onClick={() => {
                  onNew('practice');
                  setMenuOpen(false);
                }}
              >
                <span className="menu-icon">
                  <TabIcon kind="practice" />
                </span>
                <span className="menu-copy">
                  <strong>Practice trading</strong>
                  <small>Trading simulator on real live prices — orders, P&amp;L, fills</small>
                </span>
              </button>
              <p className="newtab-foot">Up to {maxTabs} tabs · each keeps its own state</p>
            </div>
          )}
        </div>
      </div>

      <span className="tabbar-hint">
        {tabs.length}/{maxTabs} tabs
      </span>
    </div>
  );
}
