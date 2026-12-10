// Bloqueo de contactos (spec-35) del lado del bot y del panel. El bot: la guarda de las entradas al flujo de solicitud
// (un bloqueado no avanza y recibe el mensaje neutro, como máximo uno cada 24 h) y la detección de morosos al empezar
// una solicitud nueva (pagos atrasados en la Cartera → se bloquea solo como "Cliente moroso", salvo que el equipo lo
// haya desbloqueado a mano: entonces solo queda la marca de atención). El panel: "Bloquear" y "Desbloquear" desde la
// ficha, con quién lo hace del token. Cobranza, comprobantes y asesor no pasan por aquí. Logs sin PII ni la nota
// (§22): solo el motivo y de dónde vino.
import { FunnelError } from "../errors/FunnelErrores.js";
import { panelActor } from "../mappers/changeActor.mapper.js";
import {
  activateContactBlock,
  claimNeutralReply,
  deactivateContactBlock,
  isContactBlocked,
  isManuallyUnblocked,
  markContactBlockAttention
} from "../services/contactBlock.service.js";
import { applyContactBlock } from "../services/contactBlockCascade.service.js";
import { findContactTargetWaId, getContactTargetDetail } from "../services/funnelDetail.service.js";
import { hasLatePayment } from "../services/portfolio.service.js";
import {
  CONTACT_BLOCK_AUTO_SOURCE,
  CONTACT_BLOCK_LATE_CLIENT_REASON,
  CONTACT_BLOCK_NEUTRAL_TEXT,
  CONTACT_BLOCK_PANEL_SOURCE
} from "../shared/contactBlock.constants.js";
import { FUNNEL_BOT_ACTOR } from "../shared/funnel.constants.js";
import type {
  ContactBlockReplyInput,
  ContactBlockWaIdInput,
  PanelContactBlockInput,
  PanelContactUnblockInput
} from "../types/contactBlock.types.js";
import type { FunnelLeadDetail } from "../types/funnelBoard.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { sendTextAndLog } from "./_shared.js";

const log = createLogger("contact-block");

/** Le manda el mensaje neutro solo si no lo recibió en las últimas 24 h (el tope se aparta antes, de forma atómica). */
async function replyNeutralIfDue(input: ContactBlockReplyInput): Promise<void> {
  const { waId, opts } = input;
  if (!(await claimNeutralReply({ waId, now: new Date() }))) return;
  await sendTextAndLog({ waId, text: CONTACT_BLOCK_NEUTRAL_TEXT, opts });
}

/**
 * Guarda de las entradas al flujo de solicitud: si está bloqueado, recibe el mensaje neutro (como máximo uno cada
 * 24 h; dentro de ese plazo, nada) y no avanza. `true` si estaba bloqueado.
 */
export async function answeredAsBlocked(input: ContactBlockReplyInput): Promise<boolean> {
  if (!(await isContactBlocked({ waId: input.waId }))) return false;
  await replyNeutralIfDue(input);
  return true;
}

/**
 * Moroso que el equipo desbloqueó a mano (WD 2026-12-10, el desbloqueo manual gana): no se bloquea; se le pone la marca
 * de atención (como mucho una cada 24 h) para que el equipo lo revise, y el bot sigue normal con él.
 */
async function markLateClientAttention(input: ContactBlockWaIdInput): Promise<void> {
  const reason = CONTACT_BLOCK_LATE_CLIENT_REASON;
  const source = CONTACT_BLOCK_AUTO_SOURCE;
  if (await markContactBlockAttention({ waId: input.waId, reason, source, actor: FUNNEL_BOT_ACTOR, at: new Date() })) {
    log.info("Contacto con pagos atrasados no bloqueado: ya lo habían desbloqueado a mano; queda marcado", { reason, source });
  }
}

/**
 * Detección de morosos (WD 2026-12-09, "3.- si"): al empezar una solicitud nueva, si su teléfono tiene pagos en
 * "Atrasados" de la Cartera, se bloquea solo como "Cliente moroso" (con la cascada de siempre) y recibe el mensaje
 * neutro. Si el equipo ya lo había desbloqueado a mano, no se bloquea: solo queda la marca de atención (WD
 * 2026-12-10). `true` si lo bloqueó: la solicitud no empieza.
 */
export async function blockedAsLateClient(input: ContactBlockReplyInput): Promise<boolean> {
  const { waId } = input;
  const at = new Date();
  if (!(await hasLatePayment({ waId, now: at }))) return false;
  if (await isManuallyUnblocked({ waId })) {
    await markLateClientAttention({ waId });
    return false;
  }
  const reason = CONTACT_BLOCK_LATE_CLIENT_REASON;
  const actor = FUNNEL_BOT_ACTOR;
  if (await activateContactBlock({ waId, reason, source: CONTACT_BLOCK_AUTO_SOURCE, note: null, actor, at })) {
    await applyContactBlock({ waId, reason, actor, at });
    log.info("Contacto bloqueado solo por pagos atrasados", { reason, source: CONTACT_BLOCK_AUTO_SOURCE });
  }
  await replyNeutralIfDue(input);
  return true;
}

/**
 * El mensaje neutro a quien tenía una visita confirmada que se canceló al bloquearlo (WD 2026-12-09): una vez y
 * cuenta para el tope de 24 h. Si el envío falla, se loguea sin PII y el bloqueo se queda.
 */
async function notifyCancelledVisitSafely(input: ContactBlockReplyInput): Promise<void> {
  try {
    await replyNeutralIfDue(input);
  } catch (error: unknown) {
    log.warn("No se mandó el mensaje neutro de la visita cancelada; el bloqueo sigue", { error: toSafeErrorFields(error) });
  }
}

/**
 * "Bloquear" desde la ficha: 404 si el contacto no existe, 409 si ya estaba bloqueado. Bloquea (con la nota y el
 * usuario del token en el historial), aplica la cascada y, si canceló una visita confirmada, le manda el mensaje
 * neutro. Responde la ficha ya bloqueada.
 */
export async function blockContactFromPanel(input: PanelContactBlockInput): Promise<FunnelLeadDetail> {
  const { target, reason, username } = input;
  const waId = await findContactTargetWaId({ target });
  const actor = panelActor({ username });
  const at = new Date();
  const note = input.note || null;
  if (!(await activateContactBlock({ waId, reason, source: CONTACT_BLOCK_PANEL_SOURCE, note, actor, at }))) {
    throw new FunnelError({ funnelCode: "CONTACTO_YA_BLOQUEADO" });
  }
  log.info("Contacto bloqueado desde el panel", { reason, source: CONTACT_BLOCK_PANEL_SOURCE });
  if (await applyContactBlock({ waId, reason, actor, at })) await notifyCancelledVisitSafely({ waId, opts: {} });
  return getContactTargetDetail({ target });
}

/**
 * "Desbloquear" desde la ficha: 404 si el contacto no existe, 409 si ya no estaba bloqueado. Deja en el historial quién
 * (del token), cuándo y la nota. La tarjeta se queda en Perdido: el equipo la mueve si hace falta. Responde la ficha.
 */
export async function unblockContactFromPanel(input: PanelContactUnblockInput): Promise<FunnelLeadDetail> {
  const { target, username } = input;
  const waId = await findContactTargetWaId({ target });
  const actor = panelActor({ username });
  if (!(await deactivateContactBlock({ waId, note: input.note || null, actor, at: new Date() }))) {
    throw new FunnelError({ funnelCode: "CONTACTO_NO_BLOQUEADO" });
  }
  log.info("Contacto desbloqueado desde el panel", { source: CONTACT_BLOCK_PANEL_SOURCE });
  return getContactTargetDetail({ target });
}
