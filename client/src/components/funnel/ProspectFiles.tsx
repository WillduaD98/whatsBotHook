// Archivos de una solicitud: las 3 fotos del negocio y el comprobante de domicilio, pedidos con la sesión (§23). Los
// muestra la ficha del embudo (spec-31; desde spec-36 es el único lugar), con el estilo del embudo (Tailwind `tw:`).
import React from 'react';
import type { ProspectFileProps, ProspectFilesProps } from '../../types/prospect.types';
import { AuthedMedia } from '../AuthedMedia';

/** Una imagen en miniatura (se abre en otra pestaña) o, si es PDF, un enlace para abrirlo. */
const ProspectFile: React.FC<ProspectFileProps> = ({ file, label, authToken, onUnauthorized }) => (
  <AuthedMedia mediaUrl={file.mediaUrl} authToken={authToken} onUnauthorized={onUnauthorized}>
    {(url) =>
      file.kind === 'pdf' ? (
        <a href={url} target="_blank" rel="noreferrer" className="tw:text-sm tw:text-accent tw:underline">
          📄 {label} (PDF)
        </a>
      ) : (
        <a href={url} target="_blank" rel="noreferrer" title={label}>
          <img src={url} alt={label} className="tw:block tw:size-24 tw:cursor-pointer tw:rounded-lg tw:object-cover" />
        </a>
      )
    }
  </AuthedMedia>
);

/** Las fotos del negocio y el comprobante, uno junto a otro. */
export const ProspectFiles: React.FC<ProspectFilesProps> = ({ prospect, authToken, onUnauthorized }) => (
  <div className="tw:mt-2 tw:flex tw:flex-wrap tw:items-center tw:gap-2">
    {prospect.businessPhotos.map((file, index) => (
      <ProspectFile key={file.mediaUrl} file={file} label={`Foto ${index + 1}`} authToken={authToken} onUnauthorized={onUnauthorized} />
    ))}
    {prospect.addressProof && (
      <ProspectFile file={prospect.addressProof} label="Comprobante de domicilio" authToken={authToken} onUnauthorized={onUnauthorized} />
    )}
  </div>
);
