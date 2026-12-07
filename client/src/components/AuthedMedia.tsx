// Media de clientes con sesión (spec-00-F1 T2): la media privada (`/uploads/<archivo>`) se pide a
// `/api/media/<archivo>` con el token y se muestra como `blob:` URL; la pública (marketing) sigue directa.
// El navegador no manda `Authorization` en un `<img src>`, por eso se hace fetch + blob.
import React, { useEffect, useRef, useState } from 'react';
import { apiFetch, buildApiUrl } from '../lib/api';
import { toPrivateMediaPath } from '../lib/media';
import type { AuthedBlobRequestInput, AuthedMediaProps, AuthedMediaState, AuthedMediaUrlInput } from '../types/media.types';

/**
 * Baja la media privada con token y la convierte en `blob:` URL; la revoca al desmontar o al cambiar.
 * Un 401 dispara `onUnauthorized` (vuelve al login) además de dejar el estado en error.
 */
function useAuthedBlobUrl(input: AuthedBlobRequestInput): AuthedMediaState {
  const { privatePath, authToken, onUnauthorized } = input;
  const [state, setState] = useState<AuthedMediaState>({ status: 'loading' });
  // Ref para no volver a pedir el archivo cada vez que el padre pasa un callback nuevo.
  const onUnauthorizedRef = useRef(onUnauthorized);
  onUnauthorizedRef.current = onUnauthorized;

  useEffect(() => {
    if (!privatePath) return undefined;
    if (!authToken) {
      setState({ status: 'error' });
      return undefined;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    setState({ status: 'loading' });

    apiFetch({ path: privatePath, token: authToken, headers: { Accept: '*/*' } })
      .then((res) => {
        if (res.status === 401 && !cancelled) onUnauthorizedRef.current();
        if (!res.ok) throw new Error(`media HTTP ${res.status}`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setState({ status: 'ready', url: objectUrl });
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' });
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [privatePath, authToken]);

  return state;
}

/**
 * URL lista para `src`/`href`/`window.open` de un `mediaUrl`: si es privada, `blob:` bajada con token
 * (con estados de carga/error); si es pública, la de `buildApiUrl` directo.
 */
function useAuthedMediaUrl(input: AuthedMediaUrlInput): AuthedMediaState {
  const { mediaUrl, authToken, onUnauthorized } = input;
  const privatePath = toPrivateMediaPath({ mediaUrl });
  const blobState = useAuthedBlobUrl({ privatePath, authToken, onUnauthorized });
  return privatePath ? blobState : { status: 'ready', url: buildApiUrl({ path: mediaUrl }) };
}

/** Pinta la media cuando su URL está lista; mientras, un aviso de carga, y si falla, un aviso de error (no imagen rota). */
export const AuthedMedia: React.FC<AuthedMediaProps> = ({ mediaUrl, authToken, onUnauthorized, children }) => {
  const media = useAuthedMediaUrl({ mediaUrl, authToken, onUnauthorized });
  if (media.status === 'loading') return <span className="stats-subtitle">Cargando archivo…</span>;
  if (media.status === 'error') return <span className="stats-subtitle">No se pudo cargar el archivo</span>;
  return <>{children(media.url)}</>;
};
