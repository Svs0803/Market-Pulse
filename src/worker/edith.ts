import type {
  ChatMessage,
  EdithResponse,
  LessonState,
  Portfolio,
  Quote,
  Signal,
  User,
} from '../shared/types';
import type { Env } from './env';
import { LESSONS, findLesson } from './lessons';

export type EdithContext = {
  user: User;
  focus: { quote: Quote; signal: Signal } | null;
  watchQuotes: Quote[];
  portfolio: Portfolio;
  lesson: LessonState | null;
  history: ChatMessage[];
};

const DEFAULT_SUGGESTIONS = [
  'Should I buy NVDA right now?',
  'Teach me trading from scratch',
  'How much should I risk on a trade?',
  'Link my trading account',
];

const money = (n: number) => `$${n.toFixed(2)}`;
const pct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;

type Term = { key: string; term: string; body: string };

const GLOSSARY: Term[] = [
  { key: 'share', term: 'Share', body: 'A share is a unit of ownership in a company. Own one share of Apple and you own a tiny slice of Apple — its profits, its assets, and its problems.' },
  { key: 'stock', term: 'Stock', body: 'A stock is the tradable ownership of a company, made of shares. "Stock" and "share" are used interchangeably in everyday speech.' },
  { key: 'ticker', term: 'Ticker', body: 'The short code an exchange uses for a company: AAPL for Apple, NVDA for NVIDIA. It is just an address, not a rating.' },
  { key: 'market cap', term: 'Market cap', body: 'Share price times shares outstanding. A $100 stock with 1 billion shares has a $100 billion market cap. It measures size, not value.' },
  { key: 'bid', term: 'Bid', body: 'The highest price a buyer is currently willing to pay. When you sell at market, you usually sell to the bid.' },
  { key: 'ask', term: 'Ask', body: 'The lowest price a seller will currently accept. When you buy at market, you usually pay the ask.' },
  { key: 'spread', term: 'Spread', body: 'The gap between bid and ask. It is an instant cost of trading — wide spreads on thin stocks can quietly eat 1–2% per round trip.' },
  { key: 'volume', term: 'Volume', body: 'How many shares traded in a period. Rising price on rising volume is a healthier move than rising price on fading volume.' },
  { key: 'liquidity', term: 'Liquidity', body: 'How easily you can buy or sell without moving the price. Big caps are liquid; small caps often are not. Illiquid markets punish market orders.' },
  { key: 'market order', term: 'Market order', body: 'An order that fills immediately at the best available price. Certain execution, uncertain price. Fine for liquid names.' },
  { key: 'limit order', term: 'Limit order', body: 'An order that only fills at your price or better. You control price, not whether it fills. The safer default outside mega-caps.' },
  { key: 'stop loss', term: 'Stop loss', body: 'A pre-set exit that closes your position if price falls to a level where your idea is proven wrong. Place it before you enter, not after you panic.' },
  { key: 'stop-limit', term: 'Stop-limit order', body: 'A stop that, once triggered, becomes a limit order. It protects your price but can refuse to fill in a fast gap — leaving you stuck in a falling stock.' },
  { key: 'take profit', term: 'Take profit', body: 'A pre-set exit at your target. Deciding the target before entry stops you from turning a winner into a break-even trade out of greed.' },
  { key: 'trailing stop', term: 'Trailing stop', body: 'A stop that follows price upward at a fixed distance. It locks in gains while letting a trend run — but normal pullbacks will sometimes knock you out.' },
  { key: 'position sizing', term: 'Position sizing', body: 'How many shares to buy. The formula: (equity × risk %) ÷ (entry − stop). It is the most important arithmetic in trading.' },
  { key: 'risk reward', term: 'Risk-reward', body: 'What you stand to make versus what you risk. At 1:2 you can win only 40% of trades and still be profitable. Aim for at least 1:2.' },
  { key: 'rsi', term: 'RSI', body: 'Relative Strength Index, a 0–100 momentum gauge. Above 70 is stretched, below 30 is washed out — but in strong trends it can stay pinned for weeks, so never use it alone.' },
  { key: 'macd', term: 'MACD', body: 'A momentum indicator built from two moving averages and a signal line. Crosses hint at momentum shifts, but it lags — use it to confirm, not to predict.' },
  { key: 'moving average', term: 'Moving average', body: 'The average closing price over N periods, redrawn each bar. The 20-period guides short-term trend, the 50 and 200 provide context. Price above a rising average is a simple uptrend filter.' },
  { key: 'sma', term: 'SMA', body: 'Simple moving average — an equal-weighted average of the last N closes. Slower and smoother than an EMA, and harder to fake out on noise.' },
  { key: 'ema', term: 'EMA', body: 'Exponential moving average, which weights recent prices more. It turns faster than an SMA, which helps in trends and hurts in chop.' },
  { key: 'support', term: 'Support', body: 'A price zone where buyers have repeatedly stepped in. It is a zone, not a line. A retest that holds is one of the cleanest low-risk entries.' },
  { key: 'resistance', term: 'Resistance', body: 'A zone where sellers have repeatedly appeared. A break above it on volume is a breakout; a rejection is a reason to stand aside.' },
  { key: 'breakout', term: 'Breakout', body: 'Price pushing through a well-defined level. Breakouts on heavy volume tend to follow through; quiet ones often fail and trap late buyers.' },
  { key: 'pullback', term: 'Pullback', body: 'A brief counter-move inside a trend. Buying a pullback in an uptrend is usually lower risk than buying the extension.' },
  { key: 'volatility', term: 'Volatility', body: 'How much price moves around. Higher volatility means bigger stops, smaller positions, and more chance of being shaken out.' },
  { key: 'atr', term: 'ATR', body: 'Average True Range — the typical size of a bar’s move. Traders use it to place stops and size positions relative to actual noise instead of guesses.' },
  { key: 'beta', term: 'Beta', body: 'How much a stock moves relative to the market. Beta 1.5 means it tends to move 1.5× the index, in both directions.' },
  { key: 'p/e', term: 'P/E ratio', body: 'Price divided by earnings per share. A high P/E means the market expects growth; it is a comparison tool within an industry, not a verdict.' },
  { key: 'eps', term: 'EPS', body: 'Earnings per share — company profit divided by shares outstanding. Beating or missing expectations moves stocks more than the absolute number.' },
  { key: 'dividend', term: 'Dividend', body: 'A cash payment to shareholders out of profits. Yield is the annual dividend divided by the share price.' },
  { key: 'market index', term: 'Index', body: 'A basket tracking a market, like the S&P 500. Most active traders fail to beat it, which is why it is the honest benchmark.' },
  { key: 'etf', term: 'ETF', body: 'A fund that trades like a stock and holds a basket of assets. SPY tracks the S&P 500, QQQ the Nasdaq 100 — cheap, liquid diversification.' },
  { key: 'long', term: 'Long', body: 'Owning an asset hoping it rises. Your loss is limited to what you paid; your upside is open-ended.' },
  { key: 'short', term: 'Short', body: 'Borrowing and selling an asset hoping to buy it back cheaper. Losses are theoretically unlimited, and borrow costs and short squeezes are real.' },
  { key: 'margin', term: 'Margin', body: 'Borrowed money from your broker. It magnifies gains and losses, and a margin call can force you out at the worst moment. Beginners should avoid it.' },
  { key: 'drawdown', term: 'Drawdown', body: 'The fall from your account’s peak to its trough. Down 50% needs +100% to recover, which is why protecting capital beats swinging for home runs.' },
  { key: 'diversification', term: 'Diversification', body: 'Spreading risk across positions and sectors so one bad idea cannot end you. It lowers variance, not necessarily returns.' },
  { key: 'fomo', term: 'FOMO', body: 'Fear of missing out — buying something already extended because it is moving. Usually it means becoming someone else’s exit liquidity.' },
  { key: 'gap', term: 'Gap', body: 'A jump between one close and the next open, usually on news. Gaps blow through stops, which is why position size matters more than stop placement.' },
  { key: 'short squeeze', term: 'Short squeeze', body: 'Shorts forced to buy back stock, pushing price higher and forcing more shorts out. Violent, rare, and dangerous to chase.' },
  { key: 'paper trading', term: 'Paper trading', body: 'Practising with simulated money at real prices. It trains mechanics and sizing without the risk — MarketPulse gives you one when you link an account with Edith.' },
  { key: 'bull market', term: 'Bull market', body: 'A sustained rising market, typically 20%+ off a low. Trends persist longer than feels comfortable, which is why fighting them is expensive.' },
  { key: 'bear market', term: 'Bear market', body: 'A sustained fall of 20%+ from highs. Cash and patience are legitimate positions; most beginners lose by trying to catch every bounce.' },
  { key: 'portfolio', term: 'Portfolio', body: 'Everything you own across accounts. Treat it as one risk budget: five tech stocks are closer to one bet than five.' },
  { key: 'journal', term: 'Trading journal', body: 'A record of every trade’s setup, size, reason, result and emotion. After fifty entries it shows you which setups pay and which you keep forcing.' },
];

function findTerm(text: string): Term | undefined {
  const lower = text.toLowerCase();
  let best: Term | undefined;
  for (const entry of GLOSSARY) {
    if (lower.includes(entry.key) && (!best || entry.key.length > best.key.length)) best = entry;
  }
  return best;
}

function sizing(ctx: EdithContext, entry: number, stop: number): { shares: number; riskUsd: number; riskPct: number } {
  const pctByTolerance = { conservative: 0.5, moderate: 1, aggressive: 2 } as const;
  const riskPct = pctByTolerance[ctx.user.riskTolerance] ?? 1;
  const equity = ctx.portfolio.linked ? ctx.portfolio.equity : 10_000;
  const riskUsd = Math.round((equity * riskPct) / 100);
  const distance = Math.abs(entry - stop);
  const shares = distance > 0 ? Math.max(1, Math.floor(riskUsd / distance)) : 1;
  return { shares, riskUsd, riskPct };
}

function lessonSuggestions(state: LessonState | null): string[] {
  if (!state) return ['Teach me trading from scratch', 'Should I buy my focus stock?', 'Explain risk management'];
  const lesson = findLesson(state.id);
  return [
    'Next step',
    `Explain ${lesson?.steps[Math.min(state.step, (lesson?.steps.length ?? 1) - 1)]?.title.toLowerCase() ?? 'this'}`,
    'How much should I risk on a trade?',
  ];
}

function advanceLesson(ctx: EdithContext, message: string, explicitId?: string): EdithResponse {
  const current = ctx.lesson;
  const wantsNext = /^(next|continue|go on|more|keep going|ok next)/i.test(message.trim());

  let lesson = current ? findLesson(current.id) : undefined;
  let step = current?.step ?? 0;

  if (explicitId) {
    lesson = findLesson(explicitId);
    step = 0;
  } else if (current && (wantsNext || /next (step|lesson)/i.test(message))) {
    step = current.step + 1;
  } else if (!current) {
    lesson = LESSONS[0];
    step = 0;
  } else {
    // Resume where we stopped.
    step = current.step;
  }

  if (!lesson) return coachReply(ctx, message);

  if (step >= lesson.steps.length) {
    const idx = LESSONS.findIndex((l) => l.id === lesson!.id);
    const nextLesson = LESSONS[idx + 1];
    if (nextLesson) {
      return {
        reply: `That’s the end of “${lesson.title}” — nice work. Next up: “${nextLesson.title}”, step 1 of ${nextLesson.steps.length}. ${nextLesson.steps[0].title}: ${nextLesson.steps[0].body}`,
        mode: 'coach',
        suggestions: ['Next step', 'Pause the lesson and check my chart', 'How much should I risk on a trade?'],
        lesson: { id: nextLesson.id, title: nextLesson.title, step: 0, total: nextLesson.steps.length },
      };
    }
    return {
      reply: `That is the whole curriculum — all six lessons. You now know market mechanics, charts, order types, risk, indicators and process. The next step is deliberate practice: run twenty paper trades, journal every one, and bring them to me to review. Ask me “how did my trades go?” anytime.`,
      mode: 'coach',
      suggestions: ['Review my paper trades', 'Should I buy my focus stock?', 'What is a good first setup?'],
      lesson: null,
    };
  }

  const stepContent = lesson.steps[step];
  return {
    reply: `“${lesson.title}” — step ${step + 1} of ${lesson.steps.length}: ${stepContent.title}. ${stepContent.body}`,
    mode: 'coach',
    suggestions: ['Next step', 'Explain RSI', 'How much should I risk on a trade?'],
    lesson: { id: lesson.id, title: lesson.title, step, total: lesson.steps.length },
  };
}

function signalReply(ctx: EdithContext): EdithResponse {
  const q = ctx.focus?.quote;
  const s = ctx.focus?.signal;
  if (!q || !s) {
    return {
      reply: 'Pick a ticker on the tape first and I will read it properly — price, trend, momentum, and where I would place a stop.',
      mode: 'coach',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  const position = ctx.portfolio.positions.find((p) => p.symbol === q.symbol);
  const size = sizing(ctx, s.entry, s.stop);
  const stance =
    s.action === 'BUY'
      ? `I lean buy on ${q.symbol}`
      : s.action === 'SELL'
        ? `I would stay out of — or sell — ${q.symbol}`
        : `${q.symbol} is a hold, not a setup right now`;

  let reply = `${stance} at ${s.confidence}% conviction. It is trading at ${money(q.price)}, ${pct(q.changePct)} today. ${s.reasons[0] ?? ''} ${s.reasons[1] ?? ''}`;
  reply += ` If you take it: entry near ${money(s.entry)}, stop ${money(s.stop)}, target ${money(s.target)} — about ${s.riskReward}:1 reward-to-risk.`;

  if (position) {
    reply += ` You already hold ${position.qty} shares at ${money(position.avgPrice)}, currently ${position.pnl >= 0 ? 'up' : 'down'} ${money(Math.abs(position.pnl))}. ${
      s.action === 'SELL'
        ? 'That argues for trimming or tightening your stop rather than adding.'
        : 'Manage the stop and let it work.'
    }`;
  } else if (ctx.portfolio.linked) {
    reply += ` At ${size.riskPct}% risk on your ${money(ctx.portfolio.equity)} account that is roughly ${size.shares} shares, risking ${money(size.riskUsd)}.`;
  } else {
    reply += ' Link a paper account and I will size it against your actual balance.';
  }
  reply += ' Educational read, not financial advice — verify the level before you click.';

  return {
    reply,
    mode: 'coach',
    suggestions: [
      `Why not the other way on ${q.symbol}?`,
      'Size a trade for me',
      ctx.portfolio.linked ? 'Review my positions' : 'Link my trading account',
    ],
    action: !ctx.portfolio.linked && !position ? 'link_broker' : undefined,
  };
}

function portfolioReply(ctx: EdithContext): EdithResponse {
  const p = ctx.portfolio;
  if (!p.linked) {
    return {
      reply: 'No paper account is linked yet. Tap the button below and I will open one with simulated cash, so I can size positions and talk you through trades without touching real money.',
      mode: 'coach',
      suggestions: ['Link my trading account', 'Teach me risk management', 'Should I buy my focus stock?'],
      action: 'link_broker',
    };
  }
  if (!p.positions.length) {
    return {
      reply: `You are fully in cash: ${money(p.cash)} available, nothing at risk. When you are ready, pick a ticker and ask me for a read before you size anything. Starting in cash is a position too.`,
      mode: 'coach',
      suggestions: ['Should I buy NVDA right now?', 'Teach me placing an order', 'How much should I risk on a trade?'],
    };
  }
  const lines = p.positions
    .map((pos) => `${pos.symbol} ${pos.qty} sh at ${money(pos.avgPrice)}, now ${money(pos.price)} (${pos.pnl >= 0 ? '+' : ''}${money(pos.pnl)})`)
    .join('; ');
  return {
    reply: `Your paper book: ${lines}. Cash ${money(p.cash)}, total equity ${money(p.equity)}, ${pct(p.totalPnlPct)} since you linked. ${
      p.totalPnl < 0
        ? 'You are down overall — that is the moment to cut size and re-read your plan, not to double up.'
        : 'You are green overall — protect it with stops rather than adding size.'
    }`,
    mode: 'coach',
    suggestions: ['Should I add to my positions?', 'Teach me risk management', 'What is my biggest risk here?'],
  };
}

function riskReply(ctx: EdithContext): EdithResponse {
  const tolerance = { conservative: 0.5, moderate: 1, aggressive: 2 }[ctx.user.riskTolerance] ?? 1;
  const equity = ctx.portfolio.linked ? ctx.portfolio.equity : 10_000;
  const riskUsd = Math.round((equity * tolerance) / 100);
  return {
    reply: `The rule I want you to internalise: risk ${tolerance}% of the account per trade, never more. That is ${money(riskUsd)} on ${money(equity)}. Then size from the stop, not from the price — shares = risk ÷ (entry − stop). If a $50 stock has a $2 stop, that is ${Math.max(1, Math.floor(riskUsd / 2))} shares. Eight losers in a row would still leave you with most of your capital.`,
    mode: 'coach',
    suggestions: ['Walk me through position sizing', 'Teach me about stop losses', 'Should I buy my focus stock?'],
  };
}

function glossaryReply(term: Term): EdithResponse {
  return {
    reply: `${term.term}: ${term.body}`,
    mode: 'coach',
    suggestions: ['Teach me that in context', 'Should I buy my focus stock?', 'How much should I risk on a trade?'],
  };
}

function linkReply(ctx: EdithContext): EdithResponse {
  if (ctx.portfolio.linked) {
    return {
      reply: `Your paper account ${ctx.portfolio.linked ? 'is already linked' : ''} — balance ${money(ctx.portfolio.equity)}, ${ctx.portfolio.positions.length} open position${ctx.portfolio.positions.length === 1 ? '' : 's'}. I can see it live, so ask me about any holding and I will tell you what I would do with it.`,
      mode: 'coach',
      suggestions: ['Review my positions', 'Should I buy my focus stock?', 'Teach me risk management'],
    };
  }
  return {
    reply: 'I would like to link a trading account so I can follow your cash, positions and P&L in real time instead of guessing. MarketPulse links a simulated paper account — real money stays untouched — and you can unlink it anytime. Shall I set it up?',
    mode: 'coach',
    suggestions: ['Link my trading account', 'What is paper trading?', 'Teach me risk management'],
    action: 'link_broker',
  };
}

function coachReply(ctx: EdithContext, message: string): EdithResponse {
  const text = message.toLowerCase().trim();

  if (!text) {
    return {
      reply: `I am Edith, your trading coach. I can read the tape with you, tell you when a setup looks worth taking, size it against your account, and teach you the whole game from zero. Ask me anything — or press the mic and just talk.`,
      mode: 'coach',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  if (/^(hi|hey|hello|yo|good morning|good evening)\b/.test(text)) {
    return {
      reply: `Hey ${ctx.user.displayName.split(' ')[0]} — Edith here. The tape refreshed moments ago${ctx.focus ? ` and ${ctx.focus.quote.symbol} is ${pct(ctx.focus.quote.changePct)}` : ''}. Want a read on your focus stock, a lesson from scratch, or a hand sizing a trade?`,
      mode: 'coach',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  if (/who are you|what can you do|what do you do/.test(text)) {
    return {
      reply: 'I am Edith, MarketPulse’s trading coach. I watch your watchlist refresh every minute, read trend and momentum, size trades against your account, teach lessons in plain English, and follow your paper positions so I can help while you trade. I speak, and you can speak back.',
      mode: 'coach',
      suggestions: DEFAULT_SUGGESTIONS,
    };
  }

  if (/\b(thanks|thank you|cheers|appreciate)\b/.test(text)) {
    return {
      reply: 'Any time. Keep your stops where you put them and your journal honest — that is most of the battle.',
      mode: 'coach',
      suggestions: ['Teach me the next lesson', 'Review my positions', 'Should I buy my focus stock?'],
    };
  }

  if (/\b(link|connect|broker|brokerage|trading account|real time|real-time|while i trade)\b/.test(text)) {
    return linkReply(ctx);
  }

  if (/\b(portfolio|position|positions|holding|holdings|pnl|p&l|balance|how am i doing)\b/.test(text)) {
    return portfolioReply(ctx);
  }

  if (/\b(risk|how much.*(buy|risk|invest)|size|sizing|stop loss|stop-loss)\b/.test(text)) {
    return riskReply(ctx);
  }

  const term = findTerm(text);
  if (term && /\b(what is|what's|explain|meaning|define|how does|tell me about|what does)\b/.test(text)) {
    return glossaryReply(term);
  }

  if (/\b(buy|sell|should i|entry|exit|target|when to|good time|setup|signal|long|short)\b/.test(text)) {
    return signalReply(ctx);
  }

  if (/\b(teach|learn|lesson|course|start|beginner|no idea|from scratch|curriculum)\b/.test(text)) {
    return advanceLesson(ctx, message);
  }

  if (term) return glossaryReply(term);

  if (/\b(plan|journal|psychology|discipline|emotion|fomo|revenge)\b/.test(text)) {
    return advanceLesson(ctx, 'psychology');
  }
  if (/\b(chart|candle|support|resistance|trend)\b/.test(text)) {
    return advanceLesson(ctx, 'charts');
  }
  if (/\b(order|limit|market order|fill)\b/.test(text)) {
    return advanceLesson(ctx, 'orders');
  }
  if (/\b(indicator|rsi|macd|moving average)\b/.test(text)) {
    return advanceLesson(ctx, 'signals');
  }

  const focus = ctx.focus;
  return {
    reply: `I can help with that, but let me make it concrete. ${
      focus
        ? `${focus.quote.symbol} is at ${money(focus.quote.price)} (${pct(focus.quote.changePct)}) and my read is ${focus.signal.action} at ${focus.signal.confidence}% confidence.`
        : 'Pick a ticker from the tape.'
    } Ask me “should I buy this?”, “teach me from scratch”, “explain RSI”, or “size a trade for me” — those four cover most of what a trader needs in a session.`,
    mode: 'coach',
    suggestions: DEFAULT_SUGGESTIONS,
  };
}

function contextBlock(ctx: EdithContext): string {
  const q = ctx.focus?.quote;
  const s = ctx.focus?.signal;
  const parts: string[] = [];
  parts.push(
    `User: ${ctx.user.displayName}, experience ${ctx.user.experience}, risk tolerance ${ctx.user.riskTolerance}.`,
  );
  if (q && s) {
    parts.push(
      `Focus ${q.symbol} (${q.name}): price ${money(q.price)}, ${pct(q.changePct)} today, day range ${money(
        q.dayLow,
      )}–${money(q.dayHigh)}. Signal ${s.action} ${s.confidence}% — RSI ${s.rsi}, SMA20 ${money(
        s.sma20,
      )}, trend ${s.trend}, volatility ${s.volatility}% per minute. Entry ${money(s.entry)}, stop ${money(
        s.stop,
      )}, target ${money(s.target)}, ${s.riskReward}:1. Reasons: ${s.reasons.join(' ')}`,
    );
  }
  parts.push(
    `Watchlist: ${ctx.watchQuotes
      .map((w) => `${w.symbol} ${money(w.price)} (${pct(w.changePct)})`)
      .join(', ') || 'none'}.`,
  );
  if (ctx.portfolio.linked) {
    parts.push(
      `Paper account: cash ${money(ctx.portfolio.cash)}, equity ${money(ctx.portfolio.equity)}, P&L ${pct(
        ctx.portfolio.totalPnlPct,
      )}. Positions: ${
        ctx.portfolio.positions
          .map((p) => `${p.symbol} ${p.qty}sh @ ${money(p.avgPrice)} now ${money(p.price)}`)
          .join('; ') || 'all cash'
      }.`,
    );
  } else {
    parts.push('Paper account: not linked yet.');
  }
  if (ctx.lesson) {
    const lesson = findLesson(ctx.lesson.id);
    const step = lesson?.steps[ctx.lesson.step];
    parts.push(
      `Lesson in progress: "${ctx.lesson.title}" step ${ctx.lesson.step + 1}/${ctx.lesson.total}${
        step ? ` — ${step.title}: ${step.body}` : ''
      }`,
    );
  }
  return parts.join('\n');
}

async function aiReply(env: Env, ctx: EdithContext, message: string): Promise<string | null> {
  const key = env.OPENAI_API_KEY;
  if (!key) return null;

  const base = (env.OPENAI_BASE_URL || 'https://freebuff.com/api/v1/paid/v1').replace(/\/+$/, '');
  const url = base.endsWith('/v1') ? `${base}/chat/completions` : `${base}/v1/chat/completions`;

  const system = `You are Edith, the in-app trading coach for MarketPulse.

Voice and rules:
- Warm, direct, expert. Plain prose only — your answer is spoken aloud and shown as subtitles. No markdown, no bullet symbols, no headings.
- Keep every reply under 100 words and at most four short sentences. Answer the question first, then one concrete next step.
- Educational analysis only. Never promise returns and never say "you should definitely". Add a brief risk note when giving a trade idea.
- Use only the LIVE DATA numbers below. Never invent a price, indicator or balance. If a number is missing, say so.
- For buy/sell questions: state a stance, one reason from the data, entry/stop/target, and position size when an account is linked.
- For a beginner, define jargon in a few words.
- MarketPulse links a simulated paper account only. Never claim a real broker is connected.
- If the user wants to trade and no paper account is linked, tell them to tap Link trading account.

LIVE DATA:
${contextBlock(ctx)}`;

  const history = ctx.history.slice(-10).map((m) => ({
    role: m.role === 'edith' ? 'assistant' : 'user',
    content: m.content,
  }));

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: env.OPENAI_MODEL || 'gpt-4o-mini',
        messages: [{ role: 'system', content: system }, ...history, { role: 'user', content: message }],
        temperature: 0.65,
        max_tokens: 320,
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as any;
    const text = data?.choices?.[0]?.message?.content;
    if (typeof text !== 'string' || !text.trim()) return null;
    return text.trim().replace(/\*\*/g, '').replace(/^[-•]\s*/gm, '');
  } catch {
    return null;
  }
}

export async function edithReply(
  env: Env,
  ctx: EdithContext,
  message: string,
): Promise<EdithResponse> {
  const text = message.toLowerCase().trim();

  // Lessons are curated so teaching is reliable even without a model key.
  const wantsLesson =
    /^(next|continue|go on|more|keep going)\b/.test(text) ||
    /\b(teach|lesson|learn|curriculum|course|from scratch|no idea|beginner)\b/.test(text);

  if (wantsLesson) {
    const topic =
      /psych|emotion|discipline/.test(text)
        ? 'psychology'
        : /chart|candle|support|resistance/.test(text)
          ? 'charts'
          : /order|limit|fill/.test(text)
            ? 'orders'
            : /risk|size|sizing/.test(text)
              ? 'risk'
              : /indicator|rsi|macd|average/.test(text)
                ? 'signals'
                : /market|basics|share|exchange/.test(text)
                  ? 'basics'
                  : undefined;
    const wantsNext = /^(next|continue|go on|more|keep going)/.test(text);
    return advanceLesson(ctx, message, topic);
  }

  const ai = await aiReply(env, ctx, message);
  if (ai) {
    const base = coachReply(ctx, message);
    return {
      ...base,
      reply: ai,
      mode: 'ai',
      suggestions: base.suggestions,
      action: base.action,
      lesson: base.lesson ?? null,
    };
  }

  return coachReply(ctx, message);
}
