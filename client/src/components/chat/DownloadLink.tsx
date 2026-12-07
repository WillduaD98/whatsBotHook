// Liga de descarga de una media del historial, con nombre de archivo sin datos del cliente (§18).
import React from 'react';
import { toDownloadFilename } from '../../lib/media';
import type { DownloadLinkProps } from '../../types/chat.types';

/** "Descargar …" en otra pestaña. */
export const DownloadLink: React.FC<DownloadLinkProps> = ({ url, mediaUrl, kind, date, caption, children }) => (
  <a
    href={url}
    download={toDownloadFilename({ mediaUrl, kind, date, ...(caption !== undefined ? { caption } : {}) })}
    target="_blank"
    rel="noreferrer"
    className="download-link"
  >
    {children}
  </a>
);
