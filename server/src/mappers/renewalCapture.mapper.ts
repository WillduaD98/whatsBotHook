// Captura del crédito nuevo al marcar "Renovado" (spec-55 E3b), la parte pura: el NumeroCredito que escribió el
// operador, la cuota y el primer pago (los mismos para la cotización y para la captura), la query de la cotización y
// los documentos del crédito y la cartera nuevos. Sin BD.
import { PilotoError } from "../errors/PilotoErrores.js";
import { appointmentParamsSchema, renewalQuoteQuerySchema } from "../schemas/renovacionCita.schema.js";
import type { ClientNumber, CreditNumber } from "../types/creditNumber.types.js";
import type {
  CapturedCreditDocument,
  CapturedCreditInput,
  CapturedPaymentDocument,
  CapturedPaymentInput,
  ClientTermsFitInput,
  RenewalClientNumberInput,
  RenewalQuote,
  RenewalQuoteInput,
  RenewalQuoteRequest,
  RenewalQuoteRequestInput
} from "../types/renewalCapture.types.js";
import type { TextInput } from "../types/text.types.js";
import { isWeekendInMexico, nextWeeklyDueDay } from "../utils/fecha.js";
import { round2 } from "../utils/money.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { isValidCreditNumber } from "./credit.mapper.js";
import { calculateWeeklyPayment } from "./cuota.mapper.js";
import { clientTerms } from "./renovacion.mapper.js";

/**
 * El NumeroCredito nuevo que escribió el operador: solo dígitos y de 4 a 10, la misma regla del CSV. Si trae otra cosa
 * (letras, espacios, guiones) o no cumple el largo → 400 NUMERO_CREDITO_INVALIDO, con el texto aprobado.
 */
export function toCapturedCreditNumber(input: TextInput): CreditNumber {
  const numeroCredito = normalizeCreditNumber(input);
  if (numeroCredito !== input.text || !isValidCreditNumber({ numeroCredito })) {
    throw new PilotoError({ pilotoCode: "NUMERO_CREDITO_INVALIDO" });
  }
  return numeroCredito;
}

/**
 * Cuota semanal y primer pago del crédito nuevo (la cotización y la captura usan esta misma función): la cuota con la
 * tasa de la cita (`calculateWeeklyPayment`) y el primer pago = desembolso + 7 días, recorrido si cae en festivo
 * (`nextWeeklyDueDay`, la regla de los pagos siguientes). Un desembolso en sábado o domingo → 400
 * DESEMBOLSO_FIN_DE_SEMANA; un festivo entre semana sí entra (WD, spec-55 E3b).
 */
export function renewalQuoteOf(input: RenewalQuoteInput): RenewalQuote {
  const { amount, termWeeks, disbursementDay } = input.terms;
  if (isWeekendInMexico({ day: disbursementDay })) throw new PilotoError({ pilotoCode: "DESEMBOLSO_FIN_DE_SEMANA" });
  const weeklyPayment = calculateWeeklyPayment({ amount, termWeeks, weeklyRate: input.weeklyRate });
  return { weeklyPayment, firstPaymentDay: nextWeeklyDueDay({ day: disbursementDay }).dueDay };
}

/**
 * Lo capturado contra el perfil del cliente (WD, spec-55 E3b): el monto no pasa de su límite (si no → 400
 * MONTO_FUERA_DE_LIMITE) y el plazo es uno de los asignados, con la misma lectura que usa el bot (`clientTerms`; si no
 * → 400 PLAZO_NO_PERMITIDO). Que el monto sea mayor que 0 lo revisa Zod.
 */
export function requireWithinClientTerms(input: ClientTermsFitInput): void {
  const { client, terms } = input;
  if (terms.amount > client.limite) throw new PilotoError({ pilotoCode: "MONTO_FUERA_DE_LIMITE" });
  if (!clientTerms({ client }).includes(terms.termWeeks)) throw new PilotoError({ pilotoCode: "PLAZO_NO_PERMITIDO" });
}

/** La cotización que pide el panel: el id de la ruta y la query (algo mal formado → 400 DATOS_INVALIDOS). */
export function toRenewalQuoteRequest(input: RenewalQuoteRequestInput): RenewalQuoteRequest {
  const params = appointmentParamsSchema.safeParse(input.params);
  const query = renewalQuoteQuerySchema.safeParse(input.query);
  if (!params.success || !query.success) throw new PilotoError({ pilotoCode: "DATOS_INVALIDOS" });
  return { id: params.data.id, terms: query.data };
}

/**
 * El NumeroCliente de los dos créditos de la renovación (spec-55 E3b, H1): el del viejo; si el viejo todavía no tiene,
 * su propio NumeroCredito pasa a ser el número de cliente (como en el cambio de número con cn = cv, spec-56 E1b), para
 * que el viejo y el nuevo queden ligados al mismo cliente.
 */
export function clientNumberOfRenewal(input: RenewalClientNumberInput): ClientNumber {
  return input.oldCredit.numeroCliente || input.oldCredit.numeroCredito;
}

/** El crédito nuevo: nombre, CLABE, referencia y WhatsApp del viejo (se conservan), su NumeroCliente, su número y activo. */
export function toCapturedCreditDocument(input: CapturedCreditInput): CapturedCreditDocument {
  return { ...input.oldCredit, numeroCliente: input.clientNumber, numeroCredito: input.creditNumber, activo: true };
}

/**
 * La cartera nueva, como un pago recién cargado por el CSV (spec-55 E3b, borde 8): el primer pago programado y límite
 * el mismo día, por la cuota, y la base de su avance: 0 pagos de plazo y saldo = cuota × plazo.
 */
export function toCapturedPaymentDocument(input: CapturedPaymentInput): CapturedPaymentDocument {
  const { creditNumber, terms, quote, now } = input;
  const day = quote.firstPaymentDay;
  return {
    numeroCredito: creditNumber,
    scheduledDay: day,
    dueDay: day,
    originalAmount: quote.weeklyPayment,
    progressBase: { totalPayments: terms.termWeeks, paymentsMade: 0, balance: round2(quote.weeklyPayment * terms.termWeeks), loadedAt: now }
  };
}
