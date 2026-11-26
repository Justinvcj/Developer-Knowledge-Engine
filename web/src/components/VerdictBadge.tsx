import type { Verdict } from '../types/data';
import { VERDICT_LABELS } from '../types/data';
import { VerdictMark } from './VerdictMark';
import './VerdictBadge.css';

interface Props {
  verdict: Verdict;
  large?: boolean;
}

export function VerdictBadge({ verdict, large }: Props) {
  return (
    <span className={`verdict-badge ${large ? 'verdict-badge--large' : ''}`} data-verdict={verdict}>
      <VerdictMark verdict={verdict} size={large ? 16 : 12} />
      <span>{VERDICT_LABELS[verdict]}</span>
    </span>
  );
}
