// Modelo Mongoose de los comprobantes de pago que mandan los clientes por WhatsApp (foto o PDF), con el estado de
// su revisión por un asesor, al validarlo el monto del pago y, si se descartó (spec-40), quién y cuándo.
import mongoose from "mongoose";
import { PAYMENT_PROOF_STATUS, PAYMENT_PROOF_STATUSES } from "../shared/paymentProof.constants.js";

/** Schema del comprobante de pago (fuente de `PaymentProofLean`). */
export const PaymentProofSchema = new mongoose.Schema(
  {
    waId: {
      type: String,
      required: true,
      index: true
    },
    numeroCredito: {
      type: String,
      trim: true,
      index: true
    },
    mediaUrl: {
      type: String,
      required: true,
      index: true // findRegisteredMedia busca por aquí en cada GET /api/media/:filename (spec-00-F1 T6); sin unique
    },
    mimeType: {
      type: String
    },
    status: {
      type: String,
      enum: PAYMENT_PROOF_STATUSES,
      default: PAYMENT_PROOF_STATUS.PENDIENTE,
      index: true
    },
    monto: {
      // Monto del pago. Es opcional: solo se llena cuando un asesor valida el comprobante e indica por cuánto fue.
      type: Number
    },
    rejectedPaymentDay: {
      // Día ("YYYY-MM-DD") del pago al que era el comprobante, guardado al rechazarlo (spec-19): el aviso al cliente y
      // el motivo de su atención lo usan aunque la cartera ya haya avanzado. `null` = sin pago ligado.
      type: String,
      default: null
    },
    discardedBy: {
      // Usuario del panel que lo descartó (del token; spec-40). `null` = no se ha descartado.
      type: String,
      default: null
    },
    discardedAt: {
      // Cuándo se descartó (spec-40). `null` = no se ha descartado.
      type: Date,
      default: null
    }
  },
  { timestamps: true }
);

/** Comprobantes de pago de los clientes. */
export const PaymentProof = mongoose.model("PaymentProof", PaymentProofSchema);
