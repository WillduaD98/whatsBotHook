// Estado de la vista previa del CSV con el formato nuevo (spec-56): revisa el archivo elegido sin guardar nada. El
// archivo se queda en el navegador; al elegir otro, la vista previa anterior se borra para no mostrarla de otro archivo.
import { useEffect } from 'react';
import { CREDIT_PREVIEW_ERROR_MESSAGE, previewCreditsCsv } from '../../lib/credit';
import { useApiRequest } from '../ui/useApiRequest';
import type { ClientNumberPreview, CreditPreview, UseCreditPreviewInput } from '../../types/credit.types';

/** Vista previa del archivo elegido, con su estado. */
export function useCreditPreview(input: UseCreditPreviewInput): CreditPreview {
  const { authToken, onUnauthorized, file } = input;
  const request = useApiRequest<ClientNumberPreview>({ onUnauthorized, errorMessage: CREDIT_PREVIEW_ERROR_MESSAGE });
  const { reset } = request;

  useEffect(() => reset(), [file, reset]);

  const runPreview = async () => {
    if (file) await request.run({ request: () => previewCreditsCsv({ file, authToken }) });
  };

  return { previewing: request.busy, error: request.error, preview: request.data, runPreview };
}
