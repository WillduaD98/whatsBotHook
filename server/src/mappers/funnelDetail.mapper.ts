// "Datos del prospecto" de la ficha del embudo (spec-14 A5a): lo que contestó el prospecto como sale al panel, con los
// nombres de su estado y ciudad, el punto de su negocio y si cayó fuera de la ciudad que eligió (spec-28). Solo los
// campos aprobados (§18/§23): ni nombre completo, ni fotos, ni comprobante, ni las demás marcas internas. Puro, sin BD.
import { OUTSIDE_CHOSEN_CITY_FLAG } from "../shared/prospect.constants.js";
import type {
  FunnelProspectAnswersDto,
  FunnelProspectAnswersDtoInput,
  FunnelProspectAnswersLean
} from "../types/funnelDetail.types.js";
import { cityNameOf, stateNameOf } from "./coverageNames.mapper.js";
import { toGeoPointOrNull } from "./geoPoint.mapper.js";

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
