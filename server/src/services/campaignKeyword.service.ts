// Acceso a datos del catálogo de palabras y frases de campaña (spec-06 tarea 0b, spec-13): listado con prospectos por
// palabra, alta, activar/desactivar (con historial), el catálogo de llaves activas que usa el bot (en caché 60 s), lo
// que se muestra de cada llave y la siembra inicial al arrancar. No se borran palabras: solo se desactivan.
import { isValidObjectId, type Types } from "mongoose";
import {
  attachProspectCounts,
  isCampaignKeywordCacheFresh,
  toCampaignKeywordDisplayTexts,
  toCampaignKeywordWithCount,
  toProspectCountMap,
  validateCampaignKeyword
} from "../mappers/campaignKeyword.mapper.js";
import { CampaignKeywordModel } from "../models/CampaignKeyword.js";
import { CampaignTouch } from "../models/CampaignTouch.js";
import { CAMPAIGN_KEYWORD_SEED } from "../shared/campaign.constants.js";
import type {
  ActiveCampaignKeywordRow,
  CampaignKeyword,
  CampaignKeywordAction,
  CampaignKeywordActiveOutcome,
  CampaignKeywordCache,
  CampaignKeywordCreateOutcome,
  CampaignKeywordDisplayRow,
  CampaignKeywordDisplayTextByKeyword,
  CampaignKeywordDisplayTextsInput,
  CampaignKeywordLean,
  CampaignKeywordWithCount,
  CountProspectsInput,
  CreateCampaignKeywordInput,
  InsertCampaignKeywordInput,
  ProspectCountByKeyword,
  ProspectCountRow,
  SetCampaignKeywordActiveInput,
  WithProspectCountInput
} from "../types/campaign.types.js";
import { createLogger } from "../utils/logger.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { buildProspectCountPipeline } from "./campaignKeywordPipeline.js";

const log = createLogger("campaign-keyword");

/**
 * Último catálogo de palabras activas leído de BD. Se conserva aunque se invalide: si la BD falla al releerlo, el
 * bot sigue con este (spec-06). `null` = todavía no se ha leído nunca en este proceso.
 */
let activeKeywordCache: CampaignKeywordCache | null = null;

/** Marca la caché como vencida (la siguiente lectura va a BD) sin perder el catálogo de respaldo. */
function invalidateActiveKeywordCache(): void {
  if (activeKeywordCache) activeKeywordCache = { ...activeKeywordCache, loadedAt: Number.NEGATIVE_INFINITY };
}

/** Prospectos que llegaron por primera vez con cada palabra pedida (aggregate de §15 sobre `CampaignTouch`). */
async function countProspects(input: CountProspectsInput): Promise<ProspectCountByKeyword> {
  if (input.keywords.length === 0) return new Map();
  const rows = await CampaignTouch.aggregate<ProspectCountRow>(buildProspectCountPipeline(input));
  return toProspectCountMap({ rows });
}

/** Una palabra con sus prospectos. */
async function withProspectCount(input: WithProspectCountInput): Promise<CampaignKeywordWithCount> {
  const { keyword } = input;
  const counts = await countProspects({ keywords: [keyword.keyword] });
  return toCampaignKeywordWithCount({ keyword, counts });
}

/**
 * Crea la palabra (activa, con `CREATED` en el historial) solo si no existe: un upsert con `$setOnInsert` es una sola
 * operación atómica (§12) y no toca una palabra que ya estaba (`keyword` la copia el upsert desde el filtro).
 * Devuelve el id creado, o `null` si ya existía. Dos altas iguales al mismo tiempo (doble clic, dos arranques) pueden
 * chocar con el índice único: ese 11000 también significa "ya existía". Cualquier otro error se relanza (§9).
 */
async function insertCampaignKeywordIfMissing(input: InsertCampaignKeywordInput): Promise<Types.ObjectId | null> {
  try {
    const result = await CampaignKeywordModel.updateOne(
      { keyword: input.keyword },
      { $setOnInsert: { phrase: input.phrase, active: true, history: [{ action: "CREATED", at: new Date() }] } },
      { upsert: true }
    );
    return result.upsertedId;
  } catch (error) {
    if (isDuplicateKeyError({ error })) return null;
    throw error;
  }
}

/** Todo el catálogo para el panel (más recientes primero), cada palabra con sus prospectos. */
export async function listCampaignKeywords(): Promise<CampaignKeywordWithCount[]> {
  const keywords = await CampaignKeywordModel.find().sort({ createdAt: -1, keyword: 1 }).lean<CampaignKeywordLean[]>();
  const counts = await countProspects({ keywords: keywords.map((entry) => entry.keyword) });
  return attachProspectCounts({ keywords, counts });
}

/**
 * Alta desde el panel: valida (largo, reservadas) y crea la llave con la frase que se muestra. Si la llave ya existía es
 * `DUPLICATE` (§9: desenlace esperado → valor). Al crearla se invalida la caché del bot.
 */
export async function createCampaignKeyword(input: CreateCampaignKeywordInput): Promise<CampaignKeywordCreateOutcome> {
  const check = validateCampaignKeyword(input);
  if (check.kind !== "VALID") return check;

  const createdId = await insertCampaignKeywordIfMissing({ keyword: check.keyword, phrase: check.phrase });
  if (createdId === null) return { kind: "DUPLICATE" };
  invalidateActiveKeywordCache();
  const created = await CampaignKeywordModel.findById(createdId).orFail().lean<CampaignKeywordLean>();
  return { kind: "CREATED", entry: await withProspectCount({ keyword: created }) };
}

/**
 * Activa o desactiva una palabra. Solo si su estado cambia: una sola operación atómica (§12) cambia `active` y agrega
 * la acción al historial; pedir el estado que ya tiene no escribe nada. Un id que no es de una palabra → `found: false`.
 */
export async function setCampaignKeywordActive(input: SetCampaignKeywordActiveInput): Promise<CampaignKeywordActiveOutcome> {
  if (!isValidObjectId(input.id)) return { found: false };
  const action: CampaignKeywordAction = input.active ? "ACTIVATED" : "DEACTIVATED";
  const changed = await CampaignKeywordModel.findOneAndUpdate(
    { _id: input.id, active: !input.active },
    { $set: { active: input.active }, $push: { history: { action, at: new Date() } } },
    { returnDocument: "after" }
  ).lean<CampaignKeywordLean>();
  const current = changed ?? (await CampaignKeywordModel.findById(input.id).lean<CampaignKeywordLean>());
  if (!current) return { found: false };

  if (changed) invalidateActiveKeywordCache();
  return { found: true, entry: await withProspectCount({ keyword: current }) };
}

/**
 * Catálogo de palabras activas que usa el bot en cada mensaje. Se guarda en memoria 60 s; al crear/activar/desactivar
 * se vence. Si la BD falla al leerlo, se usa el último catálogo leído; si nunca se leyó, ninguna palabra coincide y
 * el bot sigue (solo un `warn`, sin datos personales).
 */
export async function getActiveCampaignKeywords(): Promise<readonly CampaignKeyword[]> {
  const now = Date.now();
  if (activeKeywordCache && isCampaignKeywordCacheFresh({ cache: activeKeywordCache, now })) return activeKeywordCache.keywords;
  try {
    const rows = await CampaignKeywordModel.find({ active: true }, { keyword: 1, _id: 0 }).lean<ActiveCampaignKeywordRow[]>();
    activeKeywordCache = { keywords: rows.map((row) => row.keyword), loadedAt: now };
    return activeKeywordCache.keywords;
  } catch (error) {
    log.warn("No se pudo leer el catálogo de palabras de campaña; se usa el último en memoria", {
      hasFallback: activeKeywordCache !== null,
      error: toSafeErrorFields(error)
    });
    return activeKeywordCache?.keywords ?? [];
  }
}

/**
 * Lo que el panel muestra de cada llave pedida (su frase, o la llave si no tiene; spec-13). Una llave que ya no está
 * en el catálogo no aparece: quien la pide usa la llave como respaldo.
 */
export async function getCampaignKeywordDisplayTexts(
  input: CampaignKeywordDisplayTextsInput
): Promise<CampaignKeywordDisplayTextByKeyword> {
  if (input.keywords.length === 0) return new Map();
  const rows = await CampaignKeywordModel.find(
    { keyword: { $in: [...input.keywords] } },
    { keyword: 1, phrase: 1, _id: 0 }
  ).lean<CampaignKeywordDisplayRow[]>();
  return toCampaignKeywordDisplayTexts({ rows });
}

/**
 * Siembra al arrancar (spec-06): las palabras de `CAMPAIGN_KEYWORD_SEED` se crean activas si no existen. Idempotente:
 * una palabra que ya está (aunque WD la haya desactivado) no se toca.
 */
export async function seedCampaignKeywords(): Promise<void> {
  const createdIds = await Promise.all(
    CAMPAIGN_KEYWORD_SEED.map((keyword) => insertCampaignKeywordIfMissing({ keyword, phrase: keyword }))
  );
  const inserted = createdIds.filter((id) => id !== null).length;
  if (inserted > 0) log.info("Palabras de campaña sembradas", { inserted });
}
