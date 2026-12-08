// Reglas puras del bot de prospectos (spec-11 y spec-12): qué transición de paso vale, qué estados, ciudades y zonas
// ve el prospecto según lo activo en el panel, cómo se clasifica su ubicación, el estimado de su pago semanal y el
// recorte de los textos libres que escribe. Sin BD ni envíos.
import { TASA_SEMANAL_DEFAULT } from "../shared/clienteCredito.constants.js";
import { DISQUALIFYING_OPEN_DAYS, PROSPECT_VISIT_CONFIRMED } from "../shared/prospect.constants.js";
import type { CoverageCircleLean, CoverageCityLean, CoverageStateLean } from "../types/coverage.types.js";
import type { CalendarDay } from "../types/date.types.js";
import type {
  ActiveCoverageInput,
  OpenDaysInput,
  ProspectEstimateInput,
  ProspectFreeTextInput,
  ProspectLocationClassifyInput,
  ProspectLocationOutcome,
  ProspectStep,
  ProspectTransitionInput,
  SelectableCitiesInput
} from "../types/prospect.types.js";
import type { AcceptedFileKindInput, UpcomingVisitInput } from "../types/prospectApplication.types.js";
import type { FileKind } from "../types/upload.types.js";
import { isBeforeTodayInMexico } from "../utils/fecha.js";
import { matchCoverage } from "./coverageClassify.mapper.js";
import { calculateWeeklyPayment } from "./cuota.mapper.js";

/**
 * Transiciones permitidas de cada paso (§16 regla 9): de un paso solo se pasa a los de su lista; cualquier otra es un
 * error. Volver al primer paso (palabra de campaña con el flujo terminado) no es transición: es reiniciar.
 */
const PROSPECT_STEP_TRANSITIONS: Readonly<Record<ProspectStep, readonly ProspectStep[]>> = {
  HAS_BUSINESS: ["BUSINESS_AGE", "DONE"],
  BUSINESS_AGE: ["MAIN_ACTIVITY"],
  MAIN_ACTIVITY: ["STATE", "DONE"],
  STATE: ["CITY", "OTHER_STATE"],
  OTHER_STATE: ["DONE"],
  CITY: ["PRIVACY", "OTHER_CITY"],
  OTHER_CITY: ["DONE"],
  PRIVACY: ["LOCATION", "DONE"],
  LOCATION: ["AMOUNT", "DONE"],
  AMOUNT: ["TERM"],
  TERM: ["RESULT"],
  RESULT: ["AMOUNT", "BUSINESS_DESCRIPTION"],
  BUSINESS_DESCRIPTION: ["OPEN_DAYS"],
  OPEN_DAYS: ["PHOTOS", "DONE"],
  PHOTOS: ["FULL_NAME"],
  FULL_NAME: ["ADDRESS_PROOF"],
  ADDRESS_PROOF: ["AWAITING_VISIT"],
  AWAITING_VISIT: ["DONE"],
  // Reversa explícita de "Cita confirmada" si C2 no salió (spec-12, WD): la escritura además exige CITA_CONFIRMADA y
  // la misma hora de confirmación, así que un DONE de otro desenlace nunca vuelve a esperar visita.
  DONE: ["AWAITING_VISIT"]
};

/** De `from` se puede pasar a `to` (§16 regla 9: transiciones explícitas). */
export function isAllowedProspectTransition(input: ProspectTransitionInput): boolean {
  return PROSPECT_STEP_TRANSITIONS[input.from].includes(input.to);
}

/** Estados que se ofrecen en T5: los activos con al menos una ciudad activa, en el orden en que vienen (alfabético). */
export function selectableStates(input: ActiveCoverageInput): CoverageStateLean[] {
  const { states, cities } = input.coverage;
  const statesWithCity = new Set(cities.map((city) => String(city.stateId)));
  return states.filter((state) => statesWithCity.has(String(state._id)));
}

/** Ciudades que se ofrecen en T6: las activas del estado elegido, en el orden en que vienen (alfabético). */
export function selectableCities(input: SelectableCitiesInput): CoverageCityLean[] {
  const stateId = String(input.stateId);
  return input.coverage.cities.filter((city) => String(city.stateId) === stateId);
}

/** Zonas que cuentan para la ubicación: las activas cuya ciudad y cuyo estado también están activos (spec-11). */
export function effectiveCircles(input: ActiveCoverageInput): CoverageCircleLean[] {
  const { states, cities, circles } = input.coverage;
  const activeStateIds = new Set(states.map((state) => String(state._id)));
  const effectiveCityIds = new Set(
    cities.filter((city) => activeStateIds.has(String(city.stateId))).map((city) => String(city._id))
  );
  return circles.filter((circle) => effectiveCityIds.has(String(circle.cityId)));
}

/**
 * Clasifica la ubicación del prospecto con `matchCoverage` (spec-10) contra las zonas efectivas. Queda fuera de la
 * ciudad elegida si ninguna de las zonas que la contienen es de esa ciudad (Arquitecto, spec-11).
 */
export function classifyProspectLocation(input: ProspectLocationClassifyInput): ProspectLocationOutcome {
  const match = matchCoverage({ location: input.location, circles: effectiveCircles({ coverage: input.coverage }) });
  const chosenCityId = String(input.cityId);
  const inChosenCity = match.containing.some((circle) => String(circle.cityId) === chosenCityId);
  return { kind: match.kind, matchedCircleId: match.matched?._id ?? null, outsideChosenCity: !inChosenCity };
}

/** Pago semanal estimado: el mismo cálculo y la misma tasa que la renovación (sin duplicar la fórmula). */
export function estimateWeeklyPayment(input: ProspectEstimateInput): number {
  return calculateWeeklyPayment({ amount: input.amount, termWeeks: input.termWeeks, weeklyRate: TASA_SEMANAL_DEFAULT });
}

/**
 * Día de la visita confirmada si sigue vigente: hasta el día de la visita inclusive, en México (Arquitecto, spec-12).
 * `null` si no tiene visita confirmada o ya pasó (entonces una palabra de campaña empieza una solicitud nueva).
 */
export function upcomingVisitDay(input: UpcomingVisitInput): CalendarDay | null {
  const { prospect, now } = input;
  const { outcome, visitDate } = prospect;
  if (outcome !== PROSPECT_VISIT_CONFIRMED || !visitDate) return null;
  return isBeforeTodayInMexico({ day: visitDate, now }) ? null : visitDate;
}

/** Los días que eligió descartan al prospecto: abre pocos días (solo fines de semana o ninguna de la lista, spec-20). */
export function isDisqualifyingOpenDays(input: OpenDaysInput): boolean {
  return DISQUALIFYING_OPEN_DAYS.some((days) => days === input.openDays);
}

/** El tipo real del archivo si es uno de los que acepta el paso (fotos: imagen; comprobante: imagen o PDF), o `null`. */
export function acceptedFileKind<TKind extends FileKind>(input: AcceptedFileKindInput<TKind>): TKind | null {
  return input.accepted.find((kind) => kind === input.kind) ?? null;
}

/**
 * Texto libre que escribió el prospecto ("Otro estado/Otra ciudad", qué vende, su nombre), sin espacios de las
 * orillas y recortado a su tope en silencio.
 */
export function toProspectFreeText(input: ProspectFreeTextInput): string {
  return input.text.trim().slice(0, input.maxLength);
}
