// Types del núcleo del recordatorio de pago (spec-50 E2 y E3): preparar (validar, elegir la plantilla en días hábiles
// y armar los datos, o decir por qué no hay qué mandar) y mandar lo preparado. Lo usan el botón manual "Recordatorio"
// de la Cartera y el barrido automático, que reclama la fila de la bitácora entre los dos pasos. Solo types (§2).
import type { CreditLean } from "./credit.types.js";
import type { CreditPaymentLean } from "./creditPayment.types.js";
import type { CalendarDay } from "./date.types.js";
import type { PaymentReminderInput } from "./paymentReminder.types.js";
import type { PilotoTemplateWithClientInput } from "./piloto.types.js";
import type { PilotoReminderTemplate, PortfolioErrorCode } from "./portfolio.types.js";
import type { TemplateSender, WaId } from "./whatsapp.types.js";

/** Entrada de `prepareDueReminder`: el crédito, el pago que se vio (409 si ya cambió) y el momento actual. */
export type DueReminderPrepareInput = {
  numeroCredito: string;
  dueDay: CalendarDay;
  now: Date;
};

/**
 * Un recordatorio listo para mandar: la plantilla del piloto o el aviso genérico de atraso, con la entrada exacta de su
 * función de envío (todo validado; solo falta el tope por hora y Meta).
 */
export type PreparedDueReminder =
  | { kind: "PILOTO"; message: PilotoTemplateWithClientInput }
  | { kind: "GENERIC"; message: PaymentReminderInput };

/**
 * Por qué un pago no tiene recordatorio que mandar ahora (spec-50 E3, §9a): el botón manual lo convierte en su
 * `PortfolioError` (mismo código) y el barrido decide si va al reporte o no.
 */
export type DueReminderBlockCode = Extract<
  PortfolioErrorCode,
  | "CARTERA_NO_ENCONTRADA"
  | "CREDITO_LIQUIDADO"
  | "PAGO_YA_CAMBIO"
  | "SIN_TELEFONO"
  | "DIA_INHABIL"
  | "RECORDATORIO_AUN_NO"
  | "SIN_MONTO_POR_COBRAR"
  | "SIN_DATOS_PILOTO"
>;

/**
 * Lo que da preparar un recordatorio: listo para mandar, o por qué no hay qué mandar con el teléfono del crédito si ya
 * se leyó (el barrido revisa con él si el número está bloqueado, spec-50 E3 R1).
 */
export type DueReminderOutcome =
  | { kind: "READY"; prepared: PreparedDueReminder }
  | { kind: "BLOCKED"; code: DueReminderBlockCode; waId: WaId | null };

/** Entrada de `sendPreparedToMeta`: lo preparado y quién lo manda (el barrido no deja la hora del equipo, Q2). */
export type PreparedReminderSendInput = {
  prepared: PreparedDueReminder;
  sentBy: TemplateSender;
};

/** Entrada del armado de la plantilla del piloto: el crédito activo, su teléfono, su pago y qué plantilla toca. */
export type PilotoReminderPrepareInput = {
  credit: CreditLean;
  waId: WaId;
  payment: CreditPaymentLean;
  template: PilotoReminderTemplate;
};
