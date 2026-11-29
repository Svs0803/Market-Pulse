import { useCallback, useEffect, useRef, useState } from 'react';
import type { Me, Portfolio, Quote, Signal, LessonState } from '../../shared/types';
import { api } from '../api';
import { money } from '../format';
import {
  getStoredVoice,
  listVoiceOptions,
  previewNeural,
  previewVoice,
  setStoredVoice,
  speakBubbles,
  speakBubblesNeural,
  speechSynthesisSupported,
  splitBubbles,
  stopSpeech,
  type VoiceOption,
} from '../speech';

/** Stored value that means "use the server's neural voice". */
const NEURAL = 'neural';
import { useVoiceInput } from '../useVoiceInput';
import type { AskSeed } from './Terminal';

type ChatItem = {
  id: string;
  role: 'user' | 'edith';
  text: string;
  bubbles: string[];
  revealed: number;
  action?: 'link_broker';
};

const STARTERS = [
  'Teach me trading from scratch',
  'Should I buy my focus stock?',
  'How much should I risk on a trade?',
  'Link my trading account',
];

type Props = {
  me: Me;
  quote: Quote | null;
  signal: Signal | null;
  portfolio: Portfolio | null;
  seed: AskSeed | null;
  onOpenBroker: () => void;
};

export default function EdithPanel({ me, quote, signal, portfolio, seed, onOpenBroker }: Props) {
  const [items, setItems] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [pending, setPending] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(() => {
    try {
      return localStorage.getItem('mp_muted') === '1';
    } catch {
      return false;
    }
  });
  const [suggestions, setSuggestions] = useState<string[]>(STARTERS);
  const [lesson, setLesson] = useState<LessonState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasVoice, setHasVoice] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voiceUri, setVoiceUri] = useState(() => getStoredVoice() ?? NEURAL);
  const neural = !voiceUri || voiceUri === NEURAL;

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const cancelRef = useRef<(() => void) | null>(null);
  const busyRef = useRef(false);
  const mutedRef = useRef(muted);
  const neuralRef = useRef(true);
  const lessonRef = useRef<LessonState | null>(null);
  const symbolRef = useRef(quote?.symbol ?? me.watchlist[0] ?? 'AAPL');
  const seededRef = useRef(0);
  const sendRef = useRef<(text: string) => void>(() => {});

  symbolRef.current = quote?.symbol ?? me.watchlist[0] ?? 'AAPL';
  mutedRef.current = muted;
  neuralRef.current = neural;

  useEffect(() => {
    setHasVoice(typeof window !== 'undefined' && 'speechSynthesis' in window);
    let alive = true;
    api
      .messages()
      .then(({ messages }) => {
        if (!alive) return;
        setItems(
          messages.map((m) => {
            const bubbles = m.role === 'edith' ? splitBubbles(m.content) : [m.content];
            return {
              id: m.id,
              role: m.role,
              text: m.content,
              bubbles,
              revealed: bubbles.length,
            };
          }),
        );
      })
      .catch(() => undefined);
    return () => {
      alive = false;
      cancelRef.current?.();
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!speechSynthesisSupported()) return;
    const synth = window.speechSynthesis;
    const refresh = () => setVoices(listVoiceOptions());
    refresh();
    // Chrome fills the voice list asynchronously.
    synth.addEventListener?.('voiceschanged', refresh);
    const retry = window.setTimeout(refresh, 700);
    return () => {
      window.clearTimeout(retry);
      synth.removeEventListener?.('voiceschanged', refresh);
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [items, pending]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    mutedRef.current = next;
    try {
      localStorage.setItem('mp_muted', next ? '1' : '0');
    } catch {
      /* ignore */
    }
    if (next) {
      cancelRef.current?.();
      setSpeaking(false);
      setItems((list) => list.map((it) => ({ ...it, revealed: it.bubbles.length })));
    }
  };

  const send = useCallback(
    async (raw: string) => {
      const text = raw.trim();
      if (!text || busyRef.current) return;

      busyRef.current = true;
      setPending(true);
      setError(null);
      setInput('');
      setSuggestions([]);

      cancelRef.current?.();
      cancelRef.current = null;
      setSpeaking(false);

      const userId = crypto.randomUUID();
      setItems((list) => [
        ...list,
        { id: userId, role: 'user', text, bubbles: [text], revealed: 1 },
      ]);

      try {
        const res = await api.edith({
          message: text,
          symbol: symbolRef.current,
          lesson: lessonRef.current,
        });

        const bubbles = splitBubbles(res.reply);
        const id = crypto.randomUUID();
        setItems((list) => [
          ...list,
          {
            id,
            role: 'edith',
            text: res.reply,
            bubbles,
            revealed: 0,
            action: res.action,
          },
        ]);
        setSuggestions(res.suggestions?.length ? res.suggestions : STARTERS);
        setLesson(res.lesson ?? null);
        lessonRef.current = res.lesson ?? null;
        setPending(false);
        setSpeaking(true);

        const opts = {
          muted: mutedRef.current,
          onBubble: (index: number) =>
            setItems((list) =>
              list.map((item) =>
                item.id === id ? { ...item, revealed: Math.max(item.revealed, index + 1) } : item,
              ),
            ),
          onDone: () => setSpeaking(false),
        };
        cancelRef.current = neuralRef.current
          ? speakBubblesNeural(bubbles, opts)
          : speakBubbles(bubbles, opts);
      } catch (err) {
        const id = crypto.randomUUID();
        const msg = 'I lost the connection for a second there. Your account and this conversation are safe — ask me again.';
        setItems((list) => [
          ...list,
          { id, role: 'edith', text: msg, bubbles: [msg], revealed: 1 },
        ]);
        setError(err instanceof Error ? err.message : 'Edith is unreachable.');
        setPending(false);
      } finally {
        busyRef.current = false;
      }
    },
    [],
  );

  sendRef.current = (text: string) => void send(text);

  useEffect(() => {
    if (!seed || seed.id === seededRef.current) return;
    seededRef.current = seed.id;
    sendRef.current(seed.text);
  }, [seed]);

  const voice = useVoiceInput((text) => sendRef.current(text));

  const submitForm = (e: React.FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  const chooseVoice = (uri: string) => {
    const chosen = uri || NEURAL;
    setVoiceUri(chosen);
    setStoredVoice(chosen);
    stopSpeech();
    if (chosen === NEURAL) previewNeural();
    else previewVoice(chosen);
  };

  const skipSpeech = () => {
    cancelRef.current?.();
    cancelRef.current = null;
    setSpeaking(false);
    setItems((list) => list.map((it) => ({ ...it, revealed: it.bubbles.length })));
  };

  const status = pending ? 'thinking' : speaking ? 'speaking' : voice.listening ? 'listening' : 'ready';

  return (
    <section className="card edith">
      <header className="edith-head">
        <div className={`orb ${speaking ? 'speaking' : ''} ${pending ? 'thinking' : ''}`} aria-hidden>
          <span className="orb-inner" />
        </div>
        <div className="edith-id">
          <div className="edith-name">
            Edith
            <span className={`status ${status}`}>{status}</span>
          </div>
          <div className="edith-sub">
            AI trading coach · {quote?.symbol ?? 'markets'}
            {quote ? ` · ${money(quote.price)}` : ''}
          </div>
        </div>
        <div className="edith-tools">
          {speaking && (
            <button className="text-btn" onClick={skipSpeech}>
              skip voice
            </button>
          )}
          <button
            className="icon-btn"
            onClick={toggleMute}
            title={muted ? 'Unmute Edith' : 'Mute Edith'}
            aria-label={muted ? 'Unmute Edith' : 'Mute Edith'}
          >
            {muted ? (
              <svg viewBox="0 0 20 20" width="17" height="17">
                <path
                  d="M4 8h3l4-3v10l-4-3H4zM15 8l3 4M18 8l-3 4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            ) : (
              <svg viewBox="0 0 20 20" width="17" height="17">
                <path
                  d="M4 8h3l4-3v10l-4-3H4zM13.5 7.5a4 4 0 010 5M15.8 5.2a7 7 0 010 9.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>
        </div>
      </header>

      <div className="voice-pick">
        <span className="voice-pick-label">voice</span>
        <select
          value={voiceUri || NEURAL}
          onChange={(e) => chooseVoice(e.target.value)}
          aria-label="Edith's voice"
          title="The neural voice needs no setup; the others are installed on this device"
        >
          <option value={NEURAL}>{me.neuralVoice} · neural</option>
          {!neural && !voices.some((v) => v.uri === voiceUri) && (
            <option value={voiceUri}>Saved voice</option>
          )}
          {voices.map((v) => (
            <option key={v.uri} value={v.uri}>
              {v.name} · {v.lang}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="text-btn"
          onClick={() => (neural ? previewNeural() : previewVoice(voiceUri))}
          title="Hear this voice"
        >
          test
        </button>
      </div>

      {lesson && (
        <div className="lesson-badge">
          <span>Lesson · {lesson.title}</span>
          <b>
            step {lesson.step + 1}/{lesson.total}
          </b>
        </div>
      )}

      <div className="chat" ref={scrollRef}>
        {items.length === 0 && (
          <div className="edith-welcome">
            <div className="welcome-orb" aria-hidden>
              <span />
            </div>
            <h3>Edith, your market coach</h3>
            <p>
              Ask me anything about the tape — or start with one of these. Press the mic and just talk;
              I answer out loud, with captions.
            </p>
            <div className="welcome-grid">
              {STARTERS.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  className="welcome-card"
                  onClick={() => void send(starter)}
                  disabled={pending}
                >
                  {starter}
                </button>
              ))}
            </div>
            {!hasVoice && (
              <p className="micro-note">
                Your browser can’t synthesize speech here, so I’ll use text captions only.
              </p>
            )}
            <p className="welcome-note">Educational only · not financial advice</p>
          </div>
        )}

        {items.map((item) =>
          item.role === 'user' ? (
            <div key={item.id} className="msg user">
              <div className="bubble user-bubble">{item.text}</div>
            </div>
          ) : (
            <div key={item.id} className="msg edith-msg">
              <span className="msg-avatars" aria-hidden />
              {item.bubbles.slice(0, item.revealed).map((bubble, i) => (
                <div key={`${item.id}-${i}`} className="bubble edith-bubble">
                  <span className="bubble-label">EDITH · CAPTION</span>
                  {bubble}
                </div>
              ))}
              {item.action === 'link_broker' && item.revealed >= item.bubbles.length && (
                <button className="action-link" onClick={onOpenBroker}>
                  Link my trading account →
                </button>
              )}
            </div>
          ),
        )}

        {pending && (
          <div className="typing" aria-label="Edith is thinking">
            <span />
            <span />
            <span />
          </div>
        )}
      </div>

      {suggestions.length > 0 && !pending && items.length > 0 && (
        <div className="suggestions">
          {suggestions.slice(0, 4).map((s) => (
            <button key={s} className="suggestion" onClick={() => void send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form className="composer" onSubmit={submitForm}>
        <button
          type="button"
          className={`mic ${voice.listening ? 'live' : ''}`}
          onClick={() => (voice.listening ? voice.stop() : voice.start())}
          disabled={!voice.supported || pending}
          title={voice.supported ? 'Talk to Edith' : 'Voice input is not supported in this browser'}
          aria-label="Talk to Edith"
        >
          <svg viewBox="0 0 20 20" width="18" height="18">
            <path
              d="M10 3a2.2 2.2 0 012.2 2.2v4.3a2.2 2.2 0 11-4.4 0V5.2A2.2 2.2 0 0110 3zM5.5 9.2a4.5 4.5 0 009 0M10 13.7V17"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={
            voice.listening
              ? 'Listening… speak now'
              : pending
                ? 'Edith is thinking…'
                : `Ask Edith about ${quote?.symbol ?? 'the market'}…`
          }
          aria-label="Message Edith"
        />

        <button className="send" type="submit" disabled={!input.trim() || pending} aria-label="Send">
          <svg viewBox="0 0 20 20" width="18" height="18">
            <path
              d="M3.5 10h12m0 0l-4.6-4.6M15.5 10l-4.6 4.6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </form>

      {voice.listening && (
        <div className="interim">
          <span className="live-dot" /> {voice.interim || 'Listening…'}
        </div>
      )}
      {voice.error && <div className="voice-error">{voice.error}</div>}
      {!voice.supported && !voice.error && (
        <p className="micro-note center">Voice input needs Chrome, Edge or Safari.</p>
      )}
      {error && <div className="voice-error">{error}</div>}
    </section>
  );
}
