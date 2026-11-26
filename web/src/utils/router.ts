import { useState, useEffect, useCallback } from 'react';

export interface Route {
  page: 'home' | 'repo' | 'tech' | 'about';
  params: Record<string, string>;
}

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

function parsePath(pathname: string): Route {
  const path = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : pathname;
  const clean = path.replace(/^\/+|\/+$/g, '');
  const parts = clean.split('/');

  if (parts[0] === 'repo' && parts.length === 3) {
    return { page: 'repo', params: { owner: parts[1], name: parts[2] } };
  }
  if (parts[0] === 'tech' && parts.length === 2) {
    return { page: 'tech', params: { id: parts[1] } };
  }
  if (parts[0] === 'about') {
    return { page: 'about', params: {} };
  }
  return { page: 'home', params: {} };
}

export function useRouter() {
  const [route, setRoute] = useState<Route>(() => {
    const redirect = sessionStorage.getItem('spa-redirect');
    if (redirect) {
      sessionStorage.removeItem('spa-redirect');
      const resolved = `${BASE}/${redirect}`;
      window.history.replaceState(null, '', resolved);
      return parsePath(resolved);
    }
    return parsePath(window.location.pathname);
  });

  useEffect(() => {
    const onPop = () => setRoute(parsePath(window.location.pathname));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    const url = `${BASE}${to.startsWith('/') ? to : `/${to}`}`;
    window.history.pushState(null, '', url);
    setRoute(parsePath(url));
    window.scrollTo(0, 0);
  }, []);

  const goBack = useCallback(() => {
    window.history.back();
  }, []);

  return { route, navigate, goBack };
}

export function buildPath(page: string, ...segments: string[]): string {
  return `/${page}/${segments.join('/')}`;
}
