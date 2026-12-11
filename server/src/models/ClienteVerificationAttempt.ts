// Intentos fallidos de verificación del flujo de cliente (spec-48): un documento por número de crédito que no existe o
// que es de otro teléfono. Solo guarda el WhatsApp y cuándo, sin el número escrito. Se cuentan los de las últimas 24 h
// por número de WhatsApp (el 52 y el 521 juntos), así que el tope no se reinicia al volver al menú ni con un deploy.
// Un acierto no los borra. El índice TTL los quita solos después de la ventana; el conteo no depende de él.
import mongoose from "mongoose";
import { CLIENTE_VERIFICATION_WINDOW_MS } from "../shared/limits.constants.js";

/** Schema de un intento fallido. Inmutable: solo se crea. */
export const ClienteVerificationAttemptSchema = new mongoose.Schema({
  waId: { type: String, required: true, trim: true, immutable: true },
  at: { type: Date, required: true, immutable: true }
});

// El conteo de una persona en la ventana.
ClienteVerificationAttemptSchema.index({ waId: 1, at: -1 });

// Se borran solos al pasar la ventana (Mongo revisa cada ~60 s).
ClienteVerificationAttemptSchema.index({ at: 1 }, { expireAfterSeconds: CLIENTE_VERIFICATION_WINDOW_MS / 1000 });

/** Modelo Mongoose de `ClienteVerificationAttempt` (un documento por intento fallido; nunca se actualiza). */
export const ClienteVerificationAttempt = mongoose.model("ClienteVerificationAttempt", ClienteVerificationAttemptSchema);
