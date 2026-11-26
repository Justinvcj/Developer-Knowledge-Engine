import type { Verdict } from '../types/data';
import { VERDICT_LABELS } from '../types/data';
import './GraphLegend.css';

const VERDICT_ENTRIES: Verdict[] = [
  'supported',
  'unsupported',
  'contradicted',
  'unverifiable',
  'undocumented',
];

const VERDICT_COLORS: Record<Verdict, string> = {
  supported: 'var(--verdict-supported)',
  unsupported: 'var(--verdict-unsupported)',
  contradicted: 'var(--verdict-contradicted)',
  unverifiable: 'var(--verdict-unverifiable)',
  undocumented: 'var(--verdict-undocumented)',
};

function VerdictMarkIcon({ verdict, size = 10 }: { verdict: Verdict; size?: number }) {
  const color = VERDICT_COLORS[verdict];
  const r = size / 2;

  if (verdict === 'supported') {
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={r} cy={r} r={r - 1} fill={color} />
      </svg>
    );
  }
  if (verdict === 'unsupported') {
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={r} cy={r} r={r - 2} fill="none" stroke={color} strokeWidth={1.5} />
      </svg>
    );
  }
  if (verdict === 'contradicted') {
    const half = size / 2;
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <polygon
          points={`${half},1 ${size - 1},${half} ${half},${size - 1} 1,${half}`}
          fill={color}
        />
      </svg>
    );
  }
  if (verdict === 'unverifiable') {
    return (
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={r}
          cy={r}
          r={r - 2}
          fill="none"
          stroke={color}
          strokeWidth={1.5}
          strokeDasharray="2.5 1.5"
        />
      </svg>
    );
  }
  // undocumented
  const inset = 1.5;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <rect
        x={inset}
        y={inset}
        width={size - inset * 2}
        height={size - inset * 2}
        rx={1}
        fill={color}
      />
    </svg>
  );
}

export function GraphLegend() {
  return (
    <div className="graph-legend" role="group" aria-label="Graph legend">
      <div className="graph-legend__section">
        <span className="graph-legend__title">Lines</span>
        <div className="graph-legend__entries">
          <span className="graph-legend__entry">
            <svg
              className="graph-legend__line"
              width={24}
              height={4}
              viewBox="0 0 24 4"
              aria-hidden="true"
            >
              <line
                x1={0}
                y1={2}
                x2={24}
                y2={2}
                stroke="var(--color-text-secondary)"
                strokeWidth={1.5}
              />
            </svg>
            <span>Fact</span>
          </span>
          <span className="graph-legend__entry">
            <svg
              className="graph-legend__line"
              width={24}
              height={4}
              viewBox="0 0 24 4"
              aria-hidden="true"
            >
              <line
                x1={0}
                y1={2}
                x2={24}
                y2={2}
                stroke="var(--color-text-secondary)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
              />
            </svg>
            <span>Claim</span>
          </span>
        </div>
      </div>
      <div className="graph-legend__section">
        <span className="graph-legend__title">Verdicts</span>
        <div className="graph-legend__entries">
          {VERDICT_ENTRIES.map((v) => (
            <span key={v} className="graph-legend__entry">
              <span className="graph-legend__mark">
                <VerdictMarkIcon verdict={v} />
              </span>
              <span>{VERDICT_LABELS[v]}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
