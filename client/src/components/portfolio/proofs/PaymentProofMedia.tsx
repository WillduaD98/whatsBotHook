// Archivo de un comprobante (pedido con sesión, ruta privada): miniatura de la imagen que se abre en otra pestaña, o
// un enlace para descargarlo si es PDF u otro archivo.
import React from 'react';
import { toDownloadFilename } from '../../../lib/media';
import type { PaymentProofMediaProps } from '../../../types/paymentProof.types';
import { AuthedMedia } from '../../AuthedMedia';

/** La miniatura (imagen) o el enlace "Ver comprobante" (otro archivo). */
export const PaymentProofMedia: React.FC<PaymentProofMediaProps> = ({ proof, authToken, onUnauthorized }) => (
  <AuthedMedia mediaUrl={proof.mediaUrl} authToken={authToken} onUnauthorized={onUnauthorized}>
    {(url) =>
      (proof.mimeType ?? '').startsWith('image/') ? (
        <a href={url} target="_blank" rel="noreferrer" className="tw:shrink-0">
          <img src={url} alt="Comprobante" className="tw:h-16 tw:w-16 tw:rounded-lg tw:object-cover" />
        </a>
      ) : (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          download={toDownloadFilename({ mediaUrl: proof.mediaUrl, kind: 'comprobante', date: proof.createdAt })}
          className="tw:shrink-0 tw:text-sm tw:text-accent"
        >
          Ver comprobante
        </a>
      )
    }
  </AuthedMedia>
);
