import { motion, useReducedMotion } from 'motion/react';
import type { VerdictCounts, Verdict } from '../types/data';
import { VERDICT_ORDER, VERDICT_LABELS } from '../types/data';
import { springs } from '../utils/motion';
import { VerdictMark } from './VerdictMark';
import './VerdictBar.css';

interface Props {
  counts: VerdictCounts;
}

const COLORS: Record<Verdict, string> = {
  supported: 'var(--verdict-supported)',
  unsupported: 'var(--verdict-unsupported)',
  contradicted: 'var(--verdict-contradicted)',
  unverifiable: 'var(--verdict-unverifiable)',
  undocumented: 'var(--verdict-undocumented)',
};

export function VerdictBar({ counts }: Props) {
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  const reduced = useReducedMotion();

  if (total === 0) return null;

  return (
    <div className="verdict-bar-container">
      <div className="verdict-bar" role="img" aria-label={`Verdict summary: ${VERDICT_ORDER.map(v => `${counts[v]} ${v}`).join(', ')}`}>
        {VERDICT_ORDER.map(verdict => {
          const count = counts[verdict];
          if (count === 0) return null;
          const pct = (count / total) * 100;
          return (
            <motion.div
              key={verdict}
              className="verdict-bar-segment"
              style={{ backgroundColor: COLORS[verdict] }}
              initial={{ width: 0 }}
              animate={{ width: `${pct}%` }}
              transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
              title={`${VERDICT_LABELS[verdict]}: ${count}`}
            >
              {pct > 8 && <span className="verdict-bar-label tabular">{count}</span>}
            </motion.div>
          );
        })}
      </div>
      <div className="verdict-bar-legend">
        {VERDICT_ORDER.map(verdict => {
          const count = counts[verdict];
          if (count === 0) return null;
          return (
            <span key={verdict} className="verdict-bar-legend-item">
              <VerdictMark verdict={verdict} size={10} />
              <span className="tabular">{count}</span>
              <span className="verdict-bar-legend-label">{VERDICT_LABELS[verdict]}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
