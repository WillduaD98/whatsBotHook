// Acceso a datos del bloqueo de contactos (spec-35): si un teléfono está bloqueado o lo desbloquearon a mano, bloquear
// y desbloquear (cada uno en una sola escritura condicional, §12, con su entrada en el historial), la marca de atención
// de un moroso desbloqueado a mano (WD 2026-12-10, apartada igual), el tope de 24 h del mensaje neutro, los bloqueos de
// varios teléfonos (tarjetas y chats), el historial de la ficha y los morosos detectados para el aviso del tablero.
// Las búsquedas usan las dos formas del teléfono (52 y 521). Solo toca sus dos modelos; la cascada al bloquear vive
// en contactBlockCascade.service. La nota nunca va a logs (§22).
import { ContactBlock } from "../models/ContactBlock.js";
import { ContactBlockChange } from "../models/ContactBlockChange.js";
import {
  CONTACT_BLOCK_ATTENTION_ACTION,
  CONTACT_BLOCK_BLOCK_ACTION,
  CONTACT_BLOCK_UNBLOCK_ACTION
} from "../shared/contactBlock.constants.js";
import { CONTACT_BLOCK_NEUTRAL_REPLY_INTERVAL_MS, MAX_CONTACT_BLOCK_HISTORY_LISTED } from "../shared/limits.constants.js";
import type { AutoBlockNoticeRow } from "../types/autoBlockNotice.types.js";
import type {
  ContactBlockActivateInput,
  ContactBlockAttentionInput,
  ContactBlockChangeLean,
  ContactBlockClaimFilterInput,
  ContactBlockDeactivateInput,
  ContactBlockLean,
  ContactBlockSummaryLean,
  ContactBlockWaIdInput,
  ContactBlockWaIdsInput,
  NeutralReplyClaimInput,
  RecentAutoBlocks,
  RecentAutoBlocksInput
} from "../types/contactBlock.types.js";
import { claimableSinceFilter } from "../utils/claimWindow.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { normalizeTo, waIdListVariants, waIdVariants } from "../utils/normalize.js";
import { buildAutoBlockNoticePipeline, CONTACT_BLOCK_SUMMARY_PROJECTION } from "./autoBlockNoticePipeline.js";

/** Filtro por las dos formas del teléfono (52 y 521). */
function byWaId(input: ContactBlockWaIdInput) {
  return { waId: { $in: waIdVariants({ waId: input.waId }) } };
}

/** Filtro del tope de 24 h (la regla compartida de utils/claimWindow) para el mensaje neutro y la marca de atención. */
function claimableSince(input: ContactBlockClaimFilterInput) {
  return claimableSinceFilter({ ...input, intervalMs: CONTACT_BLOCK_NEUTRAL_REPLY_INTERVAL_MS });
}

/** Está bloqueado ahora (bloqueo activo, en cualquier formato del teléfono). */
export async function isContactBlocked(input: ContactBlockWaIdInput): Promise<boolean> {
  const found = await ContactBlock.exists({ ...byWaId(input), active: true });
  return found !== null;
}

/**
 * Lo desbloquearon a mano: su bloqueo existe y no está activo (solo el desbloqueo del panel lo deja así). El
 * desbloqueo manual gana sobre la detección de morosos (WD 2026-12-10).
 */
export async function isManuallyUnblocked(input: ContactBlockWaIdInput): Promise<boolean> {
  const found = await ContactBlock.exists({ ...byWaId(input), active: false });
  return found !== null;
}

/**
 * Bloquea en una sola escritura condicional (§12): crea el bloqueo o reactiva el que estaba desbloqueado (y le borra
 * la marca de atención: el bloqueo la reemplaza); si ya estaba activo (o dos bloqueos llegan juntos), no pasa nada y
 * devuelve `false`. Si bloqueó, deja la entrada en el historial.
 */
export async function activateContactBlock(input: ContactBlockActivateInput): Promise<boolean> {
  const { reason, source, note, actor, at } = input;
  const waId = normalizeTo({ waId: input.waId });
  try {
    await ContactBlock.updateOne(
      { waId, active: { $ne: true } },
      { $set: { active: true, reason, source, blockedAt: at, lastAttentionAt: null } },
      { upsert: true }
    );
  } catch (error: unknown) {
    if (isDuplicateKeyError({ error })) return false;
    throw error;
  }
  await ContactBlockChange.create({ waId, action: CONTACT_BLOCK_BLOCK_ACTION, reason, source, note, actor, at });
  return true;
}

/**
 * Desbloquea en una sola escritura condicional (§12), borra la marca de atención (si sigue atrasado y vuelve a pedir
 * crédito, sale otra vez) y deja la entrada en el historial con el motivo que se quitó. `false` si no estaba bloqueado
 * (o otro desbloqueo ganó).
 */
export async function deactivateContactBlock(input: ContactBlockDeactivateInput): Promise<boolean> {
  const { note, actor, at } = input;
  const previous = await ContactBlock.findOneAndUpdate(
    { ...byWaId(input), active: true },
    { $set: { active: false, lastAttentionAt: null } },
    { returnDocument: "before" }
  ).lean<ContactBlockLean>();
  if (!previous) return false;
  await ContactBlockChange.create({ waId: previous.waId, action: CONTACT_BLOCK_UNBLOCK_ACTION, reason: previous.reason, note, actor, at });
  return true;
}

/**
 * Marca de atención de un moroso desbloqueado a mano (WD 2026-12-10): la aparta en una sola escritura condicional
 * (solo si sigue desbloqueado y no tiene una marca de las últimas 24 h; dos mensajes juntos → un solo registro) y deja
 * la entrada en el historial. `true` si la marcó.
 */
export async function markContactBlockAttention(input: ContactBlockAttentionInput): Promise<boolean> {
  const { reason, source, actor, at } = input;
  const marked = await ContactBlock.findOneAndUpdate(
    { ...byWaId(input), active: false, ...claimableSince({ field: "lastAttentionAt", now: at }) },
    { $set: { lastAttentionAt: at } },
    { returnDocument: "after" }
  ).lean<ContactBlockLean>();
  if (!marked) return false;
  await ContactBlockChange.create({ waId: marked.waId, action: CONTACT_BLOCK_ATTENTION_ACTION, reason, source, note: null, actor, at });
  return true;
}

/**
 * Aparta el mensaje neutro (WD 2026-12-09): solo si está bloqueado y no lo recibió en las últimas 24 h, en una sola
 * escritura condicional (dos mensajes a la vez → una sola respuesta). `true` si le toca mandarlo.
 */
export async function claimNeutralReply(input: NeutralReplyClaimInput): Promise<boolean> {
  const { now } = input;
  const result = await ContactBlock.updateOne(
    { ...byWaId(input), active: true, ...claimableSince({ field: "lastNeutralReplyAt", now }) },
    { $set: { lastNeutralReplyAt: now } }
  );
  return result.modifiedCount === 1;
}

/** Los bloqueos activos de esos teléfonos (en cualquier formato), para la lista de chats. */
export async function readActiveBlocks(input: ContactBlockWaIdsInput): Promise<ContactBlockSummaryLean[]> {
  if (input.waIds.length === 0) return [];
  return ContactBlock.find(
    { waId: { $in: waIdListVariants({ waIds: [...input.waIds] }) }, active: true },
    CONTACT_BLOCK_SUMMARY_PROJECTION
  ).lean<ContactBlockSummaryLean[]>();
}

/**
 * Los bloqueos de esos teléfonos (en cualquier formato) que llevan sello en la tarjeta y la ficha: los activos y los
 * desbloqueados con marca de atención.
 */
export async function readCardBlocks(input: ContactBlockWaIdsInput): Promise<ContactBlockSummaryLean[]> {
  if (input.waIds.length === 0) return [];
  return ContactBlock.find(
    {
      waId: { $in: waIdListVariants({ waIds: [...input.waIds] }) },
      $or: [{ active: true }, { lastAttentionAt: { $ne: null } }]
    },
    CONTACT_BLOCK_SUMMARY_PROJECTION
  ).lean<ContactBlockSummaryLean[]>();
}

/** Los bloqueos, desbloqueos y marcas del contacto para su ficha, lo más reciente primero (hasta el tope). */
export async function readContactBlockHistory(input: ContactBlockWaIdInput): Promise<ContactBlockChangeLean[]> {
  return ContactBlockChange.find(byWaId(input))
    .sort({ at: -1, _id: -1 })
    .limit(MAX_CONTACT_BLOCK_HISTORY_LISTED)
    .lean<ContactBlockChangeLean[]>();
}

/**
 * Los morosos detectados desde `since` en una sola consulta: los que la detección bloqueó y siguen bloqueados, y los
 * desbloqueados a mano que solo marcó para atención; los más recientes primero (hasta el tope), y el total.
 */
export async function readRecentAutoBlocks(input: RecentAutoBlocksInput): Promise<RecentAutoBlocks> {
  const [row] = await ContactBlock.aggregate<AutoBlockNoticeRow>(buildAutoBlockNoticePipeline(input));
  return { blocks: row?.blocks ?? [], total: row?.total[0]?.count ?? 0 };
}
