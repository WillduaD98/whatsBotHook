// Aviso automático por WhatsApp de un cambio hecho en el panel: "No cumplió condiciones" al mover a Perdido (spec-44)
// y "Reagendar" (spec-45). El aviso va después del cambio (la escritura condicional de siempre) y siempre como texto
// libre (WD, sin plantilla), aunque hayan pasado 24 h desde su último mensaje (la ventana solo decide el `reason`).
// Se guarda como mensaje saliente con su estado de entrega (spec-40) o como "failed" si Meta lo rechaza. Excepción a
// §9 escrita en spec-44: un envío sin respuesta de Meta (timeout, red) no sale como 500, porque el cambio ya se
// guardó; queda `NOT_SENT` y el detalle en el log, sin PII (§22). Solo cubre el envío: un error de la BD sube (500).
import { isFreeTextWindowOpen } from "../mappers/prospectPanel.mapper.js";
import { FUNNEL_LOST_STAGE, FUNNEL_NOT_ELIGIBLE_REASON } from "../shared/funnel.constants.js";
import { NOT_ELIGIBLE_TEXT } from "../shared/prospectMessages.constants.js";
import type { FunnelPanelMoveInput } from "../types/funnel.types.js";
import type { SentOrRejectedOutcome } from "../types/metaSendError.types.js";
import type { PanelNotice, PanelNoticeAttemptInput, PanelNoticeSendInput } from "../types/panelNotice.types.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { markPanelReply } from "./attention.service.js";
import { saveOutgoingMessage } from "./context.service.js";
import { moveFunnelStageByPanel } from "./funnel.service.js";
import { sendRecordingRejection } from "./metaSendRejection.service.js";
import { findLastUserInteraction } from "./prospectPanel.service.js";
import { markTeamMessage } from "./teamActivity.service.js";
import { sendText } from "./whatsappMessage.service.js";

const log = createLogger("panel-notice");

/** "Mover sin avisar". */
const SKIPPED_NOTICE: PanelNotice = { status: "SKIPPED", reason: null, metaCode: null, metaTitle: null };

/** Sin respuesta de Meta (timeout, red): el cambio ya se hizo; el panel sugiere escribirle desde el chat. */
const SEND_FAILED_NOTICE: PanelNotice = { status: "NOT_SENT", reason: "SEND_FAILED", metaCode: null, metaTitle: null };

/** Salió (C2 de "Cita confirmada", que se manda por su propio camino). */
export const SENT_NOTICE: PanelNotice = { status: "SENT", reason: null, metaCode: null, metaTitle: null };

/**
 * El envío con el rechazo de Meta registrado (spec-40). Sin respuesta de Meta devuelve `null` y lo deja en el log solo
 * con el error saneado: es la excepción a §9 de este aviso, y cubre solo el envío (un error de la BD sube, 500).
 */
async function sendNoticeOrNull(input: PanelNoticeAttemptInput): Promise<SentOrRejectedOutcome | null> {
  const { record } = input;
  const sent = await sendRecordingRejection({ send: () => sendText({ to: record.waId, text: record.text }), record });
  if (sent.kind !== "UNANSWERED") return sent;
  log.warn("No se pudo mandar el aviso del panel; el cambio ya se hizo", { error: toSafeErrorFields(sent.error) });
  return null;
}

/**
 * Manda el aviso como texto libre (no es plantilla: no cuenta en el tope de 3 plantillas por hora, spec-48). Si Meta
 * lo acepta, se guarda en el chat con el id de Meta (su estado llega por el webhook, spec-40) con los mismos efectos
 * que un texto del panel (respuesta y actividad del equipo); si lo rechaza, ya quedó "failed". Con la ventana
 * cerrada, Meta puede aceptarlo y marcarlo "failed" después (131047).
 */
export async function sendPanelNotice(input: PanelNoticeSendInput): Promise<PanelNotice> {
  const { waId, text } = input;
  const now = new Date();
  const windowOpen = isFreeTextWindowOpen({ lastUserInteractionAt: await findLastUserInteraction({ waId }), now });
  const record = { waId, text };
  const sent = await sendNoticeOrNull({ record });
  if (!sent) return SEND_FAILED_NOTICE;
  if (sent.kind === "REJECTED") {
    const { code, title } = sent.rejection.deliveryError;
    return { status: "NOT_SENT", reason: "META_REJECTED", metaCode: code, metaTitle: title };
  }
  await Promise.all([
    saveOutgoingMessage({ ...record, ...(sent.messageId ? { messageId: sent.messageId } : {}) }),
    markPanelReply({ waId, now }),
    markTeamMessage({ waId, now })
  ]);
  return { status: "SENT", reason: windowOpen ? null : "WINDOW_CLOSED", metaCode: null, metaTitle: null };
}

/**
 * "Mover a…" con el aviso: mueve (los mismos 4xx de siempre) y, solo si es a Perdido por "No cumplió condiciones",
 * avisa si `notify` (si no, `SKIPPED`). Otro movimiento → `null`. Un doble clic no avisa dos veces: el segundo
 * movimiento pierde la escritura condicional (409) antes de llegar al aviso.
 */
export async function moveFunnelLeadWithNotice(input: FunnelPanelMoveInput): Promise<PanelNotice | null> {
  const { notify, ...move } = input;
  const waId = await moveFunnelStageByPanel(move);
  if (move.to !== FUNNEL_LOST_STAGE || move.lostReason !== FUNNEL_NOT_ELIGIBLE_REASON) return null;
  return notify ? sendPanelNotice({ waId, text: NOT_ELIGIBLE_TEXT }) : SKIPPED_NOTICE;
}
