import { useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Search, Moon, Sun, Info } from 'lucide-react';
import { useRouter } from './utils/router';
import { useTheme } from './hooks/useTheme';
import { useData } from './hooks/useData';
import { springs, scaleTap } from './utils/motion';
import type { RepoEntry, Entity, Item } from './types/data';
import { HomePage } from './pages/HomePage';
import { RepoPage } from './pages/RepoPage';
import { TechPage } from './pages/TechPage';
import { AboutPage } from './pages/AboutPage';
import { SearchOverlay } from './components/SearchOverlay';
import { EvidencePanel } from './components/EvidencePanel';

const BASE = import.meta.env.BASE_URL;

export function App() {
  const { route, navigate } = useRouter();
  const { theme, toggle: toggleTheme } = useTheme();
  const reduced = useReducedMotion();

  const repos = useData<RepoEntry[]>(`${BASE}data/repos.json`);
  const entities = useData<Entity[]>(`${BASE}data/entities.json`);

  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === 'Escape' && searchOpen) {
        setSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [searchOpen]);

  const handleNavigate = useCallback((path: string) => {
    setSelectedItem(null);
    navigate(path);
  }, [navigate]);

  const handleSelectItem = useCallback((item: Item) => {
    setSelectedItem(item);
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedItem(null);
  }, []);

  return (
    <div className="app-layout">
      <header className="app-header">
        <a
          className="app-header-title"
          href="#"
          onClick={e => { e.preventDefault(); handleNavigate('/'); }}
        >
          DKE
        </a>
        <div className="app-header-actions">
          <motion.button
            className="search-trigger"
            onClick={() => setSearchOpen(true)}
            aria-label="Open search"
            {...scaleTap}
          >
            <Search size={16} />
            <span>Search</span>
            <kbd className="search-trigger-kbd">
              {navigator.platform.includes('Mac') ? '⌘K' : 'Ctrl+K'}
            </kbd>
          </motion.button>
          <motion.button
            className="icon-button"
            onClick={() => handleNavigate('/about')}
            aria-label="About"
            {...scaleTap}
          >
            <Info size={18} />
          </motion.button>
          <motion.button
            className="icon-button"
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            {...scaleTap}
          >
            {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
          </motion.button>
        </div>
      </header>

      <main className="app-main">
        <AnimatePresence mode="wait">
          {route.page === 'home' && (
            <motion.div
              key="home"
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: -20 }}
              transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
            >
              <HomePage onNavigate={handleNavigate} onOpenSearch={() => setSearchOpen(true)} />
            </motion.div>
          )}
          {route.page === 'repo' && (
            <motion.div
              key={`repo-${route.params.owner}-${route.params.name}`}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
              transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
            >
              <RepoPage
                owner={route.params.owner}
                name={route.params.name}
                onNavigate={handleNavigate}
                onSelectItem={handleSelectItem}
              />
            </motion.div>
          )}
          {route.page === 'tech' && (
            <motion.div
              key={`tech-${route.params.id}`}
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
              transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
            >
              <TechPage
                id={route.params.id}
                onNavigate={handleNavigate}
                onSelectItem={handleSelectItem}
              />
            </motion.div>
          )}
          {route.page === 'about' && (
            <motion.div
              key="about"
              initial={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={reduced ? { opacity: 0 } : { opacity: 0, x: 20 }}
              transition={reduced ? { duration: 0.15 } : { type: 'spring', ...springs.smooth }}
            >
              <AboutPage onNavigate={handleNavigate} />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <SearchOverlay
        repos={repos.data ?? []}
        entities={entities.data ?? []}
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onNavigate={handleNavigate}
      />

      <EvidencePanel
        item={selectedItem}
        onClose={handleClosePanel}
      />
    </div>
  );
}
