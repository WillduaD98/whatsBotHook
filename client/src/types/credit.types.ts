// Types del catálogo de créditos en el panel: lo que responde el servidor al listar y al cargar el CSV (con las filas
// "Para confirmar" de la vista previa y sus casillas, spec-60), y las props de las piezas del panel de créditos. Solo types (§25); lo común a los paneles vive en types/api.types.ts.
import type { Dispatch, SetStateAction } from 'react';
import type { z } from 'zod';
import type {
  clientNumberPreviewSchema,
  creditDtoSchema,
  creditListSchema,
  creditLoadSummarySchema,
  creditUploadSummarySchema,
  sameClientCandidateSchema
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

/**
 * Entrada de `uploadCreditsCsv` y de la vista previa: el archivo elegido, el token de la sesión y, al Aplicar, el campo
 * `confirmaciones` con las filas marcadas como "mismo cliente" (spec-60; `null` o sin él = no se manda).
 */
export type CreditUploadRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  file: File;
  confirmaciones?: string | null;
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
  CreditUploadModeInput &
  Pick<CreditPreview, 'confirmaciones'> & {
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

/** Una fila "Para confirmar" de la vista previa (spec-60), con la pista del WhatsApp. */
export type SameClientCandidate = z.output<typeof sameClientCandidateSchema>;

/** Entrada de los textos de una fila "Para confirmar": la fila tal como la mandó el servidor. */
export type SameClientCandidateInput = {
  candidate: SameClientCandidate;
};

/** Entrada del título de la sección "Para confirmar": cuántas filas hay. */
export type SameClientCountInput = {
  count: number;
};

/** Entrada de una línea "nombre · WhatsApp": el nombre y el WhatsApp (vacío / `null` = esa parte no se muestra). */
export type ContactLineInput = {
  nombre: string;
  waId: string | null;
};

/** Entrada de marcar o desmarcar una fila "Para confirmar": su fila real del CSV. */
export type SameClientRowInput = {
  fila: number;
};

/** Entrada de `toggledRows`: las filas marcadas y la fila que cambia. */
export type ToggledRowsInput = SameClientRowInput & {
  selected: ReadonlySet<number>;
};

/** Entrada de `confirmationsFieldOf`: las filas "Para confirmar" y las marcadas (por su fila real). */
export type ConfirmationsFieldInput = {
  candidates: readonly SameClientCandidate[];
  selected: ReadonlySet<number>;
};

/** Las casillas de "mismo cliente" de la vista previa: cuáles están marcadas y cómo cambiar una (spec-60). */
export type SameClientSelection = {
  selectedRows: ReadonlySet<number>;
  toggleRow: (input: SameClientRowInput) => void;
};

/**
 * Estado y acción de la vista previa: se revisa el mismo archivo elegido para subir, que el navegador conserva. Con
 * las casillas de "mismo cliente" y el campo `confirmaciones` que manda "Aplicar" (`null` sin vista previa).
 */
export type CreditPreview = {
  previewing: boolean;
  error: string | null;
  preview: ClientNumberPreview | null;
  runPreview: () => Promise<void>;
  selection: SameClientSelection;
  confirmaciones: string | null;
};

/** Props de la sección "Para confirmar": sus filas y las casillas. */
export type SameClientSectionProps = {
  candidates: SameClientCandidate[];
  selection: SameClientSelection;
};

/** Props de una fila "Para confirmar": la fila, si está marcada y cómo cambiarla. */
export type SameClientRowProps = SameClientCandidateInput & {
  checked: boolean;
  toggleRow: SameClientSelection['toggleRow'];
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

/** Props del resumen de la vista previa, con las casillas de "mismo cliente". */
export type ClientNumberPreviewViewProps = {
  preview: ClientNumberPreview;
  selection: SameClientSelection;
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
