// Archivos de una solicitud: las 3 fotos del negocio y el comprobante de domicilio, pedidos con la sesión (§23).
import React from 'react';
import type { ProspectFileProps, ProspectFilesProps } from '../../types/prospect.types';
import { AuthedMedia } from '../AuthedMedia';

/** Miniatura de cada imagen (se abre en otra pestaña). */
const THUMBNAIL_STYLE: React.CSSProperties = { width: '96px', height: '96px', objectFit: 'cover', borderRadius: '6px', cursor: 'pointer' };

/** Una imagen en miniatura o, si es PDF, un enlace para abrirlo. */
const ProspectFile: React.FC<ProspectFileProps> = ({ file, label, authToken, onUnauthorized }) => (
  <AuthedMedia mediaUrl={file.mediaUrl} authToken={authToken} onUnauthorized={onUnauthorized}>
    {(url) =>
      file.kind === 'pdf' ? (
        <a href={url} target="_blank" rel="noreferrer">📄 {label} (PDF)</a>
      ) : (
        <img src={url} alt={label} title={label} style={THUMBNAIL_STYLE} onClick={() => window.open(url, '_blank')} />
      )
    }
  </AuthedMedia>
);

/** Las fotos del negocio y el comprobante, uno junto a otro. */
export const ProspectFiles: React.FC<ProspectFilesProps> = ({ prospect, authToken, onUnauthorized }) => (
  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center', marginTop: '8px' }}>
    {prospect.businessPhotos.map((file, index) => (
      <ProspectFile key={file.mediaUrl} file={file} label={`Foto ${index + 1}`} authToken={authToken} onUnauthorized={onUnauthorized} />
    ))}
    {prospect.addressProof && (
      <ProspectFile file={prospect.addressProof} label="Comprobante de domicilio" authToken={authToken} onUnauthorized={onUnauthorized} />
    )}
  </div>
);
