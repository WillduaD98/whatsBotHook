// Types del origen de campaña de los prospectos (spec-03 / spec-03b) y del catálogo de palabras y frases de campaña
// editable desde el panel (spec-06, spec-13): la llave y la frase como conceptos con nombre, lo persistido, lo que
// entra del panel, los resultados de validar y guardar, y la salida (DTO). Solo types (§2); los valores viven en
// shared/campaign.constants.ts y shared/limits.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { CampaignKeywordHistorySchema, CampaignKeywordSchema } from "../models/CampaignKeyword.js";
import type { CampaignTouchSchema } from "../models/CampaignTouch.js";
import type { CAMPAIGN_KEYWORD_ACTIONS } from "../shared/campaign.constants.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * Llave de una palabra o frase del catálogo de campaña: su forma compactada en MAYÚSCULAS, solo `[A-Z0-9]`
 * ("SURTIR", "HOLAQUIEROAPLICAR…"). Con ella se compara el mensaje, se evita el duplicado y se cuentan los prospectos
 * (`CampaignTouch`). Es texto libre (no unión literal) porque se configura desde el panel (spec-06).
 */
export type CampaignKeyword = string;

/** La palabra o frase tal como la escribió el operador en el panel, con trim ("¡Hola! Quiero APLICAR…", spec-13). */
export type CampaignKeywordPhrase = string;

/**
 * Lo que el panel muestra de una campaña: la frase si la tiene; si no (palabras dadas de alta antes de spec-13), su
 * llave, que es como se veía antes.
 */
export type CampaignKeywordDisplayText = string;

/** Entrada de `matchCampaignKeyword`: el mensaje completo ya compactado y el catálogo contra el que se compara. */
export type CampaignKeywordMatchInput = {
  /** Mensaje en minúsculas, sin acentos y solo `[a-z0-9]` (`menuCandidateCompact`). */
  compactText: string;
  catalog: readonly CampaignKeyword[];
};

/** Entrada de `recordCampaignTouch`: el prospecto y la llave de la campaña con que llegó. */
export type CampaignTouchInput = {
  waId: WaId;
  keyword: CampaignKeyword;
};

/**
 * Entrada de `recordCampaignTouchSafely`: como `CampaignTouchInput`, pero la llave puede faltar (mensaje sin
 * campaña → no se registra) y lleva el `messageId` para el log si el registro falla.
 */
export type CampaignTouchAttemptInput = {
  waId: WaId;
  keyword: CampaignKeyword | null;
  messageId: string | undefined;
};

/**
 * Llave de la última campaña con que llegó el prospecto, leída de `CampaignTouch` (no es el documento del catálogo,
 * que es `CampaignKeywordLean`).
 */
export type CampaignTouchLastKeywordLean = Pick<InferSchemaType<typeof CampaignTouchSchema>, "waId" | "lastKeyword">;

/** La primera y la última palabra de campaña de una persona, como las lee el registro de análisis (spec-34). */
export type CampaignTouchKeywordsLean = Pick<InferSchemaType<typeof CampaignTouchSchema>, "firstKeyword" | "lastKeyword">;

/** Entrada de `findCampaignDisplayByWaId`: los teléfonos cuya última campaña se busca. */
export type CampaignDisplayLookupInput = {
  waIds: readonly WaId[];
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

/** Entrada de `validateCampaignKeyword` y `createCampaignKeyword`: la palabra o frase tal como la escribió el usuario. */
export type CreateCampaignKeywordInput = {
  keyword: string;
};

/**
 * Resultado de validar una palabra o frase nueva (§9: desenlace esperado → valor, no excepción). `VALID` trae la
 * llave (compactada en MAYÚSCULAS) y la frase con trim; los demás dicen por qué no se acepta.
 */
export type CampaignKeywordValidation =
  | { kind: "VALID"; keyword: CampaignKeyword; phrase: CampaignKeywordPhrase }
  | { kind: "TOO_SHORT" }
  | { kind: "TOO_LONG" }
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
 * Entrada de `insertCampaignKeywordIfMissing`: la llave ya normalizada y la frase que se muestra (no el texto crudo
 * del panel, que es `CreateCampaignKeywordInput`).
 */
export type InsertCampaignKeywordInput = {
  keyword: CampaignKeyword;
  phrase: CampaignKeywordPhrase;
};

/** Entrada de `withProspectCount`: la palabra de BD a la que se le agregan sus prospectos. */
export type WithProspectCountInput = {
  keyword: CampaignKeywordLean;
};

/** Lo único que se lee de BD para el catálogo del bot: la llave de cada documento activo. */
export type ActiveCampaignKeywordRow = Pick<CampaignKeywordLean, "keyword">;

/** Lo que se lee de BD para mostrar una campaña: su llave y su frase (si la tiene). */
export type CampaignKeywordDisplayRow = Pick<CampaignKeywordLean, "keyword" | "phrase">;

/** Entrada de `toCampaignKeywordDisplayTexts`: las filas leídas de BD para mostrar. */
export type CampaignKeywordDisplayRowsInput = {
  rows: readonly CampaignKeywordDisplayRow[];
};

/** Lo que el panel muestra de cada campaña, por su llave. */
export type CampaignKeywordDisplayTextByKeyword = ReadonlyMap<CampaignKeyword, CampaignKeywordDisplayText>;

/** Entrada de `getCampaignKeywordDisplayTexts`: las llaves de las que se quiere saber qué se muestra. */
export type CampaignKeywordDisplayTextsInput = {
  keywords: readonly CampaignKeyword[];
};

/** Resultado de `createCampaignKeyword`: la palabra quedó guardada, o la razón por la que no. */
export type CampaignKeywordCreateOutcome = { kind: "CREATED"; entry: CampaignKeywordWithCount } | CampaignKeywordRejection;

/** Entrada de `setCampaignKeywordActive`: el id de la palabra y si queda activa. */
export type SetCampaignKeywordActiveInput = {
  id: string;
  active: boolean;
};

/** Resultado de activar/desactivar: la palabra no existe (404), o cómo quedó. */
export type CampaignKeywordActiveOutcome = { found: false } | { found: true; entry: CampaignKeywordWithCount };

/** Lo que el panel manda al crear una palabra: el body crudo (frontera, se parsea con Zod de inmediato, §17). */
export type CampaignKeywordCreateRequestInput = {
  body: unknown;
};

/** Resultado de leer el body del alta: la entrada válida, o el mensaje (400) de por qué no. */
export type CampaignKeywordCreateRequestOutcome =
  | { ok: true; input: CreateCampaignKeywordInput }
  | { ok: false; message: string };

/**
 * Lo que el panel manda al activar/desactivar: el id de la ruta y el body crudo (frontera, se parsean con Zod de
 * inmediato, §17).
 */
export type CampaignKeywordActiveRequestInput = {
  id: unknown;
  body: unknown;
};

/** Resultado de leer el activar/desactivar: la entrada válida, o el mensaje (400) de por qué no. */
export type CampaignKeywordActiveRequestOutcome =
  | { ok: true; input: SetCampaignKeywordActiveInput }
  | { ok: false; message: string };

/** Entrada del conteo de prospectos: las llaves de las que se quiere saber cuántos prospectos trajeron. */
export type CountProspectsInput = {
  keywords: readonly CampaignKeyword[];
};

/** Fila que devuelve el aggregate del conteo: la llave (`firstKeyword`) y cuántos prospectos llegaron con ella. */
export type ProspectCountRow = {
  _id: CampaignKeyword;
  prospectCount: number;
};

/** Entrada de `toProspectCountMap`: las filas del aggregate del conteo. */
export type ProspectCountRowsInput = {
  rows: readonly ProspectCountRow[];
};

/** Cuántos prospectos trajo cada llave; una llave que no aparece no trajo ninguno. */
export type ProspectCountByKeyword = ReadonlyMap<CampaignKeyword, number>;

/** Entrada de `toCampaignKeywordWithCount`: una palabra de BD y el conteo por llave donde se busca la suya. */
export type CampaignKeywordCountLookupInput = {
  keyword: CampaignKeywordLean;
  counts: ProspectCountByKeyword;
};

/** Entrada de `attachProspectCounts`: las palabras de BD y el conteo por llave. */
export type AttachProspectCountsInput = {
  keywords: readonly CampaignKeywordLean[];
  counts: ProspectCountByKeyword;
};

/** Catálogo de llaves activas guardado en memoria y cuándo se leyó de BD (epoch ms). */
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

/** Palabra o frase de campaña tal como la ve el panel (sin `_id`, `__v`, historial ni la llave compactada). */
export type CampaignKeywordDto = {
  id: string;
  /** La frase tal como se escribió; en las palabras de antes de spec-13, su llave (se ven igual que antes). */
  keyword: CampaignKeywordDisplayText;
  active: boolean;
  /** Fecha de alta en ISO. */
  createdAt: string;
  /** Prospectos que llegaron por primera vez con esta palabra (`CampaignTouch.firstKeyword`). */
  prospectCount: number;
};
