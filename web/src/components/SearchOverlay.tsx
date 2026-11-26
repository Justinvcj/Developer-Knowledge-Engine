import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Search, X } from 'lucide-react';
import type { RepoEntry, Entity } from '../types/data';
import { springs, fade } from '../utils/motion';
import './SearchOverlay.css';

interface Props {
  repos: RepoEntry[];
  entities: Entity[];
  open: boolean;
  onClose: () => void;
  onNavigate: (path: string) => void;
}

interface SearchResult {
  type: 'repo' | 'tech';
  label: string;
  sublabel: string;
  path: string;
  id: string;
}

export function SearchOverlay({ repos, entities, open, onClose, onNavigate }: Props) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  const results = useMemo(() => {
    const q = query.toLowerCase().trim();
    if (!q) return [];

    const out: SearchResult[] = [];

    for (const repo of repos) {
      if (repo.slug.toLowerCase().includes(q)) {
        const [owner, name] = repo.slug.split('/');
        out.push({
          type: 'repo',
          label: repo.slug,
          sublabel: `${Object.values(repo.verdictCounts).reduce((a, b) => a + b, 0)} items`,
          path: `/repo/${owner}/${name}`,
          id: `repo-${repo.slug}`,
        });
      }
    }

    for (const ent of entities) {
      if (ent.name.toLowerCase().includes(q)) {
        out.push({
          type: 'tech',
          label: ent.name,
          sublabel: `${ent.type} · ${ent.factRepoCount} repos`,
          path: `/tech/${ent.id}`,
          id: `tech-${ent.id}`,
        });
      }
    }

    return out.slice(0, 20);
  }, [query, repos, entities]);

  const repoResults = results.filter(r => r.type === 'repo');
  const techResults = results.filter(r => r.type === 'tech');

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleSelect = useCallback((result: SearchResult) => {
    onClose();
    onNavigate(result.path);
  }, [onClose, onNavigate]);

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      onClose();
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(i => Math.min(i + 1, results.length - 1));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(i => Math.max(i - 1, 0));
    }
    if (e.key === 'Enter' && results[activeIndex]) {
      handleSelect(results[activeIndex]);
    }
  }, [results, activeIndex, handleSelect, onClose]);

  useEffect(() => {
    if (!listRef.current) return;
    const active = listRef.current.querySelector('[data-active="true"]');
    active?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="search-overlay"
          {...fade}
          transition={reduced ? { duration: 0.15 } : { duration: 0.2 }}
          onClick={onClose}
        >
          <motion.div
            className="search-dialog"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-haspopup="listbox"
            initial={{ opacity: 0, scale: 0.98, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.98, y: -8 }}
            transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
            onClick={e => e.stopPropagation()}
          >
            <div className="search-input-row">
              <Search size={18} className="search-input-icon" />
              <input
                ref={inputRef}
                className="search-input"
                type="text"
                placeholder="Search repositories and technologies"
                value={query}
                onChange={e => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                aria-label="Search repositories and technologies"
                aria-autocomplete="list"
                aria-controls="search-results"
                aria-activedescendant={results[activeIndex]?.id}
              />
              <button
                className="icon-button"
                onClick={onClose}
                aria-label="Close search"
                style={{ width: 36, height: 36 }}
              >
                <X size={18} />
              </button>
            </div>

            <div
              className="search-results"
              id="search-results"
              role="listbox"
              ref={listRef}
              aria-label="Search results"
            >
              {query && results.length === 0 && (
                <div className="search-empty">No results for this query. Try a repository or technology name.</div>
              )}

              {repoResults.length > 0 && (
                <div className="search-group">
                  <div className="search-group-label">Repositories</div>
                  {repoResults.map(r => {
                    const globalIdx = results.indexOf(r);
                    return (
                      <button
                        key={r.id}
                        id={r.id}
                        role="option"
                        className="search-result-row"
                        data-active={globalIdx === activeIndex}
                        aria-selected={globalIdx === activeIndex}
                        onClick={() => handleSelect(r)}
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                      >
                        <span className="search-result-label mono">{r.label}</span>
                        <span className="search-result-sublabel">{r.sublabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {techResults.length > 0 && (
                <div className="search-group">
                  <div className="search-group-label">Technologies</div>
                  {techResults.map(r => {
                    const globalIdx = results.indexOf(r);
                    return (
                      <button
                        key={r.id}
                        id={r.id}
                        role="option"
                        className="search-result-row"
                        data-active={globalIdx === activeIndex}
                        aria-selected={globalIdx === activeIndex}
                        onClick={() => handleSelect(r)}
                        onMouseEnter={() => setActiveIndex(globalIdx)}
                      >
                        <span className="search-result-label">{r.label}</span>
                        <span className="search-result-sublabel">{r.sublabel}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="search-footer" aria-live="polite">
              {query && <span>{results.length} result{results.length !== 1 ? 's' : ''}</span>}
              {!query && <span>Type to search</span>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
