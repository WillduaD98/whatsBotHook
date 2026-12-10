// "Datos del prospecto" de la ficha del embudo (spec-14 A5a): lo que contestó el prospecto como sale al panel, con los
// nombres de su estado y ciudad, el punto de su negocio y si cayó fuera de la ciudad que eligió (spec-28). Aparte, su
// solicitud para confirmar la cita (spec-31): nombre completo, marcas, fotos y comprobante (WD revierte ahí la
// minimización de spec-14; la ficha sigue detrás de login), y la marca "Por confirmar" de la tarjeta (spec-36). Puro,
// sin BD.
import { FUNNEL_LOST_STAGE } from "../shared/funnel.constants.js";
import { OUTSIDE_CHOSEN_CITY_FLAG, PROSPECT_AWAITING_CONFIRMATION } from "../shared/prospect.constants.js";
import type { FunnelPendingConfirmationDto, FunnelPendingConfirmationInput } from "../types/funnelBoard.types.js";
import type {
  FunnelApplicationDto,
  FunnelApplicationDtoInput,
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
 * La solicitud en la ficha (spec-31): sus campos, armados por su mapper (`toProspectApplicationFields`), y si se puede
 * confirmar (solo `POR_CONFIRMAR`).
 */
export function toFunnelApplicationDto(input: FunnelApplicationDtoInput): FunnelApplicationDto {
  const { application, lastUserInteractionAt } = input;
  return {
    ...toProspectApplicationFields({ prospect: application, lastUserInteractionAt }),
    canConfirm: application.outcome === PROSPECT_AWAITING_CONFIRMATION
  };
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
