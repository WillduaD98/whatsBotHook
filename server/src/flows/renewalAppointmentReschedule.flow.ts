// "Reagendar" una cita de renovación desde el panel (spec-55 E3c): cambia el día (400/404/409 como
// `rescheduleRenewalAppointment`) y, solo si el cambio ganó, le manda al cliente el aviso con el día nuevo. Como en
// las visitas (spec-45), el aviso siempre se intenta aunque hayan pasado 24 h; el día nuevo se queda aunque el aviso no
// salga, y el panel ve cómo le fue (`notice`).
import { buildAppointmentRescheduledText } from "../mappers/renovacionMensajes.mapper.js";
import { sendPanelNotice } from "../services/panelNotice.service.js";
import { rescheduleRenewalAppointment } from "../services/renewalAppointmentReschedule.service.js";
import { toPanelAppointment } from "../services/renovacionCita.service.js";
import type { AppointmentDateChangeInput, RenewalAppointmentWithNotice } from "../types/renovacion.types.js";
import { formatSpanishDay } from "../utils/fecha.js";

/** Reagenda y avisa: devuelve la cita como la ve el panel y el resultado del aviso. */
export async function rescheduleRenewalAppointmentAndNotify(input: AppointmentDateChangeInput): Promise<RenewalAppointmentWithNotice> {
  const after = await rescheduleRenewalAppointment(input);
  const text = buildAppointmentRescheduledText({ dayText: formatSpanishDay({ day: input.day }) });
  const [appointment, notice] = await Promise.all([
    toPanelAppointment({ appointment: after }),
    sendPanelNotice({ waId: after.waId, text })
  ]);
  return { appointment, notice };
}
