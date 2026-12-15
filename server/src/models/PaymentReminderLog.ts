// Modelo Mongoose de la bitácora de recordatorios de pago (spec-50 E3, sección 2): una fila por crédito, pago, turno y
// día, con su estado (reclamo atómico: la clave única impide mandar dos veces) y, si no salió, el motivo para
// "Recordatorios no enviados". También el gancho de renovación (spec-55 E2), con su "una sola vez por crédito". Sin
// datos personales: ni nombre ni teléfono. Mongo la borra sola a los 90 días (TTL).
import mongoose from "mongoose";
import { PAYMENT_REMINDER_LOG_TTL_SECONDS } from "../shared/limits.constants.js";
import {
  PAYMENT_REMINDER_LOG_STATUSES,
  PAYMENT_REMINDER_NOT_SENT_REASONS,
  PAYMENT_REMINDER_SOURCES,
  PAYMENT_REMINDER_TURNS
} from "../shared/paymentReminderLog.constants.js";

/** Schema de una fila de la bitácora (fuente de `PaymentReminderLogLean`). */
export const PaymentReminderLogSchema = new mongoose.Schema(
  {
    numeroCredito: { type: String, required: true, trim: true },
    // Día "YYYY-MM-DD" del pago al que es el recordatorio.
    dueDay: { type: String, required: true },
    turn: { type: String, enum: PAYMENT_REMINDER_TURNS, required: true },
    // Día "YYYY-MM-DD" (México) en que tocaba el turno; el moroso tiene uno por día hábil.
    day: { type: String, required: true },
    status: { type: String, enum: PAYMENT_REMINDER_LOG_STATUSES, required: true },
    // Por qué no salió (o aún no sale, si sigue `PENDIENTE`). `null` = salió u omitido.
    reason: { type: String, enum: PAYMENT_REMINDER_NOT_SENT_REASONS, default: null },
    // Los datos que faltan cuando el motivo es `FALTAN_DATOS` (nombres técnicos; el panel los traduce).
    missingFields: { type: [String], default: [] },
    // El motivo que dio Meta al rechazarlo (código y título, sin datos del cliente). `null` = no lo rechazó.
    metaReason: { type: String, default: null },
    source: { type: String, enum: PAYMENT_REMINDER_SOURCES, required: true },
    // Cuándo se reclamó para mandarlo; una fila `ENVIANDO` vieja pasa a "no sabemos si salió".
    claimedAt: { type: Date, default: null },
    // El nivel del cliente cuando el motivo es `FALTA_IMAGEN_NIVEL` (spec-55 E2). `null` = no aplica.
    level: { type: Number, default: null },
    // Solo en el gancho reclamado, enviado o incierto: el numeroCredito. Su índice único deja un solo gancho por
    // crédito (spec-55 E2); se quita si la fila termina no enviada con un motivo que se reintenta. Sin default.
    hookOnceKey: { type: String }
  },
  { timestamps: true }
);

PaymentReminderLogSchema.index({ numeroCredito: 1, dueDay: 1, turn: 1, day: 1 }, { unique: true });
PaymentReminderLogSchema.index({ hookOnceKey: 1 }, { unique: true, partialFilterExpression: { hookOnceKey: { $exists: true } } });
PaymentReminderLogSchema.index({ day: 1, status: 1 });
PaymentReminderLogSchema.index({ status: 1, claimedAt: 1 });
PaymentReminderLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: PAYMENT_REMINDER_LOG_TTL_SECONDS });

/** Modelo Mongoose de `PaymentReminderLog`. */
export const PaymentReminderLog = mongoose.model("PaymentReminderLog", PaymentReminderLogSchema);
