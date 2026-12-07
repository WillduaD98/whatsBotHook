// Types del recordatorio de pago que el equipo manda desde el panel: tipos, datos, la lectura del body y la tabla de
// plantillas de Meta. Solo types (§2).
import type { z } from "zod";
import type { paymentReminderBodySchema } from "../schemas/paymentReminder.schema.js";
import type { PAYMENT_REMINDER_KINDS } from "../shared/paymentReminder.constants.js";
import type { WaId } from "../shared/whatsapp.types.js";

/** Tipo de recordatorio (`antes`, `hoy`, `atraso`, `atraso2`, `atrasolargo`). */
export type PaymentReminderKind = (typeof PAYMENT_REMINDER_KINDS)[number];

/** Body del POST ya validado con Zod: el tipo (o `undefined` si no sirve) y los cinco datos como texto. */
export type PaymentReminderBody = z.output<typeof paymentReminderBodySchema>;

/** Todos los datos del recordatorio como los mandó el panel, sin espacios a los lados (`""` si no vino). */
export type PaymentReminderFields = Omit<PaymentReminderBody, "tipo">;

/** Nombre de un dato del recordatorio (`nombre`, `fecha`, `monto`, `clabe`, `referencia`). */
export type PaymentReminderField = keyof PaymentReminderFields;

/** Variables de la plantilla: solo los datos obligatorios de su tipo (ver `PAYMENT_REMINDER_REQUIRED_FIELDS`). */
export type PaymentReminderVariables = Partial<PaymentReminderFields>;

/** Entrada de `toPaymentReminderRequest`: el `waId` de la ruta y el body crudo del POST. */
export type PaymentReminderBodyInput = {
  waId: unknown;
  body: unknown;
};

/** Entrada de `sendPaymentReminder`: a quién, de qué tipo y con qué datos (ya revisados los obligatorios). */
export type PaymentReminderInput = {
  waId: WaId;
  kind: PaymentReminderKind;
  fields: PaymentReminderFields;
};

/** Lectura del POST: el recordatorio a mandar, o el mensaje del 400. */
export type PaymentReminderRequestOutcome =
  | { ok: true; request: PaymentReminderInput }
  | { ok: false; message: string };

/** Entrada de `pickReminderVariables` y `findMissingFields`: los datos y el tipo del recordatorio. */
export type PaymentReminderFieldsInput = {
  kind: PaymentReminderKind;
  fields: PaymentReminderFields;
};

/** Entrada de las funciones `preview*`: los datos con que se arma el texto del historial. */
export type PaymentReminderPreviewInput = {
  fields: PaymentReminderFields;
};

/** Entrada de la función `send` de una plantilla: a quién y con qué datos. */
export type PaymentReminderSendInput = {
  waId: WaId;
  fields: PaymentReminderFields;
};

/**
 * Una plantilla de recordatorio: su nombre en Meta, cómo se manda y el texto que se guarda en el historial del panel
 * (Meta no devuelve el texto final de la plantilla). `send` devuelve la respuesta cruda de Graph (frontera, §17): el
 * id del mensaje se lee con `sentMessageIdOrWarn`.
 */
export type PaymentReminderTemplate = {
  template: string;
  send: (input: PaymentReminderSendInput) => Promise<unknown>;
  preview: (input: PaymentReminderPreviewInput) => string;
};
