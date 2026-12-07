// Clic a WhatsApp desde un anuncio de Meta (spec-14 tarea A): el `ctwa_clid` del `referral` del primer y del último
// mensaje que llegó de un anuncio, con su fecha. Un documento por teléfono. Solo se guarda: lo usará la tarea C
// (eventos a Meta) y no se manda a ningún lado. Minimización: no se guarda nada más del `referral`.
import mongoose from "mongoose";

/** Schema del clic del anuncio (fuente de `AdReferralLean`). */
export const AdReferralSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, trim: true },
    firstCtwaClid: { type: String, required: true },
    firstAt: { type: Date, required: true },
    lastCtwaClid: { type: String, required: true },
    lastAt: { type: Date, required: true }
  },
  { timestamps: true }
);

/** Modelo Mongoose de `AdReferral` (un documento por `waId`). */
export const AdReferral = mongoose.model("AdReferral", AdReferralSchema);
