// Imagen del encabezado de la plantilla prox_credito_gancho: la vigente (se pide al abrir) y la subida de una nueva.
import { useCallback, useEffect, useState } from 'react';
import { fetchGanchoImagen, uploadGanchoImagen } from '../../lib/pilotoPanel';
import type { ApiAccessInput } from '../../types/api.types';
import type { GanchoImagenState } from '../../types/piloto.types';

/** Mensaje si falla sin texto del servidor. */
const LOAD_ERROR = 'Error al cargar la imagen del gancho';
const UPLOAD_ERROR = 'Error al subir la imagen';

/**
 * Pide la imagen al abrir la pantalla y sube la elegida (al subir, la elegida se limpia). Errores: el mensaje del
 * servidor o el de respaldo; 401 → `onUnauthorized`.
 */
export function useGanchoImagen(input: ApiAccessInput): GanchoImagenState {
  const { authToken, onUnauthorized } = input;
  const [url, setUrl] = useState<string | null>(null);
  const [file, setFileState] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const outcome = await fetchGanchoImagen({ authToken });
      if (outcome.status === 'unauthorized') return onUnauthorized();
      setUrl(outcome.data.url);
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || LOAD_ERROR);
    }
  }, [authToken, onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const upload = async () => {
    if (uploading || !file) return;
    setUploading(true);
    setError(null);
    try {
      const outcome = await uploadGanchoImagen({ authToken, imagen: file });
      if (outcome.status === 'unauthorized') return onUnauthorized();
      setUrl(outcome.data.url);
      setFileState(null);
    } catch (e: unknown) {
      setError((e instanceof Error && e.message) || UPLOAD_ERROR);
    } finally {
      setUploading(false);
    }
  };

  return { url, file, setFile: (chosen) => setFileState(chosen?.imagen ?? null), uploading, error, upload };
}
