// Zona de cobertura (círculo) dentro de una ciudad (spec-10): colonia o ciudad completa, con su tipo. El centro lo
// pone el equipo en el mapa (dato nuestro); de Google solo se guarda el `place_id` (WD, regla de 30 días).
import mongoose from "mongoose";
import { COVERAGE_KINDS_BY_PRIORITY } from "../shared/coverage.constants.js";

/** Centro del círculo (grados decimales). Exportado como fuente de su forma en el lean. */
export const CoverageCircleCenterSchema = new mongoose.Schema(
  {
    lat: { type: Number, required: true },
    lng: { type: Number, required: true }
  },
  { _id: false }
);

/**
 * Schema de una zona (fuente de `CoverageCircleLean`). El índice único (`cityId`, `nameKey`) hace que su nombre
 * normalizado no se repita dentro de su ciudad, activa o inactiva (WD, spec-10).
 */
export const CoverageCircleSchema = new mongoose.Schema(
  {
    cityId: { type: mongoose.Schema.Types.ObjectId, ref: "CoverageCity", required: true, index: true },
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true },
    kind: { type: String, enum: COVERAGE_KINDS_BY_PRIORITY, required: true },
    center: { type: CoverageCircleCenterSchema, required: true },
    radiusMeters: { type: Number, required: true },
    googlePlaceId: { type: String },
    active: { type: Boolean, required: true, default: true }
  },
  { timestamps: true }
);

CoverageCircleSchema.index({ cityId: 1, nameKey: 1 }, { unique: true });

/** Modelo Mongoose de las zonas (círculos) de cobertura. */
export const CoverageCircle = mongoose.model("CoverageCircle", CoverageCircleSchema);
