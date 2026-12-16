// Estado de la carga del CSV de créditos: subida en curso, error y resumen de la última carga. El archivo elegido lo
// guarda el panel, porque también lo usa la vista previa; con vista previa la carga es "Aplicar" (spec-56 E1b-3) y
// manda las filas marcadas como "mismo cliente" (spec-60).
import { creditUploadErrorMessage, uploadCreditsCsv } from '../../lib/credit';
import { useApiRequest } from '../ui/useApiRequest';
import type { CreditUpload, CreditUploadSummary, UseCreditUploadInput } from '../../types/credit.types';

/** Carga del CSV con su estado; al terminar bien suelta el archivo y llama `onUploaded` (refresca la búsqueda). */
export function useCreditUpload(input: UseCreditUploadInput): CreditUpload {
  const { authToken, onUnauthorized, onUploaded, file, setFile, applying, confirmaciones } = input;
  const errorMessage = creditUploadErrorMessage({ applying });
  const request = useApiRequest<CreditUploadSummary>({ onUnauthorized, errorMessage });

  const upload = async () => {
    if (!file) return;
    const summary = await request.run({ request: () => uploadCreditsCsv({ file, authToken, confirmaciones }) });
    if (!summary) return;
    setFile(null);
    await onUploaded();
  };

  return { file, setFile, uploading: request.busy, applying, error: request.error, summary: request.data, upload };
}
