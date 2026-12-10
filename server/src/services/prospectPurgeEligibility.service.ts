// Quién se puede borrar en la limpieza de prospectos inactivos (spec-34). La usan el barrido y el aviso del Embudo, así
// que los dos cuentan igual. Una persona es candidata si ni ella ni el equipo le han escrito desde el corte (su último
// mensaje, `lastTeamMessageAt` y el último saliente con plantilla), no tiene atención con asesor y no verificó su
// crédito en el chat. Se bloquea (ante la duda, no se borra) si tiene perfil del piloto o crédito, una solicitud por
// confirmar o con cita, una etapa desde la cita (o Perdido después de llegar a ella), un comprobante de pago, una cita
// de renovación, un bloqueo activo (spec-35) o un evento a Meta pendiente. Los bloqueos se buscan con las dos formas del teléfono (52 y 521).
// Limitación: los textos libres del equipo de antes del deploy no se pueden reconstruir; por eso el borrado sale
// apagado (`PROSPECT_PURGE_ENABLED`) y WD ve primero el conteo.
import type { QueryFilter } from "mongoose";
import { purgeableCandidates } from "../mappers/prospectPurge.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { ContactBlock } from "../models/ContactBlock.js";
import { Conversation } from "../models/Conversation.js";
import { Credit } from "../models/Credit.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { Message } from "../models/Message.js";
import { MetaConversionEvent } from "../models/MetaConversionEvent.js";
import { PaymentProof } from "../models/PaymentProof.js";
import { Prospect } from "../models/Prospect.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import { FUNNEL_LOST_STAGE } from "../shared/funnel.constants.js";
import { PROSPECT_PURGE_BATCH_SIZE, PROSPECT_PURGE_MAX_BATCHES_PER_RUN } from "../shared/limits.constants.js";
import { META_EVENT_PENDING_STATUS } from "../shared/metaEvents.constants.js";
import { PURGE_PROTECTED_FUNNEL_STAGES, PURGE_PROTECTED_PROSPECT_OUTCOMES } from "../shared/prospectPurge.constants.js";
import type { ConversationLean } from "../types/conversation.types.js";
import type {
  PurgeBatchFilterInput,
  PurgeBlockersInput,
  PurgeCandidateLean,
  PurgeCandidatesQueryInput,
  PurgeCutoffInput,
  PurgeScanInput
} from "../types/prospectPurge.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { waIdListVariants } from "../utils/normalize.js";

/** Lo que se lee de cada candidata. */
const CANDIDATE_PROJECTION = { _id: 1, waId: 1, createdAt: 1, lastUserInteractionAt: 1 } as const;

/**
 * Filtro de una conversación sin actividad desde el corte y que no está protegida por sí misma: ni la persona
 * (`lastUserInteractionAt`) ni el equipo (`lastTeamMessageAt`) le escribieron después, no tiene atención con asesor y
 * no verificó su crédito. También lo usa el reclamo del borrado.
 */
export function inactiveConversationFilter(input: PurgeCutoffInput): QueryFilter<ConversationLean> {
  const { cutoff } = input;
  return {
    lastUserInteractionAt: { $lte: cutoff },
    $or: [{ lastTeamMessageAt: null }, { lastTeamMessageAt: { $lte: cutoff } }],
    attention: null,
    clienteVerificado: { $ne: true }
  };
}

/** Una tanda de conversaciones candidatas, en orden de `_id`, después de la última ya revisada. */
async function findPurgeCandidates(input: PurgeCandidatesQueryInput): Promise<PurgeCandidateLean[]> {
  const afterId = input.afterId ? { _id: { $gt: input.afterId } } : {};
  return Conversation.find({ ...inactiveConversationFilter(input), ...afterId }, CANDIDATE_PROJECTION)
    .sort({ _id: 1 })
    .limit(input.limit)
    .lean<PurgeCandidateLean[]>();
}

/**
 * Teléfonos con cliente, solicitud protegida, etapa protegida, comprobante, renovación o bloqueo activo (spec-35: se
 * conserva como evidencia), en cualquier formato.
 */
async function findRecordBlockers(input: PurgeBlockersInput): Promise<WaId[][]> {
  const waId = { $in: [...input.waIds] };
  const protectedStages = [...PURGE_PROTECTED_FUNNEL_STAGES];
  return Promise.all([
    ContactBlock.distinct("waId", { waId, active: true }),
    ClienteCredito.distinct("waId", { waId }),
    Credit.distinct("waId", { waId }),
    Prospect.distinct("waId", { waId, outcome: { $in: [...PURGE_PROTECTED_PROSPECT_OUTCOMES] } }),
    FunnelLead.distinct("waId", {
      waId,
      $or: [{ stage: { $in: protectedStages } }, { stage: FUNNEL_LOST_STAGE, stageBeforeLost: { $in: protectedStages } }]
    }),
    PaymentProof.distinct("waId", { waId }),
    RenewalAppointment.distinct("waId", { waId })
  ]);
}

/**
 * Teléfonos con actividad reciente o pendiente: un saliente con plantilla después del corte (cuenta como actividad del
 * equipo; si alguna la manda un proceso, cuenta de más, que es el lado seguro) o un evento a Meta pendiente.
 */
async function findActivityBlockers(input: PurgeBlockersInput): Promise<WaId[][]> {
  const waId = { $in: [...input.waIds] };
  return Promise.all([
    Message.distinct("waId", { waId, direction: "outgoing", "metadata.template": { $exists: true, $ne: null }, createdAt: { $gt: input.cutoff } }),
    MetaConversionEvent.distinct("waId", { waId, status: META_EVENT_PENDING_STATUS })
  ]);
}

/** De una tanda de candidatas, las que no tienen ningún bloqueo (el borrado lo vuelve a revisar al reclamar). */
export async function filterPurgeable(input: PurgeBatchFilterInput): Promise<PurgeCandidateLean[]> {
  const waIds = waIdListVariants({ waIds: input.candidates.map((candidate) => candidate.waId) });
  const [records, activity] = await Promise.all([
    findRecordBlockers({ waIds, cutoff: input.cutoff }),
    findActivityBlockers({ waIds, cutoff: input.cutoff })
  ]);
  return purgeableCandidates({ candidates: input.candidates, blockedWaIds: [...records, ...activity].flat() });
}

/**
 * Recorre por tandas (hasta `PROSPECT_PURGE_MAX_BATCHES_PER_RUN`) las conversaciones sin actividad desde el corte y le
 * pasa a `onBatch` las que se pueden borrar de cada una. Regresa cuántas tandas revisó.
 */
export async function scanPurgeable(input: PurgeScanInput): Promise<number> {
  let afterId: PurgeCandidateLean["_id"] | null = null;
  for (let batch = 0; batch < PROSPECT_PURGE_MAX_BATCHES_PER_RUN; batch++) {
    const candidates = await findPurgeCandidates({ cutoff: input.cutoff, afterId, limit: PROSPECT_PURGE_BATCH_SIZE });
    const last = candidates.at(-1);
    if (!last) return batch;
    await input.onBatch(await filterPurgeable({ cutoff: input.cutoff, candidates }));
    afterId = last._id;
  }
  return PROSPECT_PURGE_MAX_BATCHES_PER_RUN;
}
