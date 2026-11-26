import { useState, useEffect, useRef } from 'react';
import type { Evidence } from '../types/data';
import { useReducedMotion } from '../hooks/useReducedMotion';
import './QuoteReveal.css';

interface Props {
  evidence: Evidence;
  /** Set to true once the panel has settled and the reveal should fire */
  triggerReveal?: boolean;
}

export function QuoteReveal({ evidence, triggerReveal = false }: Props) {
  const reduced = useReducedMotion();
  const [revealed, setRevealed] = useState(false);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (triggerReveal && !hasAnimated.current) {
      hasAnimated.current = true;
      setRevealed(true);
    }
  }, [triggerReveal]);

  // Reset animation state when evidence changes
  useEffect(() => {
    hasAnimated.current = false;
    setRevealed(false);
  }, [evidence.quote, evidence.path, evidence.line]);

  return (
    <div className="quote-reveal">
      <div className="quote-reveal__location">
        <svg
          className="quote-reveal__location-icon"
          width="14"
          height="14"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M2 2.5A1.5 1.5 0 013.5 1h3.379a1.5 1.5 0 011.06.44l5.122 5.12a1.5 1.5 0 010 2.122l-3.879 3.879a1.5 1.5 0 01-2.121 0L1.939 7.439A1.5 1.5 0 011.5 6.379V3.5A1.5 1.5 0 013 2h-.001z"
            stroke="currentColor"
            strokeWidth="1.2"
          />
          <circle cx="5.5" cy="4.5" r="1" fill="currentColor" />
        </svg>
        <span>{evidence.path}:{evidence.line}</span>
      </div>
      <pre className="quote-reveal__body">
        {evidence.before}
        <span className="quote-reveal__highlight">
          {revealed && (
            <span
              className={
                'quote-reveal__highlight-bg' +
                (!reduced ? ' quote-reveal__highlight-bg--animate' : '')
              }
            />
          )}
          {evidence.quote}
        </span>
        {evidence.after}
      </pre>
    </div>
  );
}

interface NoClaimProps {
  message?: string;
}

export function QuoteNoEvidence({ message }: NoClaimProps) {
  return (
    <div className="quote-reveal">
      <p className="quote-reveal__no-claim">
        {message || 'No documentation claim found for this dependency'}
      </p>
    </div>
  );
}
