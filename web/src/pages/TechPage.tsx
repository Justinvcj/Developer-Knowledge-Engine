import { useState, useMemo } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft } from 'lucide-react';
import type { TechDetail, Item } from '../types/data';
import { VERDICT_ORDER, VERDICT_LABELS, RELATION_LABELS } from '../types/data';
import { VerdictMark } from '../components/VerdictMark';
import { VerdictBadge } from '../components/VerdictBadge';
import { SkeletonRows } from '../components/Skeleton';
import { ErrorState, EmptyState } from '../components/ErrorState';
import { useData } from '../hooks/useData';
import { scaleTap } from '../utils/motion';
import './TechPage.css';

interface Props {
  id: string;
  onNavigate: (path: string) => void;
  onSelectItem: (item: Item) => void;
}

const BASE = import.meta.env.BASE_URL;

type ViewMode = 'graph' | 'table';

export function TechPage({ id, onNavigate, onSelectItem }: Props) {
  const { data, loading, error } = useData<TechDetail>(`${BASE}data/tech/${id}.json`);
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [sortKey, setSortKey] = useState<'repo' | 'relation' | 'verdict' | 'kind'>('repo');
  const [sortAsc, setSortAsc] = useState(true);

  const sortedItems = useMemo(() => {
    if (!data) return [];
    const items = [...data.items];
    items.sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'repo') cmp = a.repo.localeCompare(b.repo);
      else if (sortKey === 'relation') cmp = a.relation.localeCompare(b.relation);
      else if (sortKey === 'verdict') cmp = VERDICT_ORDER.indexOf(a.verdict) - VERDICT_ORDER.indexOf(b.verdict);
      else if (sortKey === 'kind') cmp = a.kind.localeCompare(b.kind);
      return sortAsc ? cmp : -cmp;
    });
    return items;
  }, [data, sortKey, sortAsc]);

  const handleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortAsc(!sortAsc);
    else { setSortKey(key); setSortAsc(true); }
  };

  if (loading) return <div className="tech-page"><SkeletonRows count={8} /></div>;
  if (error) return <div className="tech-page"><ErrorState message={error} /></div>;
  if (!data) return <div className="tech-page"><EmptyState message="Technology not found." /></div>;

  const entity = data.entity;
  return (
    <div className="tech-page">
      <div className="tech-header">
        <motion.button
          className="icon-button"
          onClick={() => onNavigate('/')}
          aria-label="Back to home"
          {...scaleTap}
        >
          <ArrowLeft size={20} />
        </motion.button>
        <div className="tech-header-info">
          <h1 className="tech-title">{entity.name}</h1>
          <div className="tech-meta">
            <span className="tech-type">{entity.type}</span>
            <span className="tech-counts tabular">
              {entity.factRepoCount} repos (facts) · {entity.claimRepoCount} repos (claims)
            </span>
          </div>
        </div>
      </div>

      <div className="tech-view-toggle" role="radiogroup" aria-label="View mode">
        <motion.button
          className={`kind-toggle-btn ${viewMode === 'graph' ? 'kind-toggle-btn--active' : ''}`}
          role="radio"
          aria-checked={viewMode === 'graph'}
          onClick={() => setViewMode('graph')}
          {...scaleTap}
        >
          Graph
        </motion.button>
        <motion.button
          className={`kind-toggle-btn ${viewMode === 'table' ? 'kind-toggle-btn--active' : ''}`}
          role="radio"
          aria-checked={viewMode === 'table'}
          onClick={() => setViewMode('table')}
          {...scaleTap}
        >
          Table
        </motion.button>
      </div>

      {viewMode === 'graph' && (
        <div className="tech-graph-placeholder">
          <GraphView items={data.items} entity={entity} onSelectItem={onSelectItem} />
        </div>
      )}

      {viewMode === 'table' && (
        <div className="tech-table-container">
          <table className="tech-table" role="table">
            <thead>
              <tr>
                <th>
                  <button className="tech-table-sort" onClick={() => handleSort('verdict')}>
                    Verdict {sortKey === 'verdict' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th>
                  <button className="tech-table-sort" onClick={() => handleSort('repo')}>
                    Repository {sortKey === 'repo' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th>
                  <button className="tech-table-sort" onClick={() => handleSort('relation')}>
                    Relation {sortKey === 'relation' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th>
                  <button className="tech-table-sort" onClick={() => handleSort('kind')}>
                    Kind {sortKey === 'kind' ? (sortAsc ? '↑' : '↓') : ''}
                  </button>
                </th>
                <th>Detail</th>
              </tr>
            </thead>
            <tbody>
              {sortedItems.map(item => (
                <tr
                  key={item.id}
                  className="tech-table-row"
                  onClick={() => onSelectItem(item)}
                  tabIndex={0}
                  role="button"
                  onKeyDown={e => { if (e.key === 'Enter') onSelectItem(item); }}
                  aria-label={`${item.repo} ${RELATION_LABELS[item.relation]} ${entity.name}. ${item.kind}. ${VERDICT_LABELS[item.verdict]}.`}
                >
                  <td><VerdictBadge verdict={item.verdict} /></td>
                  <td className="mono">{item.repo}</td>
                  <td>{RELATION_LABELS[item.relation]}</td>
                  <td>{item.kind}</td>
                  <td className="tech-table-excerpt">
                    {item.evidence?.quote
                      ? truncate(item.evidence.quote, 50)
                      : item.fact?.path ?? ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function GraphView({ items, entity, onSelectItem }: { items: Item[], entity: { id: number, name: string, type: string }, onSelectItem: (item: Item) => void }) {
  // Lazy-load the graph component - for now render a simple SVG radial layout
  const nodes = useMemo(() => {
    const seen = new Map<string, { id: string, label: string, type: 'repo' | 'tech', items: Item[] }>();
    for (const item of items) {
      const key = item.repo;
      if (!seen.has(key)) {
        seen.set(key, { id: key, label: key, type: 'repo', items: [] });
      }
      seen.get(key)!.items.push(item);
    }
    return Array.from(seen.values()).slice(0, 40);
  }, [items]);

  const width = 700;
  const height = 500;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) * 0.35;

  return (
    <div className="graph-wrapper">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="graph-svg"
        role="img"
        aria-label={`Neighbourhood graph for ${entity.name} showing ${nodes.length} connected repositories`}
      >
        {nodes.map((node, i) => {
          const angle = (2 * Math.PI * i) / nodes.length - Math.PI / 2;
          const nx = cx + radius * Math.cos(angle);
          const ny = cy + radius * Math.sin(angle);
          const bestVerdict = node.items[0]?.verdict ?? 'unverifiable';
          const isDashed = node.items.some(it => it.kind === 'claim') && !node.items.some(it => it.kind === 'fact');

          return (
            <g key={node.id}>
              <line
                x1={cx} y1={cy} x2={nx} y2={ny}
                className="graph-edge"
                strokeDasharray={isDashed ? '6 4' : undefined}
              />
              <circle
                cx={(cx + nx) / 2}
                cy={(cy + ny) / 2}
                r={4}
                fill={`var(--verdict-${bestVerdict})`}
                className="graph-edge-mark"
              />
              <g
                className="graph-node"
                tabIndex={0}
                role="button"
                aria-label={`${node.label} ${node.items[0]?.relation ? RELATION_LABELS[node.items[0].relation] : ''} ${entity.name}. ${node.items.length} items.`}
                onClick={() => onSelectItem(node.items[0])}
                onKeyDown={e => { if (e.key === 'Enter') onSelectItem(node.items[0]); }}
              >
                <circle cx={nx} cy={ny} r={24} className="graph-node-bg" />
                <text
                  x={nx}
                  y={ny}
                  textAnchor="middle"
                  dominantBaseline="central"
                  className="graph-node-label"
                >
                  {truncateLabel(node.label, 12)}
                </text>
              </g>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={32} className="graph-center-bg" />
        <text
          x={cx} y={cy}
          textAnchor="middle"
          dominantBaseline="central"
          className="graph-center-label"
        >
          {truncateLabel(entity.name, 10)}
        </text>
      </svg>
      <div className="graph-legend-inline">
        <span className="graph-legend-item">
          <svg width="24" height="2"><line x1="0" y1="1" x2="24" y2="1" stroke="var(--color-text-secondary)" strokeWidth="2" /></svg>
          Fact
        </span>
        <span className="graph-legend-item">
          <svg width="24" height="2"><line x1="0" y1="1" x2="24" y2="1" stroke="var(--color-text-secondary)" strokeWidth="2" strokeDasharray="6 4" /></svg>
          Claim
        </span>
        {VERDICT_ORDER.map(v => (
          <span key={v} className="graph-legend-item">
            <VerdictMark verdict={v} size={10} />
            {VERDICT_LABELS[v]}
          </span>
        ))}
      </div>
    </div>
  );
}

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}

function truncateLabel(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}
