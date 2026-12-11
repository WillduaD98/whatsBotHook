// Modelo Mongoose del arranque de los recordatorios automáticos de pago (spec-50 E3 R1, F2): un solo documento con el
// día desde el que el barrido manda y reporta. Se guarda en el primer arranque (el siguiente día hábil) y nunca se
// sobrescribe: el día del deploy no sale ni se reporta nada.
import mongoose from "mongoose";

/** Schema del arranque (fuente de `PaymentReminderSettingsLean`). */
export const PaymentReminderSettingsSchema = new mongoose.Schema(
  {
    // Llave fija del único documento (`PAYMENT_REMINDER_SETTINGS_KEY`).
    key: { type: String, required: true, unique: true },
    // Día "YYYY-MM-DD" (México) desde el que el barrido manda y reporta.
    activeFrom: { type: String, required: true }
  },
  { timestamps: true }
);

/** Modelo Mongoose de `PaymentReminderSettings` (un solo documento). */
export const PaymentReminderSettings = mongoose.model("PaymentReminderSettings", PaymentReminderSettingsSchema);
