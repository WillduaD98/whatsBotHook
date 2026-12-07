// Transformaciones puras del catálogo de palabras de campaña (spec-06, sin BD): validación de una palabra nueva,
// lectura de lo que manda el panel, mensajes de rechazo, conteo de prospectos por palabra, frescura de la caché y
// salida al panel (lean → DTO). La normalización de texto vive en utils/normalize.ts (§4).
import {
  CAMPAIGN_KEYWORD_CACHE_TTL_MS,
  CAMPAIGN_KEYWORD_MAX_LENGTH,
  CAMPAIGN_KEYWORD_MIN_LENGTH,
  RESERVED_CAMPAIGN_KEYWORDS
} from "../shared/campaign.constants.js";
import type {
  AttachProspectCountsInput,
  CampaignKeywordActiveRequestInput,
  CampaignKeywordActiveRequestOutcome,
  CampaignKeywordCacheFreshnessInput,
  CampaignKeywordCountLookupInput,
  CampaignKeywordCreateRequestInput,
  CampaignKeywordCreateRequestOutcome,
  CampaignKeywordDto,
  CampaignKeywordFormatCheck,
  CampaignKeywordListDtoInput,
  CampaignKeywordRejection,
  CampaignKeywordWithCount,
  CreateCampaignKeywordInput,
  ProspectCountByKeyword,
  ProspectCountRowsInput
} from "../types/campaign.types.js";
import { stripAccents, toCompactText } from "../utils/normalize.js";

/** Mensaje (400) cuando el body del alta no trae la palabra como texto. */
const KEYWORD_NOT_TEXT_MESSAGE = "keyword es obligatorio y debe ser texto";

/** Mensaje (400) cuando el body de activar/desactivar no trae `active` como booleano. */
const ACTIVE_NOT_BOOLEAN_MESSAGE = "active es obligatorio y debe ser true o false";

/**
 * Valida una palabra nueva sin BD (spec-06). Se normaliza con `toCompactText` (sin acentos ni mayúsculas) y se guarda
 * en MAYÚSCULAS ("Súrtir" → "SURTIR"). Debe ser una sola palabra de letras y números: si al quitar acentos todavía
 * quedan espacios o signos ("SURTIR YA", "SURTIR!"), es `INVALID_CHARS`. Luego el largo (3–20) y las reservadas.
 * El duplicado lo decide el service contra BD.
 */
export function validateCampaignKeyword(input: CreateCampaignKeywordInput): CampaignKeywordFormatCheck {
  const compact = toCompactText({ text: input.keyword });
  if (stripAccents({ text: input.keyword }) !== compact) return { kind: "INVALID_CHARS" };

  const keyword = compact.toUpperCase();
  if (keyword.length < CAMPAIGN_KEYWORD_MIN_LENGTH) return { kind: "TOO_SHORT" };
  if (keyword.length > CAMPAIGN_KEYWORD_MAX_LENGTH) return { kind: "TOO_LONG" };
  if (RESERVED_CAMPAIGN_KEYWORDS.some((reserved) => reserved === keyword)) return { kind: "RESERVED" };
  return { kind: "VALID", keyword };
}

/** Mensaje claro para el panel (400) de por qué no se guardó la palabra. */
export function toCampaignKeywordRejectionMessage(input: CampaignKeywordRejection): string {
  switch (input.kind) {
    case "TOO_SHORT":
      return `La palabra debe tener al menos ${CAMPAIGN_KEYWORD_MIN_LENGTH} letras o números`;
    case "TOO_LONG":
      return `La palabra debe tener como máximo ${CAMPAIGN_KEYWORD_MAX_LENGTH} letras o números`;
    case "INVALID_CHARS":
      return "La palabra debe ser una sola palabra, solo con letras y números (sin espacios ni signos)";
    case "RESERVED":
      return "Esa palabra ya la usa el bot para otra cosa; elige otra";
    case "DUPLICATE":
      return "Esa palabra ya existe en el catálogo";
    default: {
      const unreachable: never = input;
      return unreachable;
    }
  }
}

/** Body del alta: solo `keyword` (whitelist, §23) y debe ser texto; el resto del body se ignora. */
export function readCampaignKeywordCreateRequest(input: CampaignKeywordCreateRequestInput): CampaignKeywordCreateRequestOutcome {
  const { keyword } = input.body;
  if (typeof keyword !== "string") return { ok: false, message: KEYWORD_NOT_TEXT_MESSAGE };
  return { ok: true, input: { keyword } };
}

/** Body de activar/desactivar: solo `active` (whitelist, §23) y debe ser booleano; el resto del body se ignora. */
export function readCampaignKeywordActiveRequest(input: CampaignKeywordActiveRequestInput): CampaignKeywordActiveRequestOutcome {
  const { active } = input.body;
  if (typeof active !== "boolean") return { ok: false, message: ACTIVE_NOT_BOOLEAN_MESSAGE };
  return { ok: true, input: { id: String(input.id ?? ""), active } };
}

/** Filas del aggregate del conteo → prospectos por palabra. */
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

/** Palabra para el panel: `_id` → `id`, fecha de alta en ISO y sus prospectos; sin historial ni `__v`. */
export function toCampaignKeywordDto(input: CampaignKeywordWithCount): CampaignKeywordDto {
  const { keyword, prospectCount } = input;
  return {
    id: keyword._id.toString(),
    keyword: keyword.keyword,
    active: keyword.active,
    createdAt: keyword.createdAt.toISOString(),
    prospectCount
  };
}

/** Catálogo para el panel, cada palabra ya como DTO. */
export function toCampaignKeywordListDto(input: CampaignKeywordListDtoInput): CampaignKeywordDto[] {
  return input.entries.map((entry) => toCampaignKeywordDto(entry));
}
