// Estado de la vista previa del CSV con el formato nuevo (spec-56): revisa el archivo elegido sin guardar nada. El
// archivo se queda en el navegador; al elegir otro, la vista previa anterior se borra para no mostrarla de otro archivo.
// También guarda las casillas de "mismo cliente" (spec-60): empiezan sin marcar y se limpian al cambiar de archivo o
// al volver a revisar; de ellas sale el campo `confirmaciones` que manda "Aplicar".
import { useEffect, useState } from 'react';
import { CREDIT_PREVIEW_ERROR_MESSAGE, previewCreditsCsv } from '../../lib/credit';
import { confirmationsFieldOf, toggledRows } from '../../lib/sameClientConfirmation';
import { useApiRequest } from '../ui/useApiRequest';
import type { ClientNumberPreview, CreditPreview, SameClientRowInput, UseCreditPreviewInput } from '../../types/credit.types';

/** Ninguna fila marcada. */
const NO_ROWS: ReadonlySet<number> = new Set();

/** Vista previa del archivo elegido, con su estado y sus casillas. */
export function useCreditPreview(input: UseCreditPreviewInput): CreditPreview {
  const { authToken, onUnauthorized, file } = input;
  const request = useApiRequest<ClientNumberPreview>({ onUnauthorized, errorMessage: CREDIT_PREVIEW_ERROR_MESSAGE });
  const { reset } = request;
  const [selectedRows, setSelectedRows] = useState<ReadonlySet<number>>(NO_ROWS);

  useEffect(() => {
    reset();
    setSelectedRows(NO_ROWS);
  }, [file, reset]);

  const runPreview = async () => {
    if (!file) return;
    setSelectedRows(NO_ROWS);
    await request.run({ request: () => previewCreditsCsv({ file, authToken }) });
  };

  const toggleRow = ({ fila }: SameClientRowInput) => setSelectedRows((selected) => toggledRows({ selected, fila }));
  const candidates = request.data?.filasPorConfirmar;
  const confirmaciones = candidates ? confirmationsFieldOf({ candidates, selected: selectedRows }) : null;

  return {
    previewing: request.busy,
    error: request.error,
    preview: request.data,
    runPreview,
    selection: { selectedRows, toggleRow },
    confirmaciones
  };
}
