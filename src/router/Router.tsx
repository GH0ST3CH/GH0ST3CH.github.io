import React, { createContext, useContext, useEffect, useState } from 'react';

export type RoutePath = '/' | '/flasher' | '/repair' | '/privacy' | '/terms';

interface RouterContextValue {
  path: RoutePath;
  navigate: (to: RoutePath) => void;
}

const VALID_ROUTES = new Set<RoutePath>([
  '/',
  '/flasher',
  '/repair',
  '/privacy',
  '/terms',
]);

function normalizePath(rawPath: string): RoutePath {
  const cleaned = rawPath.replace(/\/+$/, '') || '/';
  if (VALID_ROUTES.has(cleaned as RoutePath)) {
    return cleaned as RoutePath;
  }
  return '/';
}

function getInitialPath(): RoutePath {
  const params = new URLSearchParams(window.location.search);
  const redirected = params.get('p');
  if (redirected) {
    const target = normalizePath(redirected.split('?')[0]);
    window.history.replaceState(null, '', target);
    return target;
  }
  return normalizePath(window.location.pathname);
}

const RouterContext = createContext<RouterContextValue>({
  path: '/',
  navigate: () => {},
});

export const RouterProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [path, setPath] = useState<RoutePath>(getInitialPath);

  useEffect(() => {
    const onPopState = () => {
      setPath(normalizePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (to: RoutePath) => {
    const target = normalizePath(to);
    if (target !== path) {
      window.history.pushState(null, '', target);
      setPath(target);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <RouterContext.Provider value={{ path, navigate }}>
      {children}
    </RouterContext.Provider>
  );
};

export function useRouter(): RouterContextValue {
  return useContext(RouterContext);
}
