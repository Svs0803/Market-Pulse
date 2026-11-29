import { useCallback, useEffect, useState } from 'react';
import type { Me } from '../shared/types';
import { api } from './api';
import AuthScreen from './components/AuthScreen';
import Header from './components/Header';
import Terminal from './components/Terminal';
import PracticeView from './components/PracticeView';
import TabBar, { type TabKind, type WorkspaceTab } from './components/TabBar';
import AccountView from './components/AccountView';
import { stopSpeech } from './speech';

export type View = 'terminal' | 'account';

const MAX_TABS = 6;

const newTabId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `tab-${Math.random().toString(36).slice(2)}`;

export default function App() {
  const [me, setMe] = useState<Me | null>(null);
  const [checking, setChecking] = useState(true);
  const [view, setView] = useState<View>('terminal');
  const [tabs, setTabs] = useState<WorkspaceTab[]>(() => [{ id: newTabId(), kind: 'coaching' }]);
  const [activeId, setActiveId] = useState('');

  const currentId = activeId || tabs[0]?.id || '';

  const load = useCallback(async () => {
    try {
      setMe(await api.me());
    } catch {
      setMe(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signOut = async () => {
    stopSpeech();
    await api.logout().catch(() => undefined);
    setMe(null);
    setView('terminal');
    setTabs([{ id: newTabId(), kind: 'coaching' }]);
    setActiveId('');
  };

  const openTab = (kind: TabKind) => {
    if (tabs.length >= MAX_TABS) return;
    const tab: WorkspaceTab = { id: newTabId(), kind };
    setTabs((list) => [...list, tab]);
    setActiveId(tab.id);
    setView('terminal');
  };

  const closeTab = (id: string) => {
    const index = tabs.findIndex((tab) => tab.id === id);
    const next = tabs.filter((tab) => tab.id !== id);
    if (!next.length) {
      const replacement: WorkspaceTab = { id: newTabId(), kind: 'coaching' };
      setTabs([replacement]);
      setActiveId(replacement.id);
      return;
    }
    setTabs(next);
    if (currentId === id) {
      const neighbour = next[Math.max(0, index - 1)] ?? next[0];
      setActiveId(neighbour.id);
    }
  };

  if (checking) {
    return (
      <div className="boot">
        <div className="boot-mark" aria-hidden />
        <p>Connecting to the tape…</p>
      </div>
    );
  }

  if (!me) return <AuthScreen onAuthed={load} />;

  return (
    <div className="shell">
      <Header me={me} view={view} onNavigate={setView} onSignOut={signOut} />

      <main className="app-main">
        <div className={view === 'account' ? 'workspace hidden' : 'workspace'}>
          <TabBar
            tabs={tabs}
            activeId={currentId}
            maxTabs={MAX_TABS}
            onSelect={(id) => {
              setActiveId(id);
              setView('terminal');
            }}
            onClose={closeTab}
            onNew={openTab}
          />

          <div className="tab-panes">
            {tabs.map((tab) => {
              const isActive = tab.id === currentId;
              return (
                <div key={tab.id} className={`tab-pane ${isActive ? 'active' : ''}`} role="tabpanel">
                  {tab.kind === 'coaching' ? (
                    <Terminal
                      me={me}
                      onMeChange={load}
                      active={isActive}
                      initialSymbol={me.watchlist[0]}
                    />
                  ) : (
                    <PracticeView
                      me={me}
                      onMeChange={load}
                      active={isActive}
                      initialSymbol={me.watchlist[0]}
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {view === 'account' && <AccountView me={me} onMeChange={load} onSignOut={signOut} />}
      </main>

      <footer className="foot">
        <span>
          MarketPulse is an educational simulator. Quotes refresh every minute and may be delayed or
          simulated. Trades are paper only.
        </span>
        <span>Not financial advice.</span>
      </footer>
    </div>
  );
}
