export type Candle = { t: number; c: number };

export type Quote = {
  symbol: string;
  name: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  candles: Candle[];
  source: 'live' | 'simulated';
  updatedAt: number;
  dayHigh: number;
  dayLow: number;
  volume: number;
};

export type Signal = {
  symbol: string;
  action: 'BUY' | 'SELL' | 'HOLD';
  confidence: number;
  reasons: string[];
  entry: number;
  stop: number;
  target: number;
  riskReward: number;
  rsi: number;
  sma20: number;
  sma50: number;
  trend: 'uptrend' | 'downtrend' | 'sideways';
  volatility: number;
};

export type User = {
  id: string;
  email: string;
  displayName: string;
  experience: 'beginner' | 'intermediate' | 'advanced';
  riskTolerance: 'conservative' | 'moderate' | 'aggressive';
  createdAt: number;
};

export type BrokerLink = {
  broker: string;
  accountRef: string;
  mode: 'paper';
  startEquity: number;
  createdAt: number;
};

export type Position = {
  symbol: string;
  qty: number;
  avgPrice: number;
  price: number;
  marketValue: number;
  pnl: number;
  pnlPct: number;
};

export type Portfolio = {
  linked: boolean;
  cash: number;
  startEquity: number;
  positions: Position[];
  marketValue: number;
  equity: number;
  totalPnl: number;
  totalPnlPct: number;
};

export type Me = {
  user: User;
  watchlist: string[];
  broker: BrokerLink | null;
  aiEnabled: boolean;
  /** Server-side neural voice name, e.g. en-US-JennyNeural. */
  neuralVoice: string;
  universe: { symbol: string; name: string }[];
};

export type LessonState = {
  id: string;
  title: string;
  step: number;
  total: number;
};

export type EdithResponse = {
  reply: string;
  mode: 'ai' | 'coach';
  suggestions: string[];
  action?: 'link_broker';
  lesson?: LessonState | null;
};

export type Trade = {
  id: string;
  symbol: string;
  side: 'buy' | 'sell';
  qty: number;
  price: number;
  createdAt: number;
};

export type ChatMessage = {
  id: string;
  role: 'user' | 'edith';
  content: string;
  createdAt: number;
};

export type Lesson = {
  id: string;
  title: string;
  blurb: string;
  steps: { title: string; body: string }[];
};
