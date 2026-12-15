// Modelo Mongoose de las marcas del sistema (spec-56 E1b-1): un documento por `key` (índice único), con quién la tiene
// (`ownerId` aleatorio) y hasta cuándo vale (`expiresAt`). El vencimiento se revisa en código, no con índice TTL: una
// marca vencida se queda guardada hasta que otra toma la reemplaza.
import mongoose from "mongoose";

/** Schema de la marca (fuente de `SystemFlagLean`). */
export const SystemFlagSchema = new mongoose.Schema(
  {
    // Qué marca es (p. ej. `CREDITS_UPLOAD_FLAG_KEY`). Único: dos tomas a la vez chocan con el 11000.
    key: { type: String, required: true, unique: true },
    // Quién la tiene: solo ese dueño la renueva o la suelta.
    ownerId: { type: String, required: true },
    // Hasta cuándo vale si nadie la renueva.
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

/** Modelo Mongoose de `SystemFlag`. */
export const SystemFlag = mongoose.model("SystemFlag", SystemFlagSchema);
