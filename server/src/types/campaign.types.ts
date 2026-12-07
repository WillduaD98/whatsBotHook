// Types del origen de campaña de los prospectos (spec-03 / spec-03b) y del catálogo de palabras de campaña editable
// desde el panel (spec-06): la palabra como concepto con nombre, lo persistido, lo que entra del panel, los
// resultados de validar y guardar, y la salida (DTO). Solo types (§2); los valores viven en shared/campaign.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { CampaignKeywordHistorySchema, CampaignKeywordSchema } from "../models/CampaignKeyword.js";
import type { CAMPAIGN_KEYWORD_ACTIONS } from "../shared/campaign.constants.js";
import type { WaId } from "../shared/whatsapp.types.js";

/**
 * Palabra del catálogo de campaña, en MAYÚSCULAS ("SURTIR"). Es texto libre (no unión literal) porque se configura
 * desde el panel (spec-06).
 */
export type CampaignKeyword = string;

/** Entrada de `matchCampaignKeyword`: el mensaje completo ya compactado y el catálogo contra el que se compara. */
export type CampaignKeywordMatchInput = {
  /** Mensaje en minúsculas, sin acentos y solo `[a-z0-9]` (`menuCandidateCompact`). */
  compactText: string;
  catalog: readonly CampaignKeyword[];
};

/** Entrada de `recordCampaignTouch`: el prospecto y la palabra de campaña con que llegó. */
export type CampaignTouchInput = {
  waId: WaId;
  keyword: CampaignKeyword;
};

/**
 * Entrada de `recordCampaignTouchSafely`: como `CampaignTouchInput`, pero la palabra puede faltar (mensaje sin
 * palabra de campaña → no se registra) y lleva el `messageId` para el log si el registro falla.
 */
export type CampaignTouchAttemptInput = {
  waId: WaId;
  keyword: CampaignKeyword | null;
  messageId: string | undefined;
};

/** Acción registrada en el historial de una palabra (alta, activación o desactivación). */
export type CampaignKeywordAction = (typeof CAMPAIGN_KEYWORD_ACTIONS)[number];

/** Un cambio del historial tal como queda en BD: la acción y cuándo. */
export type CampaignKeywordHistoryEntry = InferSchemaType<typeof CampaignKeywordHistorySchema>;

/**
 * Palabra de campaña tal como sale de BD con `.lean()`. `history` se reemplaza: `InferSchemaType` lo tipa como
 * `DocumentArray` de subdocumentos de Mongoose, pero `.lean()` devuelve un arreglo plano de `{ action, at }`.
 */
export type CampaignKeywordLean = Omit<InferSchemaType<typeof CampaignKeywordSchema>, "history"> & {
  history: CampaignKeywordHistoryEntry[];
  _id: Types.ObjectId;
};

/** Entrada de `validateCampaignKeyword` y `createCampaignKeyword`: la palabra tal como la escribió el usuario. */
export type CreateCampaignKeywordInput = {
  keyword: string;
};

/**
 * Resultado de validar una palabra nueva (§9: desenlace esperado → valor, no excepción). `VALID` trae la palabra ya
 * normalizada (MAYÚSCULAS, solo `[A-Z0-9]`); los demás dicen por qué no se acepta.
 */
export type CampaignKeywordValidation =
  | { kind: "VALID"; keyword: CampaignKeyword }
  | { kind: "TOO_SHORT" }
  | { kind: "TOO_LONG" }
  | { kind: "INVALID_CHARS" }
  | { kind: "RESERVED" }
  | { kind: "DUPLICATE" };

/** Las razones por las que una palabra nueva no se guarda (todo menos `VALID`). */
export type CampaignKeywordRejection = Exclude<CampaignKeywordValidation, { kind: "VALID" }>;

/** Lo que la validación pura puede decir sin BD: todo menos `DUPLICATE`, que solo lo sabe el service. */
export type CampaignKeywordFormatCheck = Exclude<CampaignKeywordValidation, { kind: "DUPLICATE" }>;

/** Una palabra del catálogo junto con cuántos prospectos llegaron por primera vez con ella. */
export type CampaignKeywordWithCount = {
  keyword: CampaignKeywordLean;
  prospectCount: number;
};

/**
 * Entrada de `insertCampaignKeywordIfMissing`: la palabra ya normalizada (no el texto crudo del panel, que es
 * `CreateCampaignKeywordInput`).
 */
export type InsertCampaignKeywordInput = {
  keyword: CampaignKeyword;
};

/** Entrada de `withProspectCount`: la palabra de BD a la que se le agregan sus prospectos. */
export type WithProspectCountInput = {
  keyword: CampaignKeywordLean;
};

/** Lo único que se lee de BD para el catálogo del bot: la palabra de cada documento activo. */
export type ActiveCampaignKeywordRow = Pick<CampaignKeywordLean, "keyword">;

/** Resultado de `createCampaignKeyword`: la palabra quedó guardada, o la razón por la que no. */
export type CampaignKeywordCreateOutcome = { kind: "CREATED"; entry: CampaignKeywordWithCount } | CampaignKeywordRejection;

/** Entrada de `setCampaignKeywordActive`: el id de la palabra y si queda activa. */
export type SetCampaignKeywordActiveInput = {
  id: string;
  active: boolean;
};

/** Resultado de activar/desactivar: la palabra no existe (404), o cómo quedó. */
export type CampaignKeywordActiveOutcome = { found: false } | { found: true; entry: CampaignKeywordWithCount };

/** Lo que el panel manda al crear una palabra: el body crudo (frontera, sin validar). */
export type CampaignKeywordCreateRequestInput = {
  body: {
    keyword?: unknown;
  };
};

/** Resultado de leer el body del alta: la entrada válida, o el mensaje (400) de por qué no. */
export type CampaignKeywordCreateRequestOutcome =
  | { ok: true; input: CreateCampaignKeywordInput }
  | { ok: false; message: string };

/** Lo que el panel manda al activar/desactivar: el id de la ruta y el body crudo (frontera, sin validar). */
export type CampaignKeywordActiveRequestInput = {
  id: unknown;
  body: {
    active?: unknown;
  };
};

/** Resultado de leer el activar/desactivar: la entrada válida, o el mensaje (400) de por qué no. */
export type CampaignKeywordActiveRequestOutcome =
  | { ok: true; input: SetCampaignKeywordActiveInput }
  | { ok: false; message: string };

/** Entrada del conteo de prospectos: las palabras de las que se quiere saber cuántos prospectos trajeron. */
export type CountProspectsInput = {
  keywords: readonly CampaignKeyword[];
};

/** Fila que devuelve el aggregate del conteo: la palabra (`firstKeyword`) y cuántos prospectos llegaron con ella. */
export type ProspectCountRow = {
  _id: CampaignKeyword;
  prospectCount: number;
};

/** Entrada de `toProspectCountMap`: las filas del aggregate del conteo. */
export type ProspectCountRowsInput = {
  rows: readonly ProspectCountRow[];
};

/** Cuántos prospectos trajo cada palabra; una palabra que no aparece no trajo ninguno. */
export type ProspectCountByKeyword = ReadonlyMap<CampaignKeyword, number>;

/** Entrada de `toCampaignKeywordWithCount`: una palabra de BD y el conteo por palabra donde se busca la suya. */
export type CampaignKeywordCountLookupInput = {
  keyword: CampaignKeywordLean;
  counts: ProspectCountByKeyword;
};

/** Entrada de `attachProspectCounts`: las palabras de BD y el conteo por palabra. */
export type AttachProspectCountsInput = {
  keywords: readonly CampaignKeywordLean[];
  counts: ProspectCountByKeyword;
};

/** Catálogo de palabras activas guardado en memoria y cuándo se leyó de BD (epoch ms). */
export type CampaignKeywordCache = {
  keywords: readonly CampaignKeyword[];
  loadedAt: number;
};

/** Entrada de `isCampaignKeywordCacheFresh`: lo guardado en memoria y la hora actual (epoch ms). */
export type CampaignKeywordCacheFreshnessInput = {
  cache: CampaignKeywordCache;
  now: number;
};

/** Entrada de `toCampaignKeywordListDto`: el catálogo completo, cada palabra con sus prospectos. */
export type CampaignKeywordListDtoInput = {
  entries: readonly CampaignKeywordWithCount[];
};

/** Palabra de campaña tal como la ve el panel (sin `_id`, `__v` ni historial). */
export type CampaignKeywordDto = {
  id: string;
  keyword: CampaignKeyword;
  active: boolean;
  /** Fecha de alta en ISO. */
  createdAt: string;
  /** Prospectos que llegaron por primera vez con esta palabra (`CampaignTouch.firstKeyword`). */
  prospectCount: number;
};
