// Estado de la carga del CSV de créditos: archivo elegido, subida en curso, error y resumen de la última carga.
import { useState } from 'react';
import { CREDIT_UPLOAD_ERROR_MESSAGE, uploadCreditsCsv } from '../../lib/credit';
import type { CreditUpload, CreditUploadSummary, UseCreditUploadInput } from '../../types/credit.types';

/** Carga del CSV con su estado; al terminar bien llama `onUploaded` (refresca la búsqueda). */
export function useCreditUpload(input: UseCreditUploadInput): CreditUpload {
  const { authToken, onUnauthorized, onUploaded } = input;
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<CreditUploadSummary | null>(null);

  const upload = async () => {
    if (uploading || !file) return;

    setUploading(true);
    setError(null);
    try {
      const outcome = await uploadCreditsCsv({ file, authToken });
      if (outcome.status === 'unauthorized') {
        onUnauthorized();
        return;
      }
      setSummary(outcome.data);
      setFile(null);
      await onUploaded();
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : CREDIT_UPLOAD_ERROR_MESSAGE);
    } finally {
      setUploading(false);
    }
  };

  return { file, setFile, uploading, error, summary, upload };
}
