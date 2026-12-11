// Historial de "Reagendar" (spec-45): cada cambio del día de una visita ya confirmada, de qué día a qué día, quién lo
// hizo (del token del panel) y cuándo. Inmutable: solo se crea; ningún campo se puede cambiar después. Quién confirmó
// la cita la primera vez se queda en la solicitud (`confirmedBy`, `confirmedAt`). Se borra con la purga (spec-34).
import mongoose from "mongoose";
import { PANEL_ACTOR_KINDS } from "../shared/funnel.constants.js";
import { buildChangeActorSchema } from "./ChangeActorSchema.js";

/** Quién reagendó: siempre un usuario del panel (el mismo sub-schema del historial del embudo). */
const ProspectVisitChangeActorSchema = buildChangeActorSchema({ kinds: PANEL_ACTOR_KINDS });

/** Schema de un cambio de día de la visita: los días van como `YYYY-MM-DD` (igual que `visitDate` en Prospect). */
export const ProspectVisitChangeSchema = new mongoose.Schema({
  waId: { type: String, required: true, trim: true, immutable: true },
  prospectId: { type: mongoose.Schema.Types.ObjectId, ref: "Prospect", required: true, immutable: true },
  fromDay: { type: String, required: true, immutable: true },
  toDay: { type: String, required: true, immutable: true },
  actor: { type: ProspectVisitChangeActorSchema, required: true, immutable: true },
  at: { type: Date, required: true, immutable: true }
});

// Los cambios de una persona, lo más reciente primero.
ProspectVisitChangeSchema.index({ waId: 1, at: -1 });

/** Modelo Mongoose de `ProspectVisitChange` (un documento por cambio de día; nunca se actualiza). */
export const ProspectVisitChange = mongoose.model("ProspectVisitChange", ProspectVisitChangeSchema);
