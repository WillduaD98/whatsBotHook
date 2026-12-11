// "Reagendar" desde el panel (spec-45): cambia el día de la visita (400/404/409 como `rescheduleProspectVisit`) y,
// solo si el cambio ganó, le manda al cliente el aviso con el día nuevo. El aviso siempre se intenta, aunque hayan
// pasado 24 h desde su último mensaje (criterio de WD en spec-44); el día nuevo se queda aunque el aviso no salga, y
// el panel ve cómo le fue (`notice`). La etapa del embudo no cambia: sigue en "Cita agendada".
import { buildVisitRescheduledText } from "../mappers/prospectApplicationMessages.mapper.js";
import { sendPanelNotice } from "../services/panelNotice.service.js";
import { rescheduleProspectVisit } from "../services/prospectVisitReschedule.service.js";
import type { ConfirmProspectVisitInput, VisitWithNotice } from "../types/prospectPanel.types.js";
import { formatSpanishDay } from "../utils/fecha.js";

/** Reagenda y avisa: devuelve la solicitud con el día nuevo y el resultado del aviso. */
export async function rescheduleProspectVisitAndNotify(input: ConfirmProspectVisitInput): Promise<VisitWithNotice> {
  const prospect = await rescheduleProspectVisit(input);
  const text = buildVisitRescheduledText({ visitDayText: formatSpanishDay({ day: input.visitDate }) });
  const notice = await sendPanelNotice({ waId: prospect.waId, text });
  return { prospect, notice };
}
