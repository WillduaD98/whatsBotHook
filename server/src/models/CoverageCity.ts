// Ciudad con cobertura dentro de un estado (spec-10): se da de alta y se edita desde el panel. No se borra: se
// desactiva.
import mongoose from "mongoose";

/**
 * Schema de una ciudad (fuente de `CoverageCityLean`). El índice único (`stateId`, `nameKey`) hace que su nombre
 * normalizado no se repita dentro de su estado, activa o inactiva (WD, spec-10).
 */
export const CoverageCitySchema = new mongoose.Schema(
  {
    stateId: { type: mongoose.Schema.Types.ObjectId, ref: "CoverageState", required: true, index: true },
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true },
    active: { type: Boolean, required: true, default: true }
  },
  { timestamps: true }
);

CoverageCitySchema.index({ stateId: 1, nameKey: 1 }, { unique: true });

/** Modelo Mongoose de las ciudades de cobertura. */
export const CoverageCity = mongoose.model("CoverageCity", CoverageCitySchema);
