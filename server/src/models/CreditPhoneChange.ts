// Historial de los teléfonos corregidos a mano en la Cartera (spec-41): de qué número a qué número, si el perfil del
// piloto se movió también, quién lo hizo (del token del panel) y cuándo. Inmutable, como ContactBlockChange: solo se
// crea; ningún campo se puede cambiar después. Los teléfonos son datos personales: nunca van a logs (§22).
import mongoose from "mongoose";
import { PANEL_ACTOR_KINDS } from "../shared/funnel.constants.js";
import { buildChangeActorSchema } from "./ChangeActorSchema.js";

/** Quién corrigió el teléfono: siempre un usuario del panel (el mismo sub-schema de los demás historiales). */
const CreditPhoneActorSchema = buildChangeActorSchema({ kinds: PANEL_ACTOR_KINDS });

/**
 * Schema de una corrección de teléfono (fuente de `CreditPhoneChangeLean`). `from` es `null` si el crédito no tenía
 * teléfono. `profileMoved` = el perfil del piloto del crédito pasó al número nuevo (no se mueve si el número ya es de
 * otro perfil de la misma persona, una renovación, spec-41 H2).
 */
const CreditPhoneChangeSchema = new mongoose.Schema({
  numeroCredito: { type: String, required: true, trim: true, immutable: true },
  from: { type: String, default: null, immutable: true },
  to: { type: String, required: true, immutable: true },
  profileMoved: { type: Boolean, required: true, immutable: true },
  actor: { type: CreditPhoneActorSchema, required: true, immutable: true },
  at: { type: Date, required: true, immutable: true }
});

// Historial de un crédito, lo más reciente primero.
CreditPhoneChangeSchema.index({ numeroCredito: 1, at: -1 });

/** Modelo Mongoose de `CreditPhoneChange` (un documento por corrección; nunca se actualiza ni se borra). */
export const CreditPhoneChange = mongoose.model("CreditPhoneChange", CreditPhoneChangeSchema);
