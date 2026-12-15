// Historial de "Reagendar" de las citas de renovación (spec-55 E3c): cada cambio de fecha que hace el panel, de qué día
// a qué día (`null` = la cita aún no tenía día, "Otro día"), quién lo hizo (del token del panel) y cuándo. Inmutable:
// solo se crea, y solo cuando el cambio de la cita ganó.
import mongoose from "mongoose";
import { PANEL_ACTOR_KINDS } from "../shared/funnel.constants.js";
import { buildChangeActorSchema } from "./ChangeActorSchema.js";

/** Quién reagendó: siempre un usuario del panel (el mismo sub-schema que el reagendado de visitas). */
const RenewalAppointmentDateChangeActorSchema = buildChangeActorSchema({ kinds: PANEL_ACTOR_KINDS });

/** Schema de un cambio de fecha de una cita: los días van como `YYYY-MM-DD` (igual que `fechaCita` en la cita). */
export const RenewalAppointmentDateChangeSchema = new mongoose.Schema({
  appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: "RenovacionCita", required: true, immutable: true },
  waId: { type: String, required: true, trim: true, immutable: true },
  fromDay: { type: String, default: null, immutable: true },
  toDay: { type: String, required: true, immutable: true },
  actor: { type: RenewalAppointmentDateChangeActorSchema, required: true, immutable: true },
  at: { type: Date, required: true, immutable: true }
});

// Los cambios de una cita, lo más reciente primero.
RenewalAppointmentDateChangeSchema.index({ appointmentId: 1, at: -1 });

/** Modelo Mongoose de `RenewalAppointmentDateChange` (un documento por cambio de fecha; nunca se actualiza). */
export const RenewalAppointmentDateChange = mongoose.model("RenewalAppointmentDateChange", RenewalAppointmentDateChangeSchema);
