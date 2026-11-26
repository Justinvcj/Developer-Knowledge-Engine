import { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import type { RepoDetail, Item, Verdict } from '../types/data';
import { VERDICT_ORDER, VERDICT_LABELS, RELATION_LABELS } from '../types/data';
import { VerdictMark } from '../components/VerdictMark';
import { VerdictBar } from '../components/VerdictBar';
import { SkeletonRows } from '../components/Skeleton';
import { ErrorState, EmptyState } from '../components/ErrorState';
import { useData } from '../hooks/useData';
import { springs, scaleTap } from '../utils/motion';
import './RepoPage.css';

interface Props {
  owner: string;
  name: string;
  onNavigate: (path: string) => void;
  onSelectItem: (item: Item) => void;
}

const BASE = import.meta.env.BASE_URL;

type KindFilter = 'both' | 'claim' | 'fact';

export function RepoPage({ owner, name, onNavigate, onSelectItem }: Props) {
  const slug = `${owner}/${name}`;
  const fileSlug = `${owner}__${name}`;
  const raw = useData<RepoDetail | Item[]>(`${BASE}data/repo/${fileSlug}.json`);

  const data: RepoDetail | null = useMemo(() => {
    if (!raw.data) return null;
    if (Array.isArray(raw.data)) {
      const items = raw.data as Item[];
      return { slug, sha: items[0]?.sha ?? '', items };
    }
    return raw.data as RepoDetail;
  }, [raw.data, slug]);
  const loading = raw.loading;
  const error = raw.error;

  const [verdictFilter, setVerdictFilter] = useState<Set<Verdict>>(new Set());
  const [kindFilter, setKindFilter] = useState<KindFilter>('both');
  const reduced = useReducedMotion();

  const toggleVerdict = useCallback((v: Verdict) => {
    setVerdictFilter(prev => {
      const next = new Set(prev);
      if (next.has(v)) next.delete(v);
      else next.add(v);
      return next;
    });
  }, []);

  const filteredItems = useMemo(() => {
    if (!data?.items) return [];
    return data.items.filter(item => {
      if (verdictFilter.size > 0 && !verdictFilter.has(item.verdict)) return false;
      if (kindFilter === 'claim' && item.kind !== 'claim') return false;
      if (kindFilter === 'fact' && item.kind !== 'fact') return false;
      return true;
    });
  }, [data, verdictFilter, kindFilter]);

  const groupedItems = useMemo(() => {
    const groups: Record<Verdict, Item[]> = {
      contradicted: [], unsupported: [], undocumented: [], supported: [], unverifiable: [],
    };
    for (const item of filteredItems) {
      groups[item.verdict].push(item);
    }
    return groups;
  }, [filteredItems]);

  const verdictCounts = useMemo(() => {
    if (!data?.items) return { supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0, undocumented: 0 };
    const counts = { supported: 0, unsupported: 0, contradicted: 0, unverifiable: 0, undocumented: 0 };
    for (const item of data.items) {
      counts[item.verdict]++;
    }
    return counts;
  }, [data]);

  if (loading) return <div className="repo-page"><SkeletonRows count={8} /></div>;
  if (error) return <div className="repo-page"><ErrorState message={error} /></div>;
  if (!data) return <div className="repo-page"><EmptyState message="Repository not found." /></div>;

  return (
    <div className="repo-page">
      <div className="repo-header">
        <motion.button
          className="repo-back-btn icon-button"
          onClick={() => onNavigate('/')}
          aria-label="Back to home"
          {...scaleTap}
        >
          <ArrowLeft size={20} />
        </motion.button>
        <div className="repo-header-info">
          <h1 className="repo-title mono">{slug}</h1>
          <div className="repo-meta">
            <span className="mono" style={{ fontSize: 'var(--size-13)' }}>{data.sha.slice(0, 7)}</span>
          </div>
        </div>
      </div>

      <VerdictBar counts={verdictCounts} />

      <div className="repo-filters">
        <div className="repo-filter-chips">
          {VERDICT_ORDER.map(v => {
            const count = verdictCounts[v];
            if (count === 0) return null;
            const active = verdictFilter.has(v);
            return (
              <motion.button
                key={v}
                className={`filter-chip ${active ? 'filter-chip--active' : ''}`}
                onClick={() => toggleVerdict(v)}
                aria-pressed={active}
                {...scaleTap}
              >
                <VerdictMark verdict={v} size={10} />
                <span>{VERDICT_LABELS[v]}</span>
                <span className="tabular">{count}</span>
              </motion.button>
            );
          })}
        </div>
        <div className="repo-kind-toggle" role="radiogroup" aria-label="Filter by type">
          {(['both', 'claim', 'fact'] as KindFilter[]).map(k => (
            <motion.button
              key={k}
              className={`kind-toggle-btn ${kindFilter === k ? 'kind-toggle-btn--active' : ''}`}
              role="radio"
              aria-checked={kindFilter === k}
              onClick={() => setKindFilter(k)}
              {...scaleTap}
            >
              {k === 'both' ? 'Both' : k === 'claim' ? 'Claims' : 'Facts'}
            </motion.button>
          ))}
        </div>
      </div>

      <div className="drift-report" role="list">
        {VERDICT_ORDER.map(verdict => {
          const items = groupedItems[verdict];
          if (items.length === 0) return null;
          return (
            <div key={verdict} className="drift-group">
              <div className="drift-group-header">
                <VerdictMark verdict={verdict} size={10} />
                <span>{VERDICT_LABELS[verdict]}</span>
                <span className="drift-group-count tabular">{items.length}</span>
              </div>
              <AnimatePresence mode="popLayout">
                {items.map(item => (
                  <motion.button
                    key={item.id}
                    className="drift-row"
                    role="listitem"
                    layout={!reduced}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
                    onClick={() => onSelectItem(item)}
                    aria-label={`${item.object.name}: ${RELATION_LABELS[item.relation]}. ${item.kind}. ${VERDICT_LABELS[item.verdict]}.`}
                  >
                    <motion.span layoutId={`verdict-${item.id}`}>
                      <VerdictMark verdict={item.verdict} />
                    </motion.span>
                    <span className="drift-row-relation">{RELATION_LABELS[item.relation]}</span>
                    <motion.span className="drift-row-name" layoutId={`name-${item.id}`}>
                      {item.object.name}
                    </motion.span>
                    <span className="drift-row-excerpt">
                      {item.evidence?.quote
                        ? truncate(item.evidence.quote, 60)
                        : item.fact
                        ? truncate(item.fact.path, 40)
                        : ''}
                    </span>
                    <span className="drift-row-kind">{item.kind}</span>
                  </motion.button>
                ))}
              </AnimatePresence>
            </div>
          );
        })}

        {filteredItems.length === 0 && (
          <EmptyState message="No items match the current filters." />
        )}
      </div>
    </div>
  );
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}
