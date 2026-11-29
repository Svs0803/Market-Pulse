import { useEffect, useState } from 'react';
import { api } from '../api';

const RESEND_SECONDS = 30;

export default function AuthScreen({ onAuthed }: { onAuthed: () => Promise<void> }) {
  const [mode, setMode] = useState<'login' | 'signup'>('signup');
  const [stage, setStage] = useState<'form' | 'verify'>('form');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      if (mode === 'login') {
        await api.login({ email, password });
        await onAuthed();
        return;
      }
      const challenge = await api.signupStart({ email, password, displayName });
      setPendingEmail(challenge.email);
      setDevCode(challenge.devCode ?? null);
      setCode(challenge.devCode ?? '');
      setNotice(null);
      setStage('verify');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.signupVerify({ email: pendingEmail, code });
      await onAuthed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const challenge = await api.signupResend(pendingEmail);
      setDevCode(challenge.devCode ?? null);
      if (challenge.devCode) setCode(challenge.devCode);
      setNotice('A new code is on its way.');
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const backToForm = () => {
    setStage('form');
    setCode('');
    setDevCode(null);
    setNotice(null);
    setError(null);
  };

  return (
    <div className="auth">
      <div className="auth-left">
        <div className="brand brand-lg">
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
        </div>

        <h1 className="auth-title">
          The tape, every minute.
          <br />
          <em>And a coach who talks back.</em>
        </h1>
        <p className="auth-sub">
          Edith reads your watchlist as it refreshes, tells you when a setup is worth taking, sizes it
          against your account, and teaches you the whole game from zero — out loud, with captions.
        </p>

        <ul className="auth-points">
          <li>
            <span className="dot" /> Live prices rescanned every 60 seconds
          </li>
          <li>
            <span className="dot" /> Talk to Edith with your voice, hear her answer
          </li>
          <li>
            <span className="dot" /> Your account, watchlist and chat saved to your profile
          </li>
          <li>
            <span className="dot" /> Link a paper trading account she can coach in real time
          </li>
        </ul>

        <div className="auth-orb" aria-hidden>
          <div className="orb-core" />
          <div className="orb-ring" />
          <div className="orb-ring delay" />
        </div>
      </div>

      <div className="auth-right">
        {stage === 'verify' ? (
          <form className="auth-card" onSubmit={verify}>
            <p className="auth-eyebrow">Step 2 of 2</p>
            <h2 className="auth-verify-title">Verify your email</h2>
            <p className="auth-card-note">
              Enter the 6-digit code we sent to <strong className="auth-email">{pendingEmail}</strong>. It
              expires in 10 minutes.
            </p>

            {devCode && (
              <p className="otp-dev">
                No email provider is set up, so your code is <b>{devCode}</b>. It is also in the server
                log.
              </p>
            )}

            <label className="field">
              <span>Verification code</span>
              <input
                className="otp-input"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                placeholder="000000"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                autoFocus
                required
              />
            </label>

            {notice && <p className="otp-notice">{notice}</p>}
            {error && <p className="form-error">{error}</p>}

            <button className="btn primary block" type="submit" disabled={busy || code.length !== 6}>
              {busy ? 'Verifying…' : 'Verify and create account'}
            </button>

            <div className="otp-actions">
              <button type="button" className="link-btn" onClick={backToForm} disabled={busy}>
                Change email
              </button>
              <button
                type="button"
                className="link-btn"
                onClick={resend}
                disabled={busy || cooldown > 0}
              >
                {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
              </button>
            </div>

            <p className="fineprint">
              We only use your email to confirm it is you. No market spam, ever.
            </p>
          </form>
        ) : (
          <form className="auth-card" onSubmit={submit}>
            <div className="tabs">
              <button
                type="button"
                className={mode === 'signup' ? 'tab active' : 'tab'}
                onClick={() => {
                  setMode('signup');
                  setError(null);
                }}
              >
                Create account
              </button>
              <button
                type="button"
                className={mode === 'login' ? 'tab active' : 'tab'}
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
              >
                Sign in
              </button>
            </div>

            <p className="auth-card-note">
              {mode === 'signup'
                ? 'One account, saved for good. We email you a 6-digit code to confirm the address before it goes live.'
                : 'Welcome back. Your watchlist and Edith’s memory pick up where you left off.'}
            </p>

            {mode === 'signup' && (
              <label className="field">
                <span>Name</span>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Alex"
                  autoComplete="name"
                />
              </label>
            )}

            <label className="field">
              <span>Email</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                required
              />
            </label>

            {error && <p className="form-error">{error}</p>}

            <button className="btn primary block" type="submit" disabled={busy}>
              {busy ? 'Working…' : mode === 'signup' ? 'Send verification code' : 'Sign in'}
            </button>

            <p className="fineprint">
              MarketPulse is a simulator. No real money is ever moved, and nothing here is financial
              advice.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
