// Reglas duras de la renovación (puras, sin BD): el monto nunca pasa del límite y el plazo siempre es uno de los
// autorizados del cliente. Se aplican al capturar y otra vez justo antes de agendar. También lee y arma
// `slots.renovacion` con sus llaves de BD, y saca la solicitud guardada de una cita (spec-55 E3c).
import { renewalSlotsLeanSchema } from "../schemas/renewalSlots.schema.js";
import { RENEWAL_SLOT_KEY, RENEWAL_TERM_OPTION_PREFIX } from "../shared/renovacion.constants.js";
import type { PlazoSemanas } from "../types/clienteCredito.types.js";
import type {
  AmountValidationInput,
  AmountValidationOutcome,
  ClientTermsInput,
  RenewalAppointmentRefInput,
  RenewalAuthorizationInput,
  RenewalRequest,
  RenewalRequestBuildInput,
  RenewalSlots,
  RenewalSlotsLean,
  RenewalSlotsReadInput,
  RenewalSlotsWriteInput,
  TermOptionInput
} from "../types/renovacion.types.js";
import { parseMonto } from "../utils/money.js";
import { isPlazoSemanas } from "./clienteCredito.mapper.js";
import { calculateWeeklyPayment } from "./cuota.mapper.js";

/** Plazos del cliente que también son plazos permitidos, sin repetidos y en orden (lo que se le muestra en la lista). */
export function clientTerms(input: ClientTermsInput): PlazoSemanas[] {
  return [...new Set(input.client.plazos.filter(isPlazoSemanas))].sort((a, b) => a - b);
}

/** Hay algo que ofrecer solo con límite > 0 y al menos un plazo; si no, aplica el flujo de NO RENOVACIÓN. */
export function isRenewalAuthorized(input: RenewalAuthorizationInput): boolean {
  return input.client.limite > 0 && clientTerms({ client: input.client }).length > 0;
}

/** Monto escrito por el cliente ("8000", "8,000" o "$8,000"): número > 0 y ≤ su límite. */
export function validateAmount(input: AmountValidationInput): AmountValidationOutcome {
  const amount = parseMonto(input.rawAmount);
  if (amount === null || amount <= 0) return { ok: false, reason: "NOT_A_NUMBER" };
  if (amount > input.limit) return { ok: false, reason: "ABOVE_LIMIT" };
  return { ok: true, amount };
}

/** Plazo de la opción tocada en la lista; `null` si el id no es de la lista o el plazo no es del cliente. */
export function termFromOption(input: TermOptionInput): PlazoSemanas | null {
  const { optionId, client } = input;
  if (!optionId?.startsWith(RENEWAL_TERM_OPTION_PREFIX)) return null;
  const term = Number(optionId.slice(RENEWAL_TERM_OPTION_PREFIX.length));
  return clientTerms({ client }).find((allowed) => allowed === term) ?? null;
}

/**
 * GUARDRAIL: revalida lo guardado en la conversación contra el perfil actual y recalcula la cuota con la tasa de BD.
 * `null` = algo no cuadra (no hay monto/plazo, el límite bajó, el plazo ya no es suyo) → no se agenda.
 */
export function buildRenewalRequest(input: RenewalRequestBuildInput): RenewalRequest | null {
  const { slots, client } = input;
  const { amount, termWeeks } = slots;
  if (amount === undefined || termWeeks === undefined) return null;
  if (amount <= 0 || amount > client.limite) return null;
  if (!clientTerms({ client }).includes(termWeeks)) return null;
  const weeklyPayment = calculateWeeklyPayment({ amount, termWeeks, weeklyRate: client.tasaSemanal });
  return { amount, termWeeks, weeklyPayment };
}

/**
 * Lee `slots.renovacion` sin confiar en su forma (es un objeto libre en BD) con `renewalSlotsLeanSchema`: solo toma
 * los valores válidos, campo por campo; si no es un objeto, no hay nada guardado.
 */
export function readRenewalSlots(input: RenewalSlotsReadInput): RenewalSlots {
  const parsed = renewalSlotsLeanSchema.safeParse(input.slots?.[RENEWAL_SLOT_KEY]);
  if (!parsed.success) return {};
  const { monto, plazoSemanas, citaId } = parsed.data;
  return {
    ...(monto !== undefined && { amount: monto }),
    ...(plazoSemanas !== undefined && { termWeeks: plazoSemanas }),
    ...(citaId !== undefined && { appointmentId: citaId })
  };
}

/** Monto, plazo y cita con las llaves con que se guardan en `slots.renovacion` (las de siempre, más `citaId`). */
export function toRenewalSlotsLean(input: RenewalSlotsWriteInput): RenewalSlotsLean {
  const { amount, termWeeks, appointmentId } = input.slots;
  return {
    ...(amount !== undefined && { monto: amount }),
    ...(termWeeks !== undefined && { plazoSemanas: termWeeks }),
    ...(appointmentId !== undefined && { citaId: appointmentId })
  };
}

/**
 * La solicitud tal como quedó guardada en una cita (spec-55 E3c): monto, plazo y cuota de BD, sin recalcular. `null`
 * si el plazo guardado no es uno de los plazos (no debería pasar: el modelo lo restringe).
 */
export function requestOfAppointment(input: RenewalAppointmentRefInput): RenewalRequest | null {
  const { monto, plazoSemanas, cuotaSemanal } = input.appointment;
  if (!isPlazoSemanas(plazoSemanas)) return null;
  return { amount: monto, termWeeks: plazoSemanas, weeklyPayment: cuotaSemanal };
}
