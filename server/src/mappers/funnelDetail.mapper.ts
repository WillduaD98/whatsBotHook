// "Datos del prospecto" de la ficha del embudo (spec-14 A5a): lo que contestó el prospecto como sale al panel, con los
// nombres de su estado y ciudad, el punto de su negocio y si cayó fuera de la ciudad que eligió (spec-28). Aparte, su
// solicitud para confirmar la cita (spec-31): nombre completo, marcas, fotos y comprobante (WD revierte ahí la
// minimización de spec-14; la ficha sigue detrás de login), la marca "Por confirmar" de la tarjeta (spec-36) y lo
// capturado al colocar el crédito (spec-46). Puro, sin BD.
import { FUNNEL_LOST_STAGE, FUNNEL_VISIT_SCHEDULED_STAGE } from "../shared/funnel.constants.js";
import { OUTSIDE_CHOSEN_CITY_FLAG, PROSPECT_AWAITING_CONFIRMATION, PROSPECT_VISIT_CONFIRMED } from "../shared/prospect.constants.js";
import type { FunnelPendingConfirmationDto, FunnelPendingConfirmationInput } from "../types/funnelBoard.types.js";
import type {
  FunnelApplicationDto,
  FunnelApplicationDtoInput,
  FunnelPlacedDto,
  FunnelPlacedDtoInput,
  FunnelProspectAnswersDto,
  FunnelProspectAnswersDtoInput,
  FunnelProspectAnswersLean
} from "../types/funnelDetail.types.js";
import { cityNameOf, stateNameOf } from "./coverageNames.mapper.js";
import { toGeoPointOrNull } from "./geoPoint.mapper.js";
import { toProspectApplicationFields } from "./prospectPanel.mapper.js";

/** Si su ubicación cayó en zona con cobertura pero fuera de la ciudad que eligió (su marca, spec-11). */
function isOutsideChosenCity(input: FunnelProspectAnswersLean): boolean {
  return input.flags?.includes(OUTSIDE_CHOSEN_CITY_FLAG) === true;
}

/** Lo que contestó el prospecto; `null` cada respuesta que todavía no da. */
export function toFunnelProspectAnswersDto(input: FunnelProspectAnswersDtoInput): FunnelProspectAnswersDto {
  const { prospect, names } = input.answers;
  return {
    stateName: stateNameOf({ place: prospect, names }),
    cityName: cityNameOf({ place: prospect, names }),
    hasBusiness: prospect.hasBusiness ?? null,
    businessDescription: prospect.businessDescription ?? null,
    businessAge: prospect.businessAge ?? null,
    isMainActivity: prospect.isMainActivity ?? null,
    openDays: prospect.openDays ?? null,
    amount: prospect.amount ?? null,
    termWeeks: prospect.termWeeks ?? null,
    weeklyPayment: prospect.weeklyPayment ?? null,
    coverageKind: prospect.coverageKind ?? null,
    businessLocation: toGeoPointOrNull({ point: prospect.location }),
    outsideChosenCity: isOutsideChosenCity(prospect)
  };
}

/**
 * La solicitud en la ficha (spec-31): sus campos, armados por su mapper (`toProspectApplicationFields`), si se puede
 * confirmar (solo `POR_CONFIRMAR`) y si se puede reagendar (spec-45: `CITA_CONFIRMADA` y la tarjeta en "Cita
 * agendada", la misma regla que revisa el servidor al reagendar).
 */
export function toFunnelApplicationDto(input: FunnelApplicationDtoInput): FunnelApplicationDto {
  const { application, lastUserInteractionAt, leadStage } = input;
  return {
    ...toProspectApplicationFields({ prospect: application, lastUserInteractionAt }),
    canConfirm: application.outcome === PROSPECT_AWAITING_CONFIRMATION,
    canReschedule: application.outcome === PROSPECT_VISIT_CONFIRMED && leadStage === FUNNEL_VISIT_SCHEDULED_STAGE
  };
}

/**
 * Lo capturado al pasar a Crédito colocado (spec-46), para la línea "Autorizado: $X · Semanal" de la ficha. `null` si
 * no está en el embudo o nunca se colocó (le falta alguno de los dos). Se queda aunque salga de Colocado.
 */
export function toFunnelPlacedDto(input: FunnelPlacedDtoInput): FunnelPlacedDto | null {
  const { placedAmount, placedFrequency } = input.lead ?? {};
  if (typeof placedAmount !== "number" || !placedFrequency) return null;
  return { amount: placedAmount, frequency: placedFrequency };
}

/**
 * La marca "Por confirmar" de la tarjeta (spec-36): solo si su solicitud está `POR_CONFIRMAR` y la tarjeta no está en
 * Perdido, con su último mensaje (ISO) para contar las 24 h; si no, `null`.
 */
export function toPendingConfirmationDto(input: FunnelPendingConfirmationInput): FunnelPendingConfirmationDto | null {
  const { prospect, lead, lastUserInteractionAt } = input.card;
  if (prospect?.outcome !== PROSPECT_AWAITING_CONFIRMATION || lead?.stage === FUNNEL_LOST_STAGE) return null;
  return { lastUserInteractionAt: lastUserInteractionAt ? lastUserInteractionAt.toISOString() : null };
}
