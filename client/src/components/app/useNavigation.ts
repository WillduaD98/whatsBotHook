// Ruta actual del panel con el historial del navegador (spec-06 E3): `navigate` agrega una entrada al historial y
// los botones atrás/adelante del navegador actualizan la ruta. Mismo comportamiento que tenía App.
import { useCallback, useEffect, useState } from 'react';
import type { PanelPath } from '../../types/api.types';
import type { Navigation } from '../../types/routes.types';

/** Ruta actual (`/` si no hay) y cómo ir a otra; ir a la misma ruta no hace nada. */
export function useNavigation(): Navigation {
  const [path, setPath] = useState(() => window.location.pathname || '/');

  useEffect(() => {
    const onPopState = () => setPath(window.location.pathname || '/');
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((nextPath: PanelPath) => {
    const target = nextPath.startsWith('/') ? nextPath : `/${nextPath}`;
    if (window.location.pathname === target) return;
    window.history.pushState({}, '', target);
    setPath(target);
  }, []);

  return { path, navigate };
}
