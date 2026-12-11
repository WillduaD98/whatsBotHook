// "Reagendar" (spec-45), acceso a datos: cambia el día de una visita ya confirmada en una sola escritura condicional
// al día que se leyó (dos cambios al mismo tiempo no se pisan ni avisan dos veces, §12) y deja el cambio en su
// historial (quién y cuándo, sin tocar quién confirmó la primera vez). El aviso al cliente lo manda el flujo.
import { ProspectPanelError } from "../errors/ProspectPanelErrores.js";
import { FunnelLead } from "../models/FunnelLead.js";
import { Prospect } from "../models/Prospect.js";
import { ProspectVisitChange } from "../models/ProspectVisitChange.js";
import { panelActor } from "../mappers/changeActor.mapper.js";
import { FUNNEL_VISIT_SCHEDULED_STAGE } from "../shared/funnel.constants.js";
import { PROSPECT_VISIT_CONFIRMED } from "../shared/prospect.constants.js";
import type { CalendarDay } from "../types/date.types.js";
import type { ProspectLean } from "../types/prospect.types.js";
import type { ConfirmProspectVisitInput, ScheduledVisitCheckInput } from "../types/prospectPanel.types.js";
import { isBeforeTodayInMexico } from "../utils/fecha.js";
import { findProspectByIdOrThrow } from "./prospectPanel.service.js";

/**
 * El día de la cita que tiene hoy, si de verdad está agendada: la solicitud en CITA_CONFIRMADA con su día y la
 * tarjeta en "Cita agendada". Si no (la regresaron, se perdió, ya avanzó o la bloquearon) → 409 CITA_YA_CAMBIO.
 */
async function scheduledVisitDayOrThrow(input: ScheduledVisitCheckInput): Promise<CalendarDay> {
  const { prospect } = input;
  const scheduled = await FunnelLead.exists({ waId: prospect.waId, stage: FUNNEL_VISIT_SCHEDULED_STAGE });
  if (prospect.outcome !== PROSPECT_VISIT_CONFIRMED || !prospect.visitDate || scheduled === null) {
    throw new ProspectPanelError({ prospectPanelCode: "CITA_YA_CAMBIO" });
  }
  return prospect.visitDate;
}

/**
 * "Reagendar": día pasado → 400 DIA_PASADO; no existe → 404; no está agendada → 409 CITA_YA_CAMBIO; el mismo día →
 * 400 MISMO_DIA (sin escribir ni avisar). Cambia el día con una escritura condicional al día leído: si otro lo cambió
 * antes, 409 CITA_YA_CAMBIO. Deja el cambio en su historial y devuelve la solicitud con el día nuevo.
 */
export async function rescheduleProspectVisit(input: ConfirmProspectVisitInput): Promise<ProspectLean> {
  const { id, visitDate, actor, now } = input;
  if (isBeforeTodayInMexico({ day: visitDate, now })) throw new ProspectPanelError({ prospectPanelCode: "DIA_PASADO" });
  const prospect = await findProspectByIdOrThrow({ id });
  const fromDay = await scheduledVisitDayOrThrow({ prospect });
  if (fromDay === visitDate) throw new ProspectPanelError({ prospectPanelCode: "MISMO_DIA" });
  const rescheduled = await Prospect.findOneAndUpdate(
    { _id: prospect._id, outcome: PROSPECT_VISIT_CONFIRMED, visitDate: fromDay },
    { $set: { visitDate } },
    { returnDocument: "after" }
  ).lean<ProspectLean>();
  if (!rescheduled) throw new ProspectPanelError({ prospectPanelCode: "CITA_YA_CAMBIO" });
  await ProspectVisitChange.create({
    waId: prospect.waId,
    prospectId: prospect._id,
    fromDay,
    toDay: visitDate,
    actor: panelActor({ username: actor }),
    at: now
  });
  return rescheduled;
}
