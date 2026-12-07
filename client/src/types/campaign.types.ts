// Types de la pantalla "Campañas" del panel (spec-06 E2): lo que responde el servidor, las llamadas, el estado de la
// lista, del alta y del activar/desactivar, y las props de sus piezas. Solo types (§25); los valores viven en
// lib/campaign.ts.
import type { AdminPanelProps, ApiAccessInput, ApiOutcome, ApiRejection } from './api.types';

/**
 * Palabra o frase de campaña ya guardada, como la muestra el panel: la frase tal como se escribió ("¡Hola! Quiero
 * APLICAR…"); las palabras de antes de spec-13, en MAYÚSCULAS ("SURTIR"). Es el mismo concepto que
 * `CampaignKeywordDisplayText` del servidor; lo que escribe el usuario antes de validarlo es texto crudo.
 */
export type CampaignKeyword = string;

/** Palabra o frase de campaña tal como la manda el servidor (igual que `CampaignKeywordDto` del servidor). */
export type CampaignKeywordDto = {
  id: string;
  keyword: CampaignKeyword;
  active: boolean;
  /** Fecha de alta en ISO. */
  createdAt: string;
  /** Prospectos que llegaron por primera vez con esta palabra. */
  prospectCount: number;
};

/** Respuesta de `GET /api/campaign-keywords`: todo el catálogo. */
export type CampaignKeywordListDto = CampaignKeywordDto[];

/** Resultado de crear una palabra: creada, sesión vencida, o rechazada con el mensaje de por qué (corta, reservada…). */
export type CampaignKeywordCreateOutcome = ApiOutcome<CampaignKeywordDto> | ApiRejection;

/** Entrada de `fetchCampaignKeywords`: el token de la sesión. */
export type CampaignKeywordListRequestInput = Pick<AdminPanelProps, 'authToken'>;

/** Entrada de `createCampaignKeyword`: la palabra tal como la escribió el usuario y el token de la sesión. */
export type CampaignKeywordCreateRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  keyword: string;
};

/** Entrada de `setCampaignKeywordActive`: qué palabra, si queda activa y el token de la sesión. */
export type CampaignKeywordActiveRequestInput = Pick<AdminPanelProps, 'authToken'> & {
  id: string;
  active: boolean;
};

/** Estado y acciones de la lista de palabras. */
export type CampaignKeywordList = {
  loading: boolean;
  error: string | null;
  setError: (error: string | null) => void;
  items: CampaignKeywordDto[];
  reload: () => Promise<void>;
};

/** Estado y acciones del formulario de alta: lo escrito, si se está guardando, por qué se rechazó y enviar. */
export type CampaignKeywordCreation = {
  draft: string;
  setDraft: (draft: string) => void;
  saving: boolean;
  rejection: string | null;
  submit: () => Promise<void>;
};

/** Estado y acción de activar/desactivar: qué palabra se está actualizando y cómo cambiarla. */
export type CampaignKeywordToggle = {
  updatingId: string | null;
  toggle: (keyword: CampaignKeywordDto) => Promise<void>;
};

/** Entrada de `useCampaignKeywordCreation`: la sesión y la lista, para recargarla al crear. */
export type UseCampaignKeywordCreationInput = ApiAccessInput & {
  list: Pick<CampaignKeywordList, 'reload'>;
};

/** Entrada de `useCampaignKeywordToggle`: la sesión y la lista, para mostrar errores y recargar tras el cambio. */
export type UseCampaignKeywordToggleInput = ApiAccessInput & {
  list: Pick<CampaignKeywordList, 'setError' | 'reload'>;
};

/** Props del formulario de alta. */
export type CampaignKeywordFormProps = {
  creation: CampaignKeywordCreation;
};

/** Props de la tabla de palabras. */
export type CampaignKeywordsTableProps = {
  items: CampaignKeywordDto[];
  toggle: CampaignKeywordToggle;
};

/** Props de una fila de la tabla. */
export type CampaignKeywordRowProps = {
  item: CampaignKeywordDto;
  toggle: CampaignKeywordToggle;
};

/** Entrada de `formatCampaignDate`: la fecha de alta en ISO. */
export type CampaignDateInput = {
  iso: string;
};
