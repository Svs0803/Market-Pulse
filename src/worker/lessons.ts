import type { Lesson } from '../shared/types';

export const LESSONS: Lesson[] = [
  {
    id: 'basics',
    title: 'How markets actually work',
    blurb: 'What a share is, who is on the other side of your trade, and why prices move.',
    steps: [
      {
        title: 'A share is ownership',
        body: 'A share is a small slice of a company. If a company has 1 billion shares and you own 100, you own one ten-millionth of it. You make money two ways: the price rises, or the company pays out part of its profit as a dividend. That is the whole foundation — everything else is about timing and risk.',
      },
      {
        title: 'Exchanges and hours',
        body: 'US stocks trade on exchanges like the NYSE and Nasdaq, from 9:30 to 16:00 New York time on weekdays. Pre-market and after-hours sessions exist, but they are thin, spreads are wider, and prices can gap. As a beginner, trade the regular session only. Liquidity is your friend.',
      },
      {
        title: 'Tickers, market cap, sectors',
        body: 'A ticker is just a short code: AAPL is Apple, NVDA is NVIDIA. Market cap is share price times shares outstanding — it tells you the size of the company, not whether it is cheap. Sectors group similar businesses, and money often rotates between them, which is why one stock can fall while the index rises.',
      },
      {
        title: 'Why prices move',
        body: 'Every price is the last trade where a buyer and seller agreed. A bid is what buyers offer, an ask is what sellers want, and the gap is the spread. Prices move when one side gets impatient and crosses the spread. News, earnings, interest rates and plain supply and demand all hit that order book.',
      },
      {
        title: 'What drives a stock over weeks',
        body: 'Over days, price is mostly noise and flow. Over weeks and months, earnings growth, guidance, margins and interest rates dominate. That is why a stock can beat estimates and still fall — expectations were higher. Trade the timeframe you can actually watch, and do not confuse a one-day move with a trend.',
      },
    ],
  },
  {
    id: 'charts',
    title: 'Reading a chart',
    blurb: 'Candles, timeframes, trends, and the levels that actually matter.',
    steps: [
      {
        title: 'The candle',
        body: 'Each candle packs four prices: open, high, low and close. The body is open to close; the wicks show the extremes. A long lower wick means sellers pushed price down and buyers took it back — a small clue about who is in control, never a guarantee.',
      },
      {
        title: 'Pick one timeframe',
        body: 'Your timeframe must match how long you hold. Day traders watch the 1, 5 and 15 minute charts. Swing traders use the daily. Looking at five timeframes at once produces contradictory signals. Pick one for entries and one higher timeframe for context — that is enough.',
      },
      {
        title: 'Trend structure',
        body: 'An uptrend is a series of higher highs and higher lows. A downtrend is lower highs and lower lows. When price chops between the same two levels, it is sideways. Trade with the trend and the odds are on your side; fight it and you need perfect timing.',
      },
      {
        title: 'Support and resistance',
        body: 'Support is a zone where buyers have repeatedly stepped in; resistance is where sellers have. They are zones, not exact lines, because crowds are messy. The highest-value signal is a retest: price breaks resistance, comes back to it, and holds — that is where risk is smallest.',
      },
      {
        title: 'Volume confirms',
        body: 'Volume is how many shares changed hands. A breakout on heavy volume is far more believable than a drift on light volume. If price rises while volume dries up, the move is running out of participants. When price and volume disagree, trust the volume more.',
      },
    ],
  },
  {
    id: 'orders',
    title: 'Placing your first order',
    blurb: 'Market, limit, stops, spreads — and the mechanics that quietly cost beginners money.',
    steps: [
      {
        title: 'Market orders',
        body: 'A market order fills immediately at whatever price is available. Great for liquid names, dangerous in thin ones — you can get slipped far from the price you saw. If you need certainty of execution and the stock trades millions of shares a day, a market order is fine.',
      },
      {
        title: 'Limit orders',
        body: 'A limit order says "fill me at this price or better." Buy limits sit below the market, sell limits above. You get price control but not guaranteed execution. For anything outside the largest stocks, use limits and accept that some trades will not fill.',
      },
      {
        title: 'Stop orders',
        body: 'A stop becomes a market order once a trigger price trades. It is your emergency exit. A stop-limit becomes a limit order instead, which protects your price but can leave you stuck in a falling stock if price gaps through it. For risk control, a plain stop is usually the honest choice.',
      },
      {
        title: 'Bid, ask and slippage',
        body: 'The bid is the best price buyers will pay, the ask the best sellers will take. Buy at the ask, sell at the bid, and the spread is an immediate cost. Wide spreads on cheap or illiquid stocks can be 1–2% — a real headwind before the trade even starts. Check the spread before you click.',
      },
      {
        title: 'Paper trade first',
        body: 'Paper trading uses simulated money and real prices. It will not reproduce the emotion of real risk, but it does train order mechanics, sizing and record-keeping. Run at least twenty paper trades in MarketPulse before you risk a dollar. You can link a paper account from Edith anytime.',
      },
    ],
  },
  {
    id: 'risk',
    title: 'Risk management',
    blurb: 'The part that decides whether you survive long enough to get good.',
    steps: [
      {
        title: 'The 1% rule',
        body: 'Never risk more than about 1% of your account on a single trade. Risk means the loss if your stop is hit, not the position size. Ten losers in a row at 1% still leaves you with 90% of your capital and a clear head; ten at 10% ends your career.',
      },
      {
        title: 'Stop before entry',
        body: 'Decide your exit before you buy. Place the stop where the idea is proven wrong — under support, under the recent swing low — not at an arbitrary dollar amount. If that stop requires a position so small you find it boring, the trade is simply too risky for your account.',
      },
      {
        title: 'Position sizing',
        body: 'Shares = (account equity × risk %) ÷ (entry price − stop price). A $10,000 account risking 1% with a $2 stop distance buys 50 shares. This formula is the single most useful piece of arithmetic in trading: it turns every idea into a size you can survive.',
      },
      {
        title: 'Risk-reward and win rate',
        body: 'If you risk $1 to make $2, you can be right only 40% of the time and still profit. That is why chasing tiny targets with wide stops destroys accounts. Demand at least 1:2 reward-to-risk, and let the maths — not hope — carry the strategy.',
      },
      {
        title: 'Drawdown maths',
        body: 'Losses compound against you: down 50% needs a 100% gain to recover. This asymmetry is why capital preservation beats hero trades. Track your maximum drawdown, cut size when you are in one, and never average down into a losing position without a written reason.',
      },
    ],
  },
  {
    id: 'signals',
    title: 'Indicators that matter',
    blurb: 'Moving averages, RSI, and how to combine them without drowning in noise.',
    steps: [
      {
        title: 'Moving averages',
        body: 'A moving average smooths price so you can see direction. The 20-period is a short-term trend guide; the 50 and 200 are bigger context. Price above a rising 20-period average is a simple uptrend filter, and it keeps you out of most chop.',
      },
      {
        title: 'RSI',
        body: 'RSI measures the speed of recent gains versus losses on a 0–100 scale. Above 70 is often called overbought, below 30 oversold — but in strong trends RSI can stay pinned for weeks. Use it to judge exhaustion, never as a standalone buy or sell button.',
      },
      {
        title: 'MACD and momentum',
        body: 'MACD compares two moving averages and plots the gap. When it crosses above its signal line, momentum is turning up. It lags, like every indicator, so it is best used to confirm a move you already see in price and volume rather than to predict one.',
      },
      {
        title: 'Confluence',
        body: 'A setup gets stronger when independent signals agree: price reclaims a level, volume expands, the trend is up, and RSI is not stretched. One signal is a guess, three agreeing signals is a plan. Write down which conditions must be true before you enter.',
      },
      {
        title: 'Less is more',
        body: 'Stacking ten indicators mostly produces paralysis, because they will always disagree somewhere. Two or three tools plus price action is plenty. If you cannot explain your setup in one sentence, you do not have a setup — you have a hope.',
      },
    ],
  },
  {
    id: 'psychology',
    title: 'Process and psychology',
    blurb: 'Plans, journaling, and the habits that stop you undoing your own edge.',
    steps: [
      {
        title: 'Write the plan first',
        body: 'Before the open, write: what I will trade, the setup I need, my size, my stop, my target, and what would make me stand aside. A plan written in advance is the only defence against deciding emotionally at the moment of maximum pressure.',
      },
      {
        title: 'FOMO and chasing',
        body: 'The urge to buy something already up 8% is FOMO, and it usually means you are the exit liquidity. If you missed the entry, the trade is gone — there will be another. Chasing turns a good strategy into a bad average price.',
      },
      {
        title: 'Revenge trading',
        body: 'After a loss, the brain wants the money back now. That is how one bad trade becomes five. Set a rule: after two losing trades in a day, stop. A cooling-off period costs you nothing and protects the account from your worst impulse.',
      },
      {
        title: 'Journal every trade',
        body: 'Record the setup, the reason, the size, the result and how you felt. Not for tax purposes — for pattern detection. After fifty trades you will see which setups actually pay and which ones you keep forcing because they are exciting.',
      },
      {
        title: 'Review the process',
        body: 'Judge yourself on execution, not on the day’s P&L. A good trade can lose; a bad trade can win. Weekly, review your journal and grade each decision against your rules. Consistency in process is what eventually produces consistency in results.',
      },
    ],
  },
];

export function findLesson(id: string): Lesson | undefined {
  return LESSONS.find((l) => l.id === id);
}
