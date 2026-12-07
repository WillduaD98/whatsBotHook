// Types del catálogo de créditos en el panel: lo que responde el servidor al listar y al cargar el CSV, y las props
// de las piezas del panel de créditos. Solo types (§25); lo común a los paneles vive en types/api.types.ts.
import type { AdminPanelProps, ApiAccessInput, ListPage } from './api.types';

/** Crédito tal como lo manda `GET /api/credits`: los campos de la tabla más su `id`. */
export type CreditDto = {
  id: string;
  numeroCredito: string;
  nombre: string;
  clabe: string;
  referencia: string;
  activo: boolean;
};

/** Respuesta de `GET /api/credits`: una página de créditos y el total de coincidencias. */
export type CreditListDto = ListPage<CreditDto>;

/** Fila del CSV que no se cargó: su número de fila de datos y el motivo. */
export type CreditUploadError = {
  fila: number;
  motivo: string;
};

/** Resumen de una carga (catálogo o piloto): cuántas filas llegaron, se crearon, se actualizaron y se omitieron. */
export type CreditLoadSummary = {
  recibidos: number;
  insertados: number;
  actualizados: number;
  omitidos: number;
  errores: CreditUploadError[];
};

/** Respuesta de `POST /api/credits/upload`: el resumen del catálogo más el de las columnas del piloto. */
export type CreditUploadSummary = CreditLoadSummary & {
  piloto: CreditLoadSummary;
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
export type CreditUpload = {
  file: File | null;
  setFile: (file: File | null) => void;
  uploading: boolean;
  error: string | null;
  summary: CreditUploadSummary | null;
  upload: () => Promise<void>;
};

/** Entrada de `useCreditUpload`: la sesión más qué hacer al terminar una carga (refrescar la búsqueda). */
export type UseCreditUploadInput = ApiAccessInput & {
  onUploaded: () => Promise<void>;
};

/** Props de la sección de carga del CSV. */
export type CreditsCsvUploadProps = {
  upload: CreditUpload;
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
