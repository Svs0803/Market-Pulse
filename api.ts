import type {
  ChatMessage,
  EdithResponse,
  Lesson,
  LessonState,
  Me,
  Portfolio,
  Quote,
  Signal,
  Trade,
} from '../shared/types';

export type QuotesResponse = {
  quotes: Quote[];
  market: { open: boolean; label: string };
  refreshedAt: number;
  nextRefreshMs: number;
};

export type SignupChallengeResponse = {
  ok: true;
  email: string;
  expiresInMs: number;
  /** Present only when no email provider is configured, so the code can be shown locally. */
  devCode?: string;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    ...init,
  });
  const data = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

export const api = {
  signupStart: (body: { email: string; password: string; displayName: string }) =>
    request<SignupChallengeResponse>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  signupVerify: (body: { email: string; code: string }) =>
    request<{ ok: true }>('/api/auth/signup/verify', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  signupResend: (email: string) =>
    request<SignupChallengeResponse>('/api/auth/signup/resend', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),
  login: (body: { email: string; password: string }) =>
    request<{ ok: true }>('/api/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  me: () => request<Me>('/api/me'),
  updateMe: (body: {
    displayName?: string;
    experience?: string;
    riskTolerance?: string;
    watchlist?: string[];
  }) => request<{ ok: true }>('/api/me', { method: 'PATCH', body: JSON.stringify(body) }),
  quotes: (symbols: string[]) =>
    request<QuotesResponse>(`/api/quotes?symbols=${encodeURIComponent(symbols.join(','))}`),
  analysis: (symbol: string) =>
    request<{ quote: Quote; signal: Signal }>(`/api/analysis?symbol=${encodeURIComponent(symbol)}`),
  lessons: () => request<{ lessons: Lesson[] }>('/api/lessons'),
  messages: () => request<{ messages: ChatMessage[] }>('/api/messages'),
  edith: (body: { message: string; symbol: string; lesson: LessonState | null }) =>
    request<EdithResponse>('/api/edith', { method: 'POST', body: JSON.stringify(body) }),
  portfolio: () => request<{ portfolio: Portfolio }>('/api/portfolio'),
  trades: () => request<{ trades: Trade[] }>('/api/trades'),
  linkBroker: (startBalance: number) =>
    request<{ portfolio: Portfolio }>('/api/broker/link', {
      method: 'POST',
      body: JSON.stringify({ startBalance }),
    }),
  unlinkBroker: () => request<{ portfolio: Portfolio }>('/api/broker/unlink', { method: 'POST' }),
  trade: (body: { symbol: string; side: 'buy' | 'sell'; qty: number }) =>
    request<{ ok: true; fill: { symbol: string; side: string; qty: number; price: number }; portfolio: Portfolio }>(
      '/api/trade',
      { method: 'POST', body: JSON.stringify(body) },
    ),
};
