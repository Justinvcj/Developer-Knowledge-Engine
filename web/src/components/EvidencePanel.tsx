import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useMotionValue, useTransform, type PanInfo } from 'motion/react';
import type { Item } from '../types/data';
import { RELATION_LABELS } from '../types/data';
import { VerdictBadge } from './VerdictBadge';
import { QuoteReveal, QuoteNoEvidence } from './QuoteReveal';
import { buildGitHubUrl } from '../utils/security';
import { springs, fadeUp, fade } from '../utils/motion';
import { useReducedMotion } from '../hooks/useReducedMotion';
import './EvidencePanel.css';

/* ────────────────────────────────────────────────── */

interface Props {
  item: Item | null;
  onClose: () => void;
  layoutIdPrefix?: string;
}

/* Stagger helper: returns delay for the nth content section */
const sectionDelay = (index: number) => index * 0.03;

/* Hook: is narrow screen (bottom-sheet mode)? */
function useIsNarrow(): boolean {
  const [narrow, setNarrow] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 768 : false,
  );
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 768px)');
    const handler = (e: MediaQueryListEvent) => setNarrow(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);
  return narrow;
}

/* ────────────────────────────────────────────────── */

export function EvidencePanel({ item, onClose, layoutIdPrefix = 'ev' }: Props) {
  const reduced = useReducedMotion();
  const isNarrow = useIsNarrow();
  const panelRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const [settled, setSettled] = useState(false);

  /* ── Focus management ──────────────────────────── */

  // Store the element that opened the panel so we can return focus
  useEffect(() => {
    if (item) {
      triggerRef.current = document.activeElement as HTMLElement | null;
    }
  }, [item]);

  // Focus panel on open, return focus on close
  useEffect(() => {
    if (item && panelRef.current) {
      panelRef.current.focus();
    }
    if (!item && triggerRef.current) {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [item]);

  /* ── Keyboard: Esc to close, focus trap ────────── */

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
        return;
      }

      // Focus trap
      if (e.key === 'Tab' && panelRef.current) {
        const focusable = panelRef.current.querySelectorAll<HTMLElement>(
          'a[href], button, [tabindex]:not([tabindex="-1"])',
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    [onClose],
  );

  /* ── Bottom-sheet drag (narrow only) ───────────── */

  const dragY = useMotionValue(0);
  const sheetOpacity = useTransform(dragY, [0, 300], [1, 0.3]);

  const handleDragEnd = useCallback(
    (_: unknown, info: PanInfo) => {
      // Dismiss if dragged > 120px or velocity > 500
      if (info.offset.y > 120 || info.velocity.y > 500) {
        onClose();
      }
    },
    [onClose],
  );

  /* ── Animation variants ────────────────────────── */

  const panelVariants = reduced
    ? fade
    : isNarrow
      ? {
          initial: { y: '100%' },
          animate: { y: 0 },
          exit: { y: '100%' },
        }
      : {
          initial: { x: '100%' },
          animate: { x: 0 },
          exit: { x: '100%' },
        };

  const panelTransition = reduced
    ? { duration: 0.15 }
    : { type: 'spring' as const, ...springs.smooth };

  /* ── GitHub link building ──────────────────────── */

  const evidenceUrl =
    item?.evidence
      ? buildGitHubUrl(item.repo, item.sha, item.evidence.path, item.evidence.line)
      : null;

  const factUrl =
    item?.fact
      ? buildGitHubUrl(item.repo, item.sha, item.fact.path, item.fact.line)
      : null;

  /* ── Render ────────────────────────────────────── */

  return (
    <AnimatePresence>
      {item && (
        <>
          {/* Overlay */}
          <motion.div
            className="evidence-overlay"
            onClick={onClose}
            {...fade}
            transition={reduced ? { duration: 0.15 } : { duration: 0.2 }}
          />

          {/* Panel */}
          <motion.div
            ref={panelRef}
            className="evidence-panel"
            role="dialog"
            aria-label={`Evidence for ${item.object.name}`}
            aria-modal="true"
            tabIndex={-1}
            onKeyDown={handleKeyDown}
            variants={panelVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            transition={panelTransition}
            onAnimationComplete={() => setSettled(true)}
            /* Bottom-sheet drag on narrow */
            {...(isNarrow && !reduced
              ? {
                  drag: 'y' as const,
                  dragConstraints: { top: 0, bottom: 0 },
                  dragElastic: { top: 0.1, bottom: 0.6 },
                  onDragEnd: handleDragEnd,
                  style: { y: dragY, opacity: sheetOpacity },
                }
              : {})}
          >
            {/* Drag handle for bottom sheet */}
            <div className="evidence-panel__handle" aria-hidden="true" />

            <div className="evidence-panel__content">
              {/* ── Header ───────────────────────── */}
              <div className="evidence-panel__header">
                <div className="evidence-panel__header-left">
                  <motion.span
                    className="evidence-panel__tech-name"
                    layoutId={`${layoutIdPrefix}-name-${item.id}`}
                    transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.snappy }}
                  >
                    {item.object.name}
                  </motion.span>
                  <span className="evidence-panel__relation">
                    {RELATION_LABELS[item.relation]}
                  </span>
                </div>
                <button
                  className="evidence-panel__close"
                  onClick={onClose}
                  aria-label="Close evidence panel"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
                    <path
                      d="M4 4l8 8M12 4l-8 8"
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              </div>

              {/* ── Verdict ──────────────────────── */}
              <Section index={0} reduced={reduced}>
                <div className="evidence-panel__verdict">
                  <motion.div
                    layoutId={`${layoutIdPrefix}-verdict-${item.id}`}
                    transition={
                      reduced
                        ? { duration: 0.15 }
                        : { type: 'spring', ...springs.snappy }
                    }
                  >
                    <VerdictBadge verdict={item.verdict} large />
                  </motion.div>
                  <p className="evidence-panel__explanation">{item.explanation}</p>
                </div>
              </Section>

              <hr className="evidence-panel__divider" />

              {/* ── Quote / Evidence ──────────────── */}
              <Section index={1} reduced={reduced}>
                <div className="evidence-panel__section">
                  <span className="evidence-panel__section-label">Source Evidence</span>
                  {item.evidence ? (
                    <QuoteReveal evidence={item.evidence} triggerReveal={settled} />
                  ) : (
                    <QuoteNoEvidence />
                  )}
                </div>
              </Section>

              {/* ── Fact ─────────────────────────── */}
              {item.fact && (
                <Section index={2} reduced={reduced}>
                  <div className="evidence-panel__section">
                    <span className="evidence-panel__section-label">Manifest Fact</span>
                    <div className="evidence-panel__fact">
                      <span className="evidence-panel__fact-location">
                        {item.fact.path}:{item.fact.line}
                        {' · '}
                        {item.fact.sourceKind}
                        {' · '}
                        {item.fact.scope}
                      </span>
                      <pre className="evidence-panel__fact-raw">{item.fact.raw}</pre>
                    </div>
                  </div>
                </Section>
              )}

              <hr className="evidence-panel__divider" />

              {/* ── GitHub links ──────────────────── */}
              <Section index={3} reduced={reduced}>
                <div className="evidence-panel__section">
                  {evidenceUrl ? (
                    <a
                      className="evidence-panel__github-link"
                      href={evidenceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <GitHubIcon />
                      <span>View source on GitHub</span>
                    </a>
                  ) : item.evidence ? (
                    <span className="evidence-panel__github-text">
                      {item.evidence.path}:{item.evidence.line}
                    </span>
                  ) : null}

                  {factUrl && factUrl !== evidenceUrl ? (
                    <a
                      className="evidence-panel__github-link"
                      href={factUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <GitHubIcon />
                      <span>View manifest on GitHub</span>
                    </a>
                  ) : item.fact && !factUrl ? (
                    <span className="evidence-panel__github-text">
                      {item.fact.path}:{item.fact.line}
                    </span>
                  ) : null}
                </div>
              </Section>

              <hr className="evidence-panel__divider" />

              {/* ── Metadata / small print ────────── */}
              <Section index={4} reduced={reduced}>
                <div className="evidence-panel__meta">
                  {item.run && (
                    <>
                      <div className="evidence-panel__meta-row">
                        <span className="evidence-panel__meta-label">Model</span>
                        <span>{item.run.model}</span>
                      </div>
                      <div className="evidence-panel__meta-row">
                        <span className="evidence-panel__meta-label">Prompt</span>
                        <span>{item.run.promptVersion}</span>
                      </div>
                    </>
                  )}
                  <div className="evidence-panel__meta-row">
                    <span className="evidence-panel__meta-label">Rule</span>
                    <span>{item.ruleId}</span>
                  </div>
                </div>
              </Section>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/* ────────────────────────────────────────────────── */
/* Staggered section wrapper                          */
/* ────────────────────────────────────────────────── */

function Section({
  index,
  reduced,
  children,
}: {
  index: number;
  reduced: boolean;
  children: React.ReactNode;
}) {
  if (reduced) {
    return (
      <motion.div {...fade} transition={{ duration: 0.15 }}>
        {children}
      </motion.div>
    );
  }

  return (
    <motion.div
      {...fadeUp}
      transition={{
        type: 'spring',
        ...springs.smooth,
        delay: sectionDelay(index),
      }}
    >
      {children}
    </motion.div>
  );
}

/* ────────────────────────────────────────────────── */
/* Inline GitHub icon                                  */
/* ────────────────────────────────────────────────── */

function GitHubIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.42 7.42 0 014 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0016 8c0-4.42-3.58-8-8-8z"
      />
    </svg>
  );
}
