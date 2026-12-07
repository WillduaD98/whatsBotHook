// Registro de cambios de la cobertura (spec-10, WD P1): quién (del token), cuándo y qué se hizo. Solo se escribe; no
// se edita ni se borra. Sin datos personales: la cobertura no los tiene.
import mongoose from "mongoose";
import { COVERAGE_CHANGE_ACTIONS, COVERAGE_ENTITIES } from "../shared/coverage.constants.js";

/** Schema de un cambio (fuente de `CoverageChangeLean`). */
export const CoverageChangeSchema = new mongoose.Schema({
  actor: { type: String, required: true },
  action: { type: String, enum: COVERAGE_CHANGE_ACTIONS, required: true },
  entity: { type: String, enum: COVERAGE_ENTITIES, required: true },
  entityId: { type: mongoose.Schema.Types.ObjectId, required: true },
  summary: { type: String, required: true },
  at: { type: Date, required: true, index: true }
});

/** Modelo Mongoose del registro de cambios de la cobertura. */
export const CoverageChange = mongoose.model("CoverageChange", CoverageChangeSchema);
