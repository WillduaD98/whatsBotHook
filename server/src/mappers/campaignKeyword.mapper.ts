// Transformaciones puras del catálogo de palabras y frases de campaña (spec-06, spec-13, sin BD): validación de una
// palabra o frase nueva, lectura de lo que manda el panel (con los schemas de Zod, §17), mensajes de rechazo, conteo de
// prospectos por llave, frescura de la caché, lo que se muestra de cada campaña y salida al panel (lean → DTO). La
// normalización de texto vive en utils/normalize.ts (§4).
import {
  campaignKeywordActiveBodySchema,
  campaignKeywordCreateBodySchema,
  campaignKeywordIdSchema
} from "../schemas/campaignKeyword.schema.js";
import { RESERVED_CAMPAIGN_KEYWORDS } from "../shared/campaign.constants.js";
import {
  CAMPAIGN_KEYWORD_CACHE_TTL_MS,
  CAMPAIGN_KEYWORD_MAX_LENGTH,
  CAMPAIGN_KEYWORD_MIN_LENGTH
} from "../shared/limits.constants.js";
import type {
  AttachProspectCountsInput,
  CampaignKeywordActiveRequestInput,
  CampaignKeywordActiveRequestOutcome,
  CampaignKeywordCacheFreshnessInput,
  CampaignKeywordCountLookupInput,
  CampaignKeywordCreateRequestInput,
  CampaignKeywordCreateRequestOutcome,
  CampaignKeywordDisplayRow,
  CampaignKeywordDisplayRowsInput,
  CampaignKeywordDisplayText,
  CampaignKeywordDisplayTextByKeyword,
  CampaignKeywordDto,
  CampaignKeywordFormatCheck,
  CampaignKeywordListDtoInput,
  CampaignKeywordRejection,
  CampaignKeywordWithCount,
  CreateCampaignKeywordInput,
  ProspectCountByKeyword,
  ProspectCountRowsInput
} from "../types/campaign.types.js";
import { toCompactText } from "../utils/normalize.js";
import { isTakenByEarlierRule } from "./incomingText.mapper.js";

/** Mensaje (400) cuando el body del alta no trae la palabra como texto. */
const KEYWORD_NOT_TEXT_MESSAGE = "keyword es obligatorio y debe ser texto";

/** Mensaje (400) cuando el body de activar/desactivar no trae `active` como booleano. */
const ACTIVE_NOT_BOOLEAN_MESSAGE = "active es obligatorio y debe ser true o false";

/**
 * Valida una palabra o frase nueva sin BD (spec-06, spec-13). La frase se guarda tal como se escribió, con trim; su
 * llave es la forma compactada en MAYÚSCULAS ("¡Hola! Quiero APLICAR" → "HOLAQUIEROAPLICAR"). Se aceptan espacios y
 * signos. Mínimo de letras o números sobre la llave; máximo de caracteres sobre la frase. Es `RESERVED` si la llave es
 * una reservada o si otra regla anterior de la escalera atendería ese mensaje (el prospecto nunca entraría al flujo).
 * El duplicado (otra frase con la misma llave) lo decide el service contra BD.
 */
export function validateCampaignKeyword(input: CreateCampaignKeywordInput): CampaignKeywordFormatCheck {
  const phrase = input.keyword.trim();
  const keyword = toCompactText({ text: phrase }).toUpperCase();
  if (keyword.length < CAMPAIGN_KEYWORD_MIN_LENGTH) return { kind: "TOO_SHORT" };
  if (phrase.length > CAMPAIGN_KEYWORD_MAX_LENGTH) return { kind: "TOO_LONG" };
  const isReserved = RESERVED_CAMPAIGN_KEYWORDS.some((reserved) => reserved === keyword);
  if (isReserved || isTakenByEarlierRule({ text: phrase })) return { kind: "RESERVED" };
  return { kind: "VALID", keyword, phrase };
}

/** Mensaje claro para el panel (400) de por qué no se guardó la palabra o frase (textos de WD, spec-13). */
export function toCampaignKeywordRejectionMessage(input: CampaignKeywordRejection): string {
  switch (input.kind) {
    case "TOO_SHORT":
      return `La palabra o frase debe tener al menos ${CAMPAIGN_KEYWORD_MIN_LENGTH} letras o números`;
    case "TOO_LONG":
      return `La palabra o frase debe tener como máximo ${CAMPAIGN_KEYWORD_MAX_LENGTH} caracteres`;
    case "RESERVED":
      return "Esa palabra o frase ya la usa el bot para otra cosa; elige otra";
    case "DUPLICATE":
      return "Esa palabra o frase ya existe en el catálogo";
    default: {
      const unreachable: never = input;
      return unreachable;
    }
  }
}

/** Body del alta: solo `keyword` (whitelist, §23) y debe ser texto; el resto del body se ignora. */
export function readCampaignKeywordCreateRequest(input: CampaignKeywordCreateRequestInput): CampaignKeywordCreateRequestOutcome {
  const parsed = campaignKeywordCreateBodySchema.safeParse(input.body);
  if (!parsed.success) return { ok: false, message: KEYWORD_NOT_TEXT_MESSAGE };
  return { ok: true, input: { keyword: parsed.data.keyword } };
}

/** Body de activar/desactivar: solo `active` (whitelist, §23) y debe ser booleano; el resto del body se ignora. */
export function readCampaignKeywordActiveRequest(input: CampaignKeywordActiveRequestInput): CampaignKeywordActiveRequestOutcome {
  const parsed = campaignKeywordActiveBodySchema.safeParse(input.body);
  if (!parsed.success) return { ok: false, message: ACTIVE_NOT_BOOLEAN_MESSAGE };
  return { ok: true, input: { id: campaignKeywordIdSchema.parse(input.id), active: parsed.data.active } };
}

/** Filas del aggregate del conteo → prospectos por llave. */
export function toProspectCountMap(input: ProspectCountRowsInput): ProspectCountByKeyword {
  return new Map(input.rows.map((row) => [row._id, row.prospectCount]));
}

/** Una palabra con sus prospectos; si no aparece en el conteo, no trajo ninguno (0). */
export function toCampaignKeywordWithCount(input: CampaignKeywordCountLookupInput): CampaignKeywordWithCount {
  const { keyword, counts } = input;
  return { keyword, prospectCount: counts.get(keyword.keyword) ?? 0 };
}

/** Cada palabra con sus prospectos (`toCampaignKeywordWithCount`). */
export function attachProspectCounts(input: AttachProspectCountsInput): CampaignKeywordWithCount[] {
  return input.keywords.map((keyword) => toCampaignKeywordWithCount({ keyword, counts: input.counts }));
}

/** El catálogo en memoria sigue vigente si se leyó de BD hace menos del TTL (60 s). */
export function isCampaignKeywordCacheFresh(input: CampaignKeywordCacheFreshnessInput): boolean {
  return input.now - input.cache.loadedAt < CAMPAIGN_KEYWORD_CACHE_TTL_MS;
}

/** Lo que el panel muestra de una campaña: su frase; si no la tiene (alta de antes de spec-13), su llave. */
export function toCampaignKeywordDisplayText(input: CampaignKeywordDisplayRow): CampaignKeywordDisplayText {
  return input.phrase ?? input.keyword;
}

/** Lo que el panel muestra de cada campaña leída de BD, por su llave. */
export function toCampaignKeywordDisplayTexts(input: CampaignKeywordDisplayRowsInput): CampaignKeywordDisplayTextByKeyword {
  return new Map(input.rows.map((row) => [row.keyword, toCampaignKeywordDisplayText(row)]));
}

/** Palabra para el panel: `_id` → `id`, la frase que se muestra, fecha de alta en ISO y sus prospectos; sin historial. */
export function toCampaignKeywordDto(input: CampaignKeywordWithCount): CampaignKeywordDto {
  const { keyword, prospectCount } = input;
  return {
    id: keyword._id.toString(),
    keyword: toCampaignKeywordDisplayText(keyword),
    active: keyword.active,
    createdAt: keyword.createdAt.toISOString(),
    prospectCount
  };
}

/** Catálogo para el panel, cada palabra ya como DTO. */
export function toCampaignKeywordListDto(input: CampaignKeywordListDtoInput): CampaignKeywordDto[] {
  return input.entries.map((entry) => toCampaignKeywordDto(entry));
}
