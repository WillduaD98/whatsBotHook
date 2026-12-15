// Types del catálogo de créditos en el panel: lo que responde el servidor al listar y al cargar el CSV, y las props
// de las piezas del panel de créditos. Solo types (§25); lo común a los paneles vive en types/api.types.ts.
import type { Dispatch, SetStateAction } from 'react';
import type { z } from 'zod';
import type {
  clientNumberPreviewSchema,
  creditDtoSchema,
  creditListSchema,
  creditLoadSummarySchema,
  creditUploadSummarySchema
} from '../schemas/credit.schema';
import type { AdminPanelProps, ApiAccessInput } from './api.types';

/** Un NumeroCredito tal como lo escribe el operador o lo manda el servidor (mismo concepto que `CreditNumber` del servidor). */
export type CreditNumber = string;

/** Crédito tal como lo manda `GET /api/credits`: los campos de la tabla más su `id`. */
export type CreditDto = z.output<typeof creditDtoSchema>;

/** Respuesta de `GET /api/credits`: una página de créditos y el total de coincidencias. */
export type CreditListDto = z.output<typeof creditListSchema>;

/** Resumen de una carga (catálogo o piloto): cuántas filas llegaron, se crearon, se actualizaron y se omitieron. */
export type CreditLoadSummary = z.output<typeof creditLoadSummarySchema>;

/**
 * Respuesta de `POST /api/credits/upload`: el resumen del catálogo (con cuántos créditos conservaron su pago porque el
 * CSV traía la fecha de uno ya cubierto, spec-41) más el de las columnas del piloto.
 */
export type CreditUploadSummary = z.output<typeof creditUploadSummarySchema>;

/** Entrada del aviso de pagos conservados: el resumen de la carga. */
export type CreditUploadSummaryInput = {
  summary: CreditUploadSummary;
};

/** Entrada de la búsqueda del panel: el número de crédito escrito (vacío = los últimos cargados). */
export type CreditSearchInput = {
  numeroCredito: string;
};

/** Entrada de `fetchCreditList`: la búsqueda y el token de la sesión. */
export type CreditListRequestInput = CreditSearchInput & Pick<AdminPanelProps, 'authToken'>;

/** Entrada de `uploadCreditsCsv`: el archivo elegido y el token de la sesión. */
export type CreditUploadRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  file: File;
};

/** Estado y acciones de la búsqueda de créditos que comparten el panel y su tabla. */
export type CreditSearch = {
  query: string;
  setQuery: (query: string) => void;
  loading: boolean;
  error: string | null;
  results: CreditDto[];
  total: number;
  runSearch: (input: CreditSearchInput) => Promise<void>;
};

/** Estado y acciones de la carga del CSV. */
export type CreditUpload = CreditFileState & {
  uploading: boolean;
  /** Hay vista previa del archivo elegido: el botón dice "Aplicar" (spec-56 E1b-3). */
  applying: boolean;
  error: string | null;
  summary: CreditUploadSummary | null;
  upload: () => Promise<void>;
};

/** El archivo elegido y cómo cambiarlo; lo comparten la carga y la vista previa (spec-56 E1b-3). */
export type CreditFileState = {
  file: File | null;
  setFile: Dispatch<SetStateAction<File | null>>;
};

/** Si la carga es "Aplicar" (hay vista previa del archivo elegido) o "Subir" (spec-56 E1b-3). */
export type CreditUploadModeInput = {
  applying: boolean;
};

/** Entrada del texto del botón de carga: si es "Aplicar" o "Subir" y si está en curso. */
export type CreditUploadButtonInput = CreditUploadModeInput & {
  uploading: boolean;
};

/**
 * Entrada de `useCreditUpload`: la sesión, el archivo elegido, si hay vista previa de él y qué hacer al terminar una
 * carga (refrescar la búsqueda).
 */
export type UseCreditUploadInput = ApiAccessInput &
  CreditFileState &
  CreditUploadModeInput & {
    onUploaded: () => Promise<void>;
  };

/** Resumen de una carga con el formato nuevo ("Aplicado", spec-56 E1b-3): el de siempre con cuántos cambiaron de número. */
export type AppliedCreditSummary = CreditUploadSummary & {
  migrados: number;
};

/** Props del resumen "Aplicado". */
export type AppliedCreditSummaryViewProps = {
  summary: AppliedCreditSummary;
};

/** Props de la lista de filas que no se cargaron (o que se rechazarían), con su número de fila y su motivo. */
export type CreditErrorListProps = {
  errores: CreditLoadSummary['errores'];
};

/**
 * Respuesta de la vista previa del formato nuevo (spec-56): cuántas filas cambian de número, son nuevas, se actualizan
 * o se rechazan (con fila y motivo). No se guardó nada.
 */
export type ClientNumberPreview = z.output<typeof clientNumberPreviewSchema>;

/** Estado y acción de la vista previa: se revisa el mismo archivo elegido para subir, que el navegador conserva. */
export type CreditPreview = {
  previewing: boolean;
  error: string | null;
  preview: ClientNumberPreview | null;
  runPreview: () => Promise<void>;
};

/** Entrada de `useCreditPreview`: la sesión y el archivo elegido (`null` = ninguno; cambiarlo borra la vista previa). */
export type UseCreditPreviewInput = ApiAccessInput & {
  file: File | null;
};

/** Props de la sección de carga del CSV: la carga y la vista previa del mismo archivo. */
export type CreditsCsvUploadProps = {
  upload: CreditUpload;
  preview: CreditPreview;
};

/** Props del resumen de la vista previa. */
export type ClientNumberPreviewViewProps = {
  preview: ClientNumberPreview;
};

/** Props del resumen de una carga completa (catálogo + piloto). */
export type CreditUploadSummaryViewProps = {
  summary: CreditUploadSummary;
};

/** Props del resumen de una sola carga; `prefix` va antes de los conteos (p. ej. "Piloto → "). */
export type CreditLoadSummaryViewProps = {
  summary: CreditLoadSummary;
  prefix: string;
};

/** Props de la sección de búsqueda con su tabla. */
export type CreditsSearchSectionProps = {
  search: CreditSearch;
};

/** Props de la tabla de créditos. */
export type CreditsTableProps = {
  credits: CreditDto[];
};
