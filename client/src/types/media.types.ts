// Types de la media de clientes en el panel (spec-00-F1 T2): estado de una media pedida con token
// y props del componente <AuthedMedia>.
import type { ReactNode } from 'react';

/** Estado de una media que se pide con token: cargando, lista con su URL (blob: o pública) o con error. */
export type AuthedMediaState =
  | { status: 'loading' }
  | { status: 'ready'; url: string }
  | { status: 'error' };

/** Qué es la media privada que se descarga; da el prefijo genérico del nombre (sin PII, §18). */
export type MediaDownloadKind = 'imagen' | 'documento' | 'comprobante';

/**
 * Datos para armar el nombre de descarga. `date` es la fecha del mensaje/comprobante (ISO) si existe;
 * `caption` solo aplica a documentos (se conserva como nombre).
 */
export type MediaDownloadInput = {
  mediaUrl: string;
  kind: MediaDownloadKind;
  date?: string;
  caption?: string;
};

/**
 * Props de `<AuthedMedia>`. `children` recibe la URL ya lista para `src`/`href`/`window.open`;
 * `onUnauthorized` es el mismo callback del resto del panel (vuelve al login si el token ya no sirve).
 */
export type AuthedMediaProps = {
  mediaUrl: string;
  authToken: string;
  onUnauthorized: () => void;
  children: (url: string) => ReactNode;
};
