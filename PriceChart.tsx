import type { Quote, Signal } from '../../shared/types';
import { money } from '../format';

export default function PriceChart({ quote, signal }: { quote: Quote; signal: Signal | null }) {
  const candles = quote.candles;
  const width = 820;
  const height = 300;
  const padY = 22;

  if (candles.length < 2) {
    return <div className="chart-skeleton">Not enough price history yet.</div>;
  }

  const values = candles.map((c) => c.c);
  const min = Math.min(...values, quote.prevClose);
  const max = Math.max(...values, quote.prevClose);
  const span = max - min || 1;
  const x = (i: number) => (i / (candles.length - 1)) * width;
  const y = (v: number) => padY + (1 - (v - min) / span) * (height - padY * 2);

  const line = candles.map((c, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(c.c).toFixed(1)}`).join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;

  const smaPoints: string[] = [];
  for (let i = 19; i < candles.length; i++) {
    const slice = values.slice(i - 19, i + 1);
    const avg = slice.reduce((a, b) => a + b, 0) / slice.length;
    smaPoints.push(`${x(i).toFixed(1)},${y(avg).toFixed(1)}`);
  }

  const up = quote.changePct >= 0;
  const prevY = y(quote.prevClose);
  const gridLines = [0.15, 0.4, 0.65, 0.9];

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={`${quote.symbol} intraday chart`}>
        <defs>
          <linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={up ? '#34e5b0' : '#ff5d78'} stopOpacity="0.28" />
            <stop offset="100%" stopColor={up ? '#34e5b0' : '#ff5d78'} stopOpacity="0" />
          </linearGradient>
        </defs>

        {gridLines.map((g) => (
          <g key={g}>
            <line x1="0" x2={width} y1={padY + g * (height - padY * 2)} y2={padY + g * (height - padY * 2)} className="grid-line" />
            <text x={width - 6} y={padY + g * (height - padY * 2) - 5} className="axis-label" textAnchor="end">
              {money(max - g * span)}
            </text>
          </g>
        ))}

        <line x1="0" x2={width} y1={prevY} y2={prevY} className="prev-line" />
        <text x="6" y={prevY - 6} className="axis-label">
          prev close {money(quote.prevClose)}
        </text>

        <path d={area} fill="url(#chartFill)" />
        <path d={line} fill="none" stroke={up ? '#34e5b0' : '#ff5d78'} strokeWidth="2.1" strokeLinejoin="round" />

        {smaPoints.length > 1 && (
          <polyline
            points={smaPoints.join(' ')}
            fill="none"
            className="sma-line"
            stroke="#7ea2ff"
            strokeWidth="1.3"
            strokeDasharray="4 4"
          />
        )}

        <circle cx={x(candles.length - 1)} cy={y(values[values.length - 1])} r="4" className="last-dot" fill={up ? '#34e5b0' : '#ff5d78'} />

        {signal && (
          <g>
            <line x1="0" x2={width} y1={y(signal.stop)} y2={y(signal.stop)} className="level-line stop" />
            <text x="6" y={y(signal.stop) - 5} className="axis-label stop-text">
              stop {money(signal.stop)}
            </text>
            <line x1="0" x2={width} y1={y(signal.target)} y2={y(signal.target)} className="level-line target" />
            <text x="6" y={y(signal.target) - 5} className="axis-label target-text">
              target {money(signal.target)}
            </text>
          </g>
        )}
      </svg>
      <div className="chart-legend">
        <span className="legend-item">
          <i className="swatch price" /> price
        </span>
        <span className="legend-item">
          <i className="swatch sma" /> 20-period avg
        </span>
        {signal && (
          <>
            <span className="legend-item">
              <i className="swatch target" /> target
            </span>
            <span className="legend-item">
              <i className="swatch stop" /> stop
            </span>
          </>
        )}
      </div>
    </div>
  );
}
