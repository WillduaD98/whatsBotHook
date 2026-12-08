// "Datos del prospecto" de la ficha del embudo (spec-14 A5a): lo que contestó el prospecto como sale al panel, con los
// nombres de su estado y ciudad. Solo los campos aprobados (§18/§23): ni nombre completo, ni ubicación, ni fotos, ni
// comprobante, ni marcas internas. Puro, sin BD.
import type { FunnelProspectAnswersDto, FunnelProspectAnswersDtoInput } from "../types/funnelDetail.types.js";
import { cityNameOf, stateNameOf } from "./coverageNames.mapper.js";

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
    coverageKind: prospect.coverageKind ?? null
  };
}
