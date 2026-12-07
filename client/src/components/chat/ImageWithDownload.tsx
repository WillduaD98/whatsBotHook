// Foto del historial (de un cliente o el header de una plantilla vieja): se abre en otra pestaña al tocarla y trae su
// liga de descarga.
import React from 'react';
import type { ImageWithDownloadProps } from '../../types/chat.types';
import { AuthedMedia } from '../AuthedMedia';
import { DownloadLink } from './DownloadLink';

/** La foto pedida con token y "Descargar 📥". */
export const ImageWithDownload: React.FC<ImageWithDownloadProps> = ({ mediaUrl, alt, date, authToken, onUnauthorized }) => (
  <AuthedMedia mediaUrl={mediaUrl} authToken={authToken} onUnauthorized={onUnauthorized}>
    {(url) => (
      <>
        <img src={url} alt={alt} style={{ maxWidth: '100%', borderRadius: '4px', cursor: 'pointer' }} onClick={() => window.open(url, '_blank')} />
        <div style={{ marginTop: '5px' }}>
          <DownloadLink url={url} mediaUrl={mediaUrl} kind="imagen" date={date}>Descargar 📥</DownloadLink>
        </div>
      </>
    )}
  </AuthedMedia>
);
