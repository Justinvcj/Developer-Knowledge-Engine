import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Search } from 'lucide-react';
import type { Summary, RepoEntry, Entity } from '../types/data';
import { VERDICT_ORDER, VERDICT_LABELS } from '../types/data';
import { VerdictMark } from '../components/VerdictMark';
import { Skeleton } from '../components/Skeleton';
import { ErrorState } from '../components/ErrorState';
import { useData } from '../hooks/useData';
import { scaleTap } from '../utils/motion';
import './HomePage.css';

interface Props {
  onNavigate: (path: string) => void;
  onOpenSearch: () => void;
}

const BASE = import.meta.env.BASE_URL;

export function HomePage({ onNavigate, onOpenSearch }: Props) {
  const summary = useData<Summary>(`${BASE}data/summary.json`);
  const repos = useData<RepoEntry[]>(`${BASE}data/repos.json`);
  const entities = useData<Entity[]>(`${BASE}data/entities.json`);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSearchFocus = () => {
    onOpenSearch();
  };

  const exampleRepos = repos.data?.slice(0, 4) ?? [];
  const exampleEntities = entities.data?.slice(0, 4) ?? [];

  return (
    <div className="home-page">
      <div className="home-hero">
        <h1 className="home-title">Developer Knowledge Engine</h1>
        <p className="home-subtitle">
          Verify what repositories claim against what their code actually shows.
        </p>

        <motion.button
          className="home-search-field"
          onClick={handleSearchFocus}
          {...scaleTap}
          aria-label="Open search"
        >
          <Search size={20} className="home-search-icon" />
          <span className="home-search-placeholder">Search repositories and technologies</span>
          <kbd className="home-search-kbd">
            {navigator.platform.includes('Mac') ? '⌘' : 'Ctrl'}K
          </kbd>
        </motion.button>
      </div>

      {summary.loading && (
        <div className="home-stats">
          <Skeleton width="100%" height="48px" />
        </div>
      )}

      {summary.error && <ErrorState message={summary.error} />}

      {summary.data && (
        <div className="home-stats">
          <div className="home-stat">
            <span className="home-stat-number tabular">{summary.data.repoCount}</span>
            <span className="home-stat-label">repositories</span>
          </div>
          <div className="home-stat">
            <span className="home-stat-number tabular">{summary.data.claimCount}</span>
            <span className="home-stat-label">claims</span>
          </div>
          <div className="home-stat">
            <span className="home-stat-number tabular">{summary.data.factCount}</span>
            <span className="home-stat-label">facts</span>
          </div>
          <div className="home-stat-verdicts">
            {VERDICT_ORDER.map(v => (
              <span key={v} className="home-stat-verdict">
                <VerdictMark verdict={v} size={10} />
                <span className="tabular">{summary.data!.verdictCounts[v]}</span>
                <span className="home-stat-verdict-label">{VERDICT_LABELS[v]}</span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="home-examples">
        {exampleRepos.length > 0 && (
          <div className="home-example-section">
            <h2 className="home-section-heading">Repositories</h2>
            <div className="home-example-list">
              {exampleRepos.map(repo => {
                const [owner, name] = repo.slug.split('/');
                const total = Object.values(repo.verdictCounts).reduce((a, b) => a + b, 0);
                return (
                  <motion.button
                    key={repo.slug}
                    className="home-example-row"
                    onClick={() => onNavigate(`/repo/${owner}/${name}`)}
                    {...scaleTap}
                  >
                    <span className="home-example-name mono">{repo.slug}</span>
                    <span className="home-example-meta tabular">{total} items</span>
                  </motion.button>
                );
              })}
            </div>
          </div>
        )}

        {exampleEntities.length > 0 && (
          <div className="home-example-section">
            <h2 className="home-section-heading">Technologies</h2>
            <div className="home-example-list">
              {exampleEntities.map(ent => (
                <motion.button
                  key={ent.id}
                  className="home-example-row"
                  onClick={() => onNavigate(`/tech/${ent.id}`)}
                  {...scaleTap}
                >
                  <span className="home-example-name">{ent.name}</span>
                  <span className="home-example-meta">{ent.type} · {ent.factRepoCount} repos</span>
                </motion.button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
