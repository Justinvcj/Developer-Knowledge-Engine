import type { Verdict } from '../types/data';

interface Props {
  verdict: Verdict;
  size?: number;
}

const COLORS: Record<Verdict, string> = {
  supported: 'var(--verdict-supported)',
  unsupported: 'var(--verdict-unsupported)',
  contradicted: 'var(--verdict-contradicted)',
  unverifiable: 'var(--verdict-unverifiable)',
  undocumented: 'var(--verdict-undocumented)',
};

export function VerdictMark({ verdict, size = 12 }: Props) {
  const color = COLORS[verdict];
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
        <circle cx={r} cy={r} r={r - 2} fill="none" stroke={color} strokeWidth={2} />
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
          strokeWidth={2}
          strokeDasharray="3 2"
        />
      </svg>
    );
  }

  // undocumented
  const inset = 2;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      <rect x={inset} y={inset} width={size - inset * 2} height={size - inset * 2} rx={1} fill={color} />
    </svg>
  );
}
