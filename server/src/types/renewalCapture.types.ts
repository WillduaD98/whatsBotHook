// Types de la captura del crédito nuevo al marcar "Renovado" (spec-55 E3b): lo que manda el panel (captura y
// cotización), la cuota y el primer pago calculados, y las entradas de las piezas que escriben el crédito nuevo, su
// cartera y el perfil en una transacción. Solo types (§2).
import type { z } from "zod";
import type { renewalQuoteQuerySchema } from "../schemas/renovacionCita.schema.js";
import type { CreditLean } from "./credit.types.js";
import type { ClientNumber, CreditNumber } from "./creditNumber.types.js";
import type { CreditPaymentLean } from "./creditPayment.types.js";
import type { CreditProgressBase } from "./creditProgress.types.js";
import type { CalendarDay } from "./date.types.js";
import type { PilotoErrorCode } from "./piloto.types.js";
import type {
  AppointmentStatusChangeInput,
  RenewalAppointmentId,
  RenewalAppointmentLean,
  RenewalClientProfile
} from "./renovacion.types.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * El crédito nuevo tal como lo manda el panel al marcar "Renovado", ya validado con `renewalCaptureSchema`. Sale del
 * cambio de estado (una sola fuente, sin ciclo entre archivos de types).
 */
export type RenewalCapture = NonNullable<AppointmentStatusChangeInput["capture"]>;

/** Los errores posibles de un body de cambio de estado que no pasó Zod (por el NumeroCredito, la captura o el estado). */
export type StatusBodyErrorCode = Extract<PilotoErrorCode, "NUMERO_CREDITO_INVALIDO" | "DATOS_INVALIDOS" | "STATUS_CITA_INVALIDO">;

/** Entrada de `statusBodyErrorCode`: los problemas que encontró Zod en el body. */
export type StatusBodyIssuesInput = {
  issues: readonly z.core.$ZodIssue[];
};

/**
 * Entrada de `isCaptureMisplaced`: si este cambio necesita el crédito nuevo (primera entrada a "Renovado"), si el body
 * lo trae y si es un "Renovado" repetido sobre una cita que ya lo tiene (doble clic).
 */
export type CaptureFitInput = {
  needsCapture: boolean;
  hasCapture: boolean;
  repeatsRenewed: boolean;
};

/** Monto, plazo y día del desembolso: lo que decide la cuota y el primer pago (captura y cotización). */
export type RenewalTerms = Pick<RenewalCapture, "amount" | "termWeeks" | "disbursementDay">;

/** La query de la cotización, ya validada con `renewalQuoteQuerySchema`. */
export type RenewalQuoteQuery = z.output<typeof renewalQuoteQuerySchema>;

/** Entrada de `toRenewalQuoteRequest`: el id de la ruta y la query, crudos. */
export type RenewalQuoteRequestInput = {
  params: unknown;
  query: unknown;
};

/** La cotización que pide el panel: la cita (su tasa) y el monto, plazo y desembolso. */
export type RenewalQuoteRequest = {
  id: RenewalAppointmentId;
  terms: RenewalTerms;
};

/**
 * Cuota semanal y primer pago del crédito nuevo (lo que responde la cotización y lo que guarda la captura): la cuota
 * con `calculateWeeklyPayment` y el primer pago = desembolso + 7 días, recorrido si cae en festivo (`nextWeeklyDueDay`).
 */
export type RenewalQuote = {
  weeklyPayment: number;
  firstPaymentDay: CalendarDay;
};

/** Entrada de `requireWithinClientTerms`: el límite y los plazos asignados al cliente, y el monto y plazo capturados. */
export type ClientTermsFitInput = {
  client: Pick<RenewalClientProfile, "limite" | "plazos">;
  terms: Pick<RenewalTerms, "amount" | "termWeeks">;
};

/** Entrada de la revisión contra el perfil del piloto: el teléfono de la cita y el monto y plazo capturados. */
export type ClientTermsCheckInput = {
  waId: WaId;
  terms: Pick<RenewalTerms, "amount" | "termWeeks">;
};

/** Entrada de `renewalQuoteOf`: monto, plazo y desembolso, y la tasa semanal de la cita. */
export type RenewalQuoteInput = {
  terms: RenewalTerms;
  weeklyRate: number;
};

/** Entrada de `captureRenewal`: la cita como estaba antes de marcarla y el crédito nuevo que manda el panel. */
export type RenewalCaptureInput = {
  appointment: RenewalAppointmentLean;
  capture: RenewalCapture;
};

/** Lo que se copia del crédito viejo al nuevo (spec-55 E3b: se conservan). */
export type OldCreditLean = Pick<CreditLean, "numeroCredito" | "numeroCliente" | "nombre" | "clabe" | "referencia" | "waId">;

/** Entrada de la lectura del crédito viejo: su número (el de la cita). */
export type OldCreditLookupInput = {
  numeroCredito: CreditNumber;
};

/** Entrada de la revisión de que el NumeroCredito nuevo esté libre: el número nuevo y el crédito viejo (su cliente). */
export type FreeCreditNumberInput = {
  creditNumber: CreditNumber;
  oldCredit: OldCreditLean;
};

/** Entrada de `clientNumberOfRenewal`: el crédito viejo. */
export type RenewalClientNumberInput = {
  oldCredit: OldCreditLean;
};

/**
 * Todo lo que escribe la captura, ya calculado y revisado: la cita, el crédito viejo, el número de cliente de los dos
 * créditos, el número nuevo y sus términos.
 */
export type RenewalCaptureWrite = {
  appointment: RenewalAppointmentLean;
  oldCredit: OldCreditLean;
  clientNumber: ClientNumber;
  creditNumber: CreditNumber;
  terms: RenewalTerms;
  quote: RenewalQuote;
  now: Date;
};

/** El crédito nuevo como se escribe en BD: lo del viejo, con el número nuevo y activo. */
export type CapturedCreditDocument = OldCreditLean & Pick<CreditLean, "activo">;

/**
 * La cartera nueva como se escribe en BD, igual que un pago recién cargado por el CSV (spec-55 E3b, borde 8): su
 * número, el primer pago (programado y límite) por la cuota, y la base de su avance (0 de plazo, saldo cuota × plazo).
 */
export type CapturedPaymentDocument = Pick<CreditPaymentLean, "numeroCredito" | "scheduledDay" | "dueDay" | "originalAmount"> & {
  progressBase: CreditProgressBase;
};

/** Entrada de `toCapturedPaymentDocument`: lo de la captura que necesita la cartera nueva. */
export type CapturedPaymentInput = Pick<RenewalCaptureWrite, "creditNumber" | "terms" | "quote" | "now">;

/** Entrada de `toCapturedCreditDocument`: el crédito viejo, su número de cliente y el número nuevo. */
export type CapturedCreditInput = Pick<RenewalCaptureWrite, "oldCredit" | "clientNumber" | "creditNumber">;
