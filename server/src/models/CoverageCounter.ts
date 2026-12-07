// Contadores de estados y ciudades activos (spec-10, decisión 1 de WD): hacen atómico el tope de 9. Se reserva un
// lugar con un `$inc` condicional antes de activar y se devuelve al desactivar (o si la escritura falla).
import mongoose from "mongoose";

/** Schema de un contador (fuente de `CoverageCounterLean`): `_id` = `activeStates` o `activeCities:<stateId>`. */
export const CoverageCounterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  activeCount: { type: Number, required: true, default: 0 }
});

/** Modelo Mongoose de los contadores de la cobertura. */
export const CoverageCounter = mongoose.model("CoverageCounter", CoverageCounterSchema);
