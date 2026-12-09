// Lectura del POST del recordatorio de pago desde el panel: a quién, qué tipo y con qué datos. Lo que entra se valida
// con Zod (`schemas/paymentReminder.schema.ts`); aquí quedan nuestras reglas: los obligatorios de cada tipo, los
// mensajes 400 y las variables de la plantilla de cobranza en su orden (spec-34).
import { routeWaIdSchema } from "../schemas/common.schema.js";
import { paymentReminderBodySchema } from "../schemas/paymentReminder.schema.js";
import { PAYMENT_REMINDER_REQUIRED_FIELDS } from "../shared/paymentReminder.constants.js";
import type {
  PaymentReminderBodyInput,
  PaymentReminderField,
  PaymentReminderFieldsInput,
  PaymentReminderRequestOutcome,
  PaymentReminderVariables
} from "../types/paymentReminder.types.js";

/** Datos obligatorios del tipo que vinieron vacíos, en el orden del mensaje "Missing fields". */
export function findMissingFields(input: PaymentReminderFieldsInput): PaymentReminderField[] {
  return PAYMENT_REMINDER_REQUIRED_FIELDS[input.kind].filter((field) => !input.fields[field]);
}

/** Variables de la plantilla y del historial: solo los datos obligatorios de su tipo. */
export function pickReminderVariables(input: PaymentReminderFieldsInput): PaymentReminderVariables {
  const variables: PaymentReminderVariables = {};
  for (const field of PAYMENT_REMINDER_REQUIRED_FIELDS[input.kind]) variables[field] = input.fields[field];
  return variables;
}

/**
 * Variables del body de la plantilla de cobranza del tipo, en el orden {{1}}, {{2}}… de Meta (el de
 * `PAYMENT_REMINDER_REQUIRED_FIELDS`) y recortadas; un dato que falta va vacío.
 */
export function reminderBodyParams(input: PaymentReminderFieldsInput): string[] {
  return PAYMENT_REMINDER_REQUIRED_FIELDS[input.kind].map((field) => (input.fields[field] ?? "").trim());
}

/**
 * El recordatorio a mandar, o el 400: sin `waId` → "waId is required"; body que no es objeto (p. ej. una lista) →
 * "Missing fields: tipo"; tipo ausente, vacío o desconocido → "Unknown reminder type" (bordes WD spec-08); faltan datos
 * de su tipo → "Missing fields: …".
 */
export function toPaymentReminderRequest(input: PaymentReminderBodyInput): PaymentReminderRequestOutcome {
  const waId = routeWaIdSchema.safeParse(input.waId);
  if (!waId.success) return { ok: false, message: "waId is required" };

  const body = paymentReminderBodySchema.safeParse(input.body);
  if (!body.success) return { ok: false, message: "Missing fields: tipo" };
  if (body.data.tipo === undefined) return { ok: false, message: "Unknown reminder type" };

  const { tipo: kind, ...fields } = body.data;
  const missing = findMissingFields({ kind, fields });
  if (missing.length > 0) return { ok: false, message: `Missing fields: ${missing.join(", ")}` };
  return { ok: true, request: { waId: waId.data, kind, fields } };
}
