// "Cita confirmada" desde el panel (spec-12): confirma la visita, le manda C2 al prospecto y solo entonces lo pasa a
// CITA_AGENDADA en el embudo (spec-14) y suelta su conversación del flujo de prospectos. Si C2 no sale (Meta caído,
// timeout), la confirmación se deshace (la solicitud vuelve a POR_CONFIRMAR y a la lista) y sale 502
// PROSPECT_NOTIFY_FAILED para que el equipo reintente. Si la reversa no se puede hacer, sube el error original (500):
// el panel no debe decir "sigue pendiente" sin que sea cierto. Riesgo aceptado por WD: si Meta sí entregó pero la
// respuesta no llegó, el reintento manda C2 dos veces. El panel recibe `notice` como en "Reagendar" (spec-48). Sin
// PII en logs.
import { ProspectNotifyFailedError } from "../errors/ProspectPanelErrores.js";
import { buildVisitConfirmedText } from "../mappers/prospectApplicationMessages.mapper.js";
import { moveFunnelStageByBotSafely } from "../services/funnel.service.js";
import { SENT_NOTICE } from "../services/panelNotice.service.js";
import { confirmProspectVisit, releaseProspectConversation, revertConfirmedVisit } from "../services/prospectPanel.service.js";
import { FUNNEL_VISIT_SCHEDULED_STAGE } from "../shared/funnel.constants.js";
import type {
  ConfirmProspectVisitInput,
  RevertConfirmedVisitInput,
  VisitConfirmedSendInput,
  VisitWithNotice
} from "../types/prospectPanel.types.js";
import { formatSpanishDay } from "../utils/fecha.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";
import { sendTextAndLog } from "./_shared.js";

const log = createLogger("prospect-visit-confirmation");

/** Deshace la confirmación; `false` si no volvió a pendiente o si la reversa misma falló (se loguea, no se lanza). */
async function revertedToPending(input: RevertConfirmedVisitInput): Promise<boolean> {
  try {
    return await revertConfirmedVisit(input);
  } catch (revertError: unknown) {
    log.error("No se pudo deshacer la confirmación tras fallar C2", { error: toSafeErrorFields(revertError) });
    return false;
  }
}

/**
 * Manda C2. Si falla: con la confirmación ya deshecha → 502 `ProspectNotifyFailedError`; si no se pudo deshacer → el
 * error original tal cual (500). El error de Meta se loguea con campos seguros (§22).
 */
async function sendVisitConfirmedOrRevert(input: VisitConfirmedSendInput): Promise<void> {
  const { prospect, visitDate, confirmedAt } = input;
  try {
    const text = buildVisitConfirmedText({ visitDayText: formatSpanishDay({ day: visitDate }) });
    await sendTextAndLog({ waId: prospect.waId, text });
  } catch (error: unknown) {
    log.error("C2 no salió al confirmar la visita", { error: toSafeErrorFields(error) });
    if (!(await revertedToPending({ prospectId: prospect._id, confirmedAt }))) throw error;
    throw new ProspectNotifyFailedError();
  }
}

/**
 * Confirma la visita (400/404/409 como `confirmProspectVisit`), manda C2, en el embudo la pasa a CITA_AGENDADA a
 * nombre de quien confirmó (solo después de C2: si C2 falla y se deshace, la etapa nunca cambió; spec-14) y suelta la
 * conversación del flujo de prospectos. Devuelve la solicitud confirmada y el aviso (`SENT`: si C2 no sale, no se
 * llega aquí). C2 es texto, no plantilla: no cuenta en el tope de 3 plantillas por hora (spec-48). Si soltar la
 * conversación falla, sube como 500 (la cita ya quedó).
 */
export async function confirmProspectVisitAndNotify(input: ConfirmProspectVisitInput): Promise<VisitWithNotice> {
  const prospect = await confirmProspectVisit(input);
  await sendVisitConfirmedOrRevert({ prospect, visitDate: input.visitDate, confirmedAt: input.now });
  await moveFunnelStageByBotSafely({
    waId: prospect.waId,
    to: FUNNEL_VISIT_SCHEDULED_STAGE,
    actor: { kind: "PANEL", username: input.actor }
  });
  await releaseProspectConversation({ waId: prospect.waId });
  return { prospect, notice: SENT_NOTICE };
}
