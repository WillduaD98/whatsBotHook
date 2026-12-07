// Estado con cobertura (spec-10): se da de alta y se edita desde el panel. No se borra: se desactiva. Colección
// propia, separada de `Conversation`.
import mongoose from "mongoose";

/**
 * Schema de un estado (fuente de `CoverageStateLean`). `nameKey` es el nombre normalizado (`stripAccents`): su índice
 * único hace que no se repita un nombre, activo o inactivo (WD, spec-10).
 */
export const CoverageStateSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true, unique: true },
    active: { type: Boolean, required: true, default: true }
  },
  { timestamps: true }
);

/** Modelo Mongoose de los estados de cobertura. */
export const CoverageState = mongoose.model("CoverageState", CoverageStateSchema);
