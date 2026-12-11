// Lecturas del barrido de recordatorios de pago (spec-50 E3): los pagos sin liquidar a los que hoy les puede tocar un
// recordatorio, si el número del cliente está bloqueado y si ya llegó un comprobante de ese crédito hoy (cancela el
// aviso de las 18:00). Sin escrituras.
import { CreditPayment } from "../models/CreditPayment.js";
import { PaymentProof } from "../models/PaymentProof.js";
import { PAYMENT_REMINDER_LOOKAHEAD_DAYS } from "../shared/limits.constants.js";
import { PAYMENT_PROOF_STATUS } from "../shared/paymentProof.constants.js";
import type { CreditPaymentLean } from "../types/creditPayment.types.js";
import type { CalendarDayInput } from "../types/date.types.js";
import type { ProofTodayInput } from "../types/paymentReminderLog.types.js";
import type { WaIdInput } from "../types/whatsapp.types.js";
import { shiftDay, startOfCalendarDayInMexico, todayInMexico } from "../utils/fecha.js";
import { waIdVariants } from "../utils/normalize.js";
import { readActiveBlocks } from "./contactBlock.service.js";

/**
 * Los comprobantes que cancelan el aviso de las 18:00 (Q3): en revisión, validado o regresado por el cliente. Uno
 * rechazado o descartado no cuenta: el cliente sigue debiendo.
 */
const PROOF_STATUSES_THAT_CANCEL = [
  PAYMENT_PROOF_STATUS.PENDIENTE,
  PAYMENT_PROOF_STATUS.VALIDADO,
  PAYMENT_PROOF_STATUS.REGRESADO_POR_CLIENTE
];

/**
 * Los pagos sin liquidar con día de pago hasta `PAYMENT_REMINDER_LOOKAHEAD_DAYS` días después de `day` (los atrasados
 * entran todos: el moroso recibe uno cada día hábil). Cuál toca de verdad lo decide `selectReminderTargets`.
 */
export async function readUnsettledPayments(input: CalendarDayInput): Promise<CreditPaymentLean[]> {
  const lastDueDay = shiftDay({ day: input.day, days: PAYMENT_REMINDER_LOOKAHEAD_DAYS });
  return CreditPayment.find({ settledAt: null, dueDay: { $lte: lastDueDay } }).lean<CreditPaymentLean[]>();
}

/** El número del cliente está bloqueado (ContactBlock, 52 y 521): no se le manda nada ni va al reporte. */
export async function isBlockedContact(input: WaIdInput): Promise<boolean> {
  const blocks = await readActiveBlocks({ waIds: [input.waId] });
  return blocks.length > 0;
}

/**
 * Llegó hoy (de las 00:00 de México hasta `now`) un comprobante de ese crédito, por su número o por el teléfono de su
 * cliente, que cancela el aviso de las 18:00 (Bordes 5, Q3).
 */
export async function hasProofToday(input: ProofTodayInput): Promise<boolean> {
  const { numeroCredito, waId, now } = input;
  const startOfToday = startOfCalendarDayInMexico({ day: todayInMexico({ now }) });
  const found = await PaymentProof.exists({
    $or: [{ numeroCredito }, { waId: { $in: waIdVariants({ waId }) } }],
    status: { $in: PROOF_STATUSES_THAT_CANCEL },
    createdAt: { $gte: startOfToday ?? now, $lte: now }
  });
  return found !== null;
}
