// Modelo Mongoose de los cambios a mano al calendario único (spec-50 E1): un documento por día, que WD agregó como
// inhábil (`AGREGAR`) o que quitó de los festivos oficiales o bancarios (`QUITAR`), con quién y cuándo. Lo carga el
// caché del calendario (utils/calendarOverrides.ts) al arrancar y después de cada cambio.
import mongoose from "mongoose";
import { NON_WORKING_DAY_OVERRIDE_KINDS } from "../shared/calendar.constants.js";

/** Schema del cambio a mano (fuente de `NonWorkingDayOverrideLean`). */
export const NonWorkingDayOverrideSchema = new mongoose.Schema(
  {
    // Día "YYYY-MM-DD" en México; uno por día (un día no puede estar agregado y quitado a la vez).
    day: { type: String, required: true, unique: true, trim: true },
    kind: { type: String, enum: NON_WORKING_DAY_OVERRIDE_KINDS, required: true },
    // Usuario del panel que hizo el cambio (del token) y cuándo.
    by: { type: String, required: true },
    at: { type: Date, required: true }
  },
  { timestamps: true }
);

/** Modelo Mongoose de `NonWorkingDayOverride` (un documento por día). */
export const NonWorkingDayOverride = mongoose.model("NonWorkingDayOverride", NonWorkingDayOverrideSchema);
