// Modelo Mongoose de la cartera del producto semanal (`CreditPayment`, spec-18 B1): uno por crédito, con el pago que
// toca (fecha y montos), lo aplicado (comprobantes y pagos físicos, con quién y cuándo), los cambios de monto, el
// historial de pagos cerrados, el faltante de un pago cerrado al que le rechazaron un comprobante y el efecto de cada
// pago en la racha (spec-33), el avance del crédito y si ya se liquidó (spec-42), y las preferencias del recordatorio
// (spec-50). El estado (vence hoy, atrasado, al corriente) no se guarda: se calcula al leer. Cada escritura sube
// `revision` (concurrencia, §12), salvo la marca de "efecto aplicado" (ver creditStreak.service) y las preferencias.
import mongoose from "mongoose";
import { CREDIT_PAYMENT_CLOSERS, CREDIT_PAYMENT_KINDS, CREDIT_STREAK_CHANGES } from "../shared/creditPayment.constants.js";
import { PILOTO_REMINDER_BENEFITS } from "../shared/portfolio.constants.js";

/** Un pago aplicado (comprobante o pago físico). */
const ApplicationSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: CREDIT_PAYMENT_KINDS, required: true },
    proofId: { type: String, default: null },
    amount: { type: Number, required: true },
    paidOn: { type: String, required: true },
    onTime: { type: Boolean, required: true },
    by: { type: String, required: true },
    at: { type: Date, required: true }
  },
  { _id: false }
);

/** Un cambio de monto ("Actualizar monto"). */
const AmountChangeSchema = new mongoose.Schema(
  {
    by: { type: String, required: true },
    at: { type: Date, required: true },
    from: { type: Number, required: true },
    to: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Un efecto del pago en la racha del perfil del piloto (spec-33): su clave única, el cambio y cuándo quedó aplicado en
 * el perfil (`null` = pendiente; el barrido de la racha lo reintenta).
 */
const StreakEffectSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    change: { type: String, enum: CREDIT_STREAK_CHANGES, required: true },
    appliedAt: { type: Date, default: null }
  },
  { _id: false }
);

/** Un pago ya cerrado (cubierto o reemplazado por el CSV). */
const ClosedPaymentSchema = new mongoose.Schema(
  {
    dueDay: { type: String, required: true },
    originalAmount: { type: Number, required: true },
    currentAmount: { type: Number, default: null },
    appliedTotal: { type: Number, required: true },
    applications: { type: [ApplicationSchema], default: [] },
    amountChanges: { type: [AmountChangeSchema], default: [] },
    streakEffects: { type: [StreakEffectSchema], default: [] },
    closedAt: { type: Date, required: true },
    closedBy: { type: String, enum: CREDIT_PAYMENT_CLOSERS, required: true }
  },
  { _id: false }
);

/** Base del avance del crédito (spec-42): pagos totales, realizados y saldo del CSV, y cuándo se cargó. */
const ProgressBaseSchema = new mongoose.Schema(
  {
    totalPayments: { type: Number, required: true },
    paymentsMade: { type: Number, required: true },
    balance: { type: Number, default: null },
    loadedAt: { type: Date, required: true }
  },
  { _id: false }
);

/** Avance derivado del crédito (spec-42): totales, realizados, restantes y saldo (`null` si el CSV no lo trajo). */
const ProgressSchema = new mongoose.Schema(
  {
    totalPayments: { type: Number, required: true },
    paymentsMade: { type: Number, required: true },
    remainingPayments: { type: Number, required: true },
    balance: { type: Number, default: null }
  },
  { _id: false }
);

/**
 * Preferencias del recordatorio del crédito (spec-50 E2): "Con acuerdo" (quién y cuándo; `null` = sin acuerdo, se
 * quita a mano) y el beneficio de la plantilla de 2 días antes (por defecto "diferentes plazos…").
 */
const ReminderPrefsSchema = new mongoose.Schema(
  {
    withAgreement: {
      type: new mongoose.Schema({ by: { type: String, required: true }, at: { type: Date, required: true } }, { _id: false }),
      default: null
    },
    benefit: { type: String, enum: PILOTO_REMINDER_BENEFITS, default: PILOTO_REMINDER_BENEFITS[0] }
  },
  { _id: false }
);

const CreditPaymentSchema = new mongoose.Schema(
  {
    // El mismo número del `Credit` (solo dígitos); uno por crédito.
    numeroCredito: { type: String, required: true, unique: true, trim: true },
    // Días "YYYY-MM-DD" en México: el normal de la cadencia y el que toca (corrido si fue festivo).
    scheduledDay: { type: String, required: true },
    dueDay: { type: String, required: true, index: true },
    originalAmount: { type: Number, required: true },
    currentAmount: { type: Number, default: null },
    amountUpdatedDay: { type: String, default: null },
    appliedTotal: { type: Number, default: 0 },
    applications: { type: [ApplicationSchema], default: [] },
    amountChanges: { type: [AmountChangeSchema], default: [] },
    streakEffects: { type: [StreakEffectSchema], default: [] },
    history: { type: [ClosedPaymentSchema], default: [] },
    shortfall: {
      type: new mongoose.Schema({ dueDay: { type: String, required: true }, amount: { type: Number, required: true } }, { _id: false }),
      default: null
    },
    // Base del avance (spec-42): lo que trajo el CSV (o lo conservado) y cuándo; `null` sin esas columnas.
    progressBase: { type: ProgressBaseSchema, default: null },
    // El avance derivado de la base y los pagos, guardado en cada escritura para que la Cartera lo lea tal cual.
    progress: { type: ProgressSchema, default: null },
    // Cuándo cubrió su último pago (spec-42, P6): liquidado, sin pago por cobrar; `null` si no.
    settledAt: { type: Date, default: null },
    // Preferencias del recordatorio (spec-50 E2): fuera del estado del pago; ni el CSV ni `revision` las tocan.
    reminderPrefs: { type: ReminderPrefsSchema, default: () => ({}) },
    revision: { type: Number, default: 0 }
  },
  { timestamps: true }
);

// Para encontrar el crédito que ya tiene aplicado un comprobante (quitarlo o no aplicarlo dos veces, spec-18).
CreditPaymentSchema.index({ "applications.proofId": 1 });
CreditPaymentSchema.index({ "history.applications.proofId": 1 });

/** Cartera del producto semanal: el pago que toca de cada crédito y su historial. */
export const CreditPayment = mongoose.model("CreditPayment", CreditPaymentSchema);
