// Captura del crédito nuevo al marcar "Renovado" por primera vez (spec-55 E3b) y su cotización. La captura revisa el
// NumeroCredito nuevo (formato y que esté libre, con la regla del CSV de E1), calcula cuota y primer pago y escribe en
// UNA transacción: la cita (estado, marca, crédito capturado y lo desembolsado), el crédito nuevo, su cartera, el
// perfil del piloto (+1/+1 y apunta al nuevo) y el crédito viejo en `activo: false`. Si la cita ya estaba aplicada
// (doble clic), no escribe nada. Logs sin PII ni números (§22).
import { PilotoError } from "../errors/PilotoErrores.js";
import { isNewNumberTaken } from "../mappers/clientNumber.mapper.js";
import {
  clientNumberOfRenewal,
  renewalQuoteOf,
  requireWithinClientTerms,
  toCapturedCreditDocument,
  toCapturedCreditNumber,
  toCapturedPaymentDocument
} from "../mappers/renewalCapture.mapper.js";
import { PROFILE_CHANGE_BY_EFFECT } from "../mappers/renovacionCita.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { RenewalAppointment } from "../models/RenovacionCita.js";
import { RENEWAL_APPOINTMENT_STATUS } from "../shared/renovacion.constants.js";
import type { TransactionSessionInput } from "../types/mongoTransaction.types.js";
import type {
  ClientTermsCheckInput,
  FreeCreditNumberInput,
  OldCreditLean,
  OldCreditLookupInput,
  RenewalCaptureInput,
  RenewalCaptureWrite,
  RenewalQuote,
  RenewalQuoteRequest
} from "../types/renewalCapture.types.js";
import type { RenewalAppointmentLean } from "../types/renovacion.types.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { runInTransaction } from "../utils/mongoTransaction.js";
import { activeClienteFilter, findClienteCreditoByWaId } from "./clienteCredito.service.js";
import { readExistingNumbers } from "./clientNumberPreview.service.js";
import { findAppointmentOrThrow } from "./renovacionCita.service.js";

/**
 * Monto y plazo capturados contra el perfil ACTIVO del teléfono de la cita (la misma lectura del piloto): sin perfil →
 * 409 SIN_PERFIL_PILOTO; monto sobre el límite o plazo que no es suyo → 400.
 */
async function checkClientTerms(input: ClientTermsCheckInput): Promise<void> {
  const client = await findClienteCreditoByWaId({ waId: input.waId });
  if (!client) throw new PilotoError({ pilotoCode: "SIN_PERFIL_PILOTO" });
  requireWithinClientTerms({ client, terms: input.terms });
}

/** El crédito de la cita (el viejo), activo o no; si no existe en Créditos → 404 CREDITO_NO_ENCONTRADO. */
async function readOldCredit(input: OldCreditLookupInput): Promise<OldCreditLean> {
  const credit = await Credit.findOne(
    { numeroCredito: input.numeroCredito },
    { _id: 0, numeroCredito: 1, numeroCliente: 1, nombre: 1, clabe: 1, referencia: 1, waId: 1 }
  ).lean<OldCreditLean>();
  if (!credit) throw new PilotoError({ pilotoCode: "CREDITO_NO_ENCONTRADO" });
  return credit;
}

/**
 * El NumeroCredito nuevo no puede existir en ningún lado (la misma regla del CSV, spec-56 E1): ni como número de
 * crédito, ni como número de cliente de alguien más, ni en una cartera sin su crédito. Devuelve si está libre.
 */
async function isCreditNumberFree(input: FreeCreditNumberInput): Promise<boolean> {
  const { creditNumber, oldCredit } = input;
  if (creditNumber === oldCredit.numeroCredito) return false;
  const clientNumber = clientNumberOfRenewal({ oldCredit });
  const existing = await readExistingNumbers({ rows: [{ numeroCliente: clientNumber, numeroCredito: creditNumber }] });
  return !isNewNumberTaken({ clientNumber, creditNumber, existing });
}

/**
 * Si el número ya está ocupado: o es porque otro clic acaba de capturar ESTE mismo crédito en esta cita (doble clic
 * simultáneo → se responde la cita como quedó, sin error nuevo), o es de alguien más → 409 NUMERO_CREDITO_EXISTE.
 */
async function sameCaptureOrThrow(input: FreeCreditNumberInput & RenewalCaptureInput): Promise<RenewalAppointmentLean> {
  const latest = await findAppointmentOrThrow({ id: input.appointment._id.toString() });
  if (latest.renewalApplied === true && latest.capturedCreditNumber === input.creditNumber) return latest;
  throw new PilotoError({ pilotoCode: "NUMERO_CREDITO_EXISTE" });
}

/**
 * La cita pasa a "Renovado" con su marca, el crédito capturado y lo que se desembolsó (monto, plazo, cuota), solo si
 * todavía no estaba aplicada. Devuelve si la marcó (si no: otro clic ya la capturó, y no se escribe nada más).
 */
async function markAppointmentCaptured(input: RenewalCaptureWrite & TransactionSessionInput): Promise<boolean> {
  const { appointment, creditNumber, terms, quote, session } = input;
  const updated = await RenewalAppointment.findOneAndUpdate(
    { _id: appointment._id, renewalApplied: { $ne: true } },
    {
      $set: {
        status: RENEWAL_APPOINTMENT_STATUS.RENEWED,
        renewalApplied: true,
        capturedCreditNumber: creditNumber,
        monto: terms.amount,
        plazoSemanas: terms.termWeeks,
        cuotaSemanal: quote.weeklyPayment
      }
    },
    { session }
  ).lean<RenewalAppointmentLean>();
  return updated !== null;
}

/**
 * El perfil del piloto ACTIVO del teléfono: +1 renovación, +1 nivel, apunta al crédito nuevo y, si aún no lo tenía,
 * recibe el NumeroCliente de la renovación (así la racha lo encuentra por la persona, spec-55 E3b H1). Sin él → 409 y
 * se deshace todo.
 */
async function moveProfileToNewCredit(input: RenewalCaptureWrite & TransactionSessionInput): Promise<void> {
  const { appointment, clientNumber, creditNumber, session } = input;
  const profileChange = {
    ...PROFILE_CHANGE_BY_EFFECT.APPLY,
    numeroCredito: { $literal: creditNumber },
    numeroCliente: { $ifNull: ["$numeroCliente", { $literal: clientNumber }] }
  };
  const result = await ClienteCredito.updateOne(activeClienteFilter({ waId: appointment.waId }), [{ $set: profileChange }], {
    updatePipeline: true,
    session
  });
  if (result.matchedCount !== 1) throw new PilotoError({ pilotoCode: "SIN_PERFIL_PILOTO" });
}

/**
 * El crédito viejo sale de la Cartera y de Créditos (`activo: false`) con el NumeroCliente de la renovación (el suyo,
 * o su propio número si no tenía, spec-55 E3b H1); si no está, se deshace todo (falla nuestra).
 */
async function deactivateOldCredit(input: RenewalCaptureWrite & TransactionSessionInput): Promise<void> {
  const { oldCredit, clientNumber, session } = input;
  const result = await Credit.updateOne(
    { numeroCredito: oldCredit.numeroCredito },
    { $set: { activo: false, numeroCliente: clientNumber } },
    { session }
  );
  if (result.matchedCount !== 1) throw new Error("El crédito viejo ya no está; no se capturó la renovación");
}

/** Las escrituras de la captura, en orden y con la misma sesión. Si la cita ya estaba aplicada, ninguna más. */
async function writeCapture(input: RenewalCaptureWrite & TransactionSessionInput): Promise<void> {
  const { session } = input;
  if (!(await markAppointmentCaptured(input))) return;
  await Credit.create([toCapturedCreditDocument(input)], { session });
  await CreditPayment.create([toCapturedPaymentDocument(input)], { session });
  await moveProfileToNewCredit(input);
  await deactivateOldCredit(input);
}

/**
 * Corre la captura en una transacción. Un NumeroCredito que alguien ocupó entre la revisión y la escritura choca con el
 * índice único (11000) → 409 NUMERO_CREDITO_EXISTE; cualquier otra falla sube tal cual (§9).
 */
async function runCapture(input: RenewalCaptureWrite): Promise<void> {
  try {
    await runInTransaction({ work: ({ session }) => writeCapture({ ...input, session }) });
  } catch (error: unknown) {
    if (isDuplicateKeyError({ error })) throw new PilotoError({ pilotoCode: "NUMERO_CREDITO_EXISTE" });
    throw error;
  }
}

/**
 * Captura el crédito nuevo de una cita que entra a "Renovado" por primera vez: revisa el número, calcula cuota y primer
 * pago con la tasa de la cita, revisa que el número esté libre y escribe todo junto. Devuelve la cita como quedó.
 */
export async function captureRenewal(input: RenewalCaptureInput): Promise<RenewalAppointmentLean> {
  const { appointment, capture } = input;
  const creditNumber = toCapturedCreditNumber({ text: capture.creditNumber });
  const terms = { amount: capture.amount, termWeeks: capture.termWeeks, disbursementDay: capture.disbursementDay };
  const quote = renewalQuoteOf({ terms, weeklyRate: appointment.tasaSemanal });
  await checkClientTerms({ waId: appointment.waId, terms });
  const oldCredit = await readOldCredit({ numeroCredito: appointment.numeroCredito });
  if (!(await isCreditNumberFree({ creditNumber, oldCredit }))) return sameCaptureOrThrow({ ...input, creditNumber, oldCredit });
  const clientNumber = clientNumberOfRenewal({ oldCredit });
  await runCapture({ appointment, oldCredit, clientNumber, creditNumber, terms, quote, now: new Date() });
  return findAppointmentOrThrow({ id: appointment._id.toString() });
}

/**
 * Cotización del panel: cuota y primer pago con la tasa de la cita (cita inexistente → 404), con las mismas reglas que
 * la captura (fin de semana y plazo del cliente). Solo esos dos datos.
 */
export async function quoteRenewal(input: RenewalQuoteRequest): Promise<RenewalQuote> {
  const appointment = await findAppointmentOrThrow({ id: input.id });
  const quote = renewalQuoteOf({ terms: input.terms, weeklyRate: appointment.tasaSemanal });
  await checkClientTerms({ waId: appointment.waId, terms: input.terms });
  return quote;
}
