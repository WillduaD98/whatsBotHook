// Perfil de crédito del cliente para el piloto de renovación: límite, plazos autorizados, tasa, nivel y racha.
// Se busca por waId; el nombre, la CLABE y la referencia NO se duplican aquí: salen de Credit vía numeroCredito.
import mongoose from "mongoose";
import { NIVELES_CONFIANZA, PLAZOS_SEMANAS, TASA_SEMANAL_DEFAULT } from "../shared/clienteCredito.constants.js";
import { CREDIT_STREAK_CHANGES } from "../shared/creditPayment.constants.js";
import { normalizeCreditNumber } from "../utils/normalize.js";

/**
 * Schema del perfil del piloto. `waId` se guarda normalizado (52 + 10 dígitos, sin el "1" de 521) para que haga
 * match con `Conversation.waId`.
 */
export const ClienteCreditoSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, index: true, trim: true },
    numeroCredito: {
      type: String,
      required: true,
      index: true,
      trim: true,
      // Forma canónica (solo dígitos), la misma que Credit. Callback de Mongoose (contrato del framework): aquí entra
      // el valor crudo y se envuelve en el *Input.
      set: (value: unknown) => normalizeCreditNumber({ text: String(value ?? "") })
    },
    // 0 = renovación no autorizada (su historial no lo permite por ahora); en ese caso plazos puede ir vacío.
    limite: { type: Number, required: true, min: 0 },
    plazos: { type: [{ type: Number, enum: [...PLAZOS_SEMANAS] }], default: [] },
    tasaSemanal: { type: Number, required: true, min: 0, default: TASA_SEMANAL_DEFAULT },
    nivel: { type: Number, required: true, enum: [...NIVELES_CONFIANZA], default: 1 },
    // Pagos seguidos en tiempo y forma (no semanas); es el número que muestran las plantillas. La calcula el sistema con
    // los pagos de la Cartera (spec-33); el CSV ya no la cambia y un perfil nuevo empieza en 0.
    racha: { type: Number, required: true, min: 0, default: 0 },
    // Claves de los últimos efectos de racha ya aplicados (spec-33), para no aplicar dos veces el mismo; se guardan los
    // últimos `STREAK_EFFECTS_KEPT`.
    streakEffects: {
      type: [
        new mongoose.Schema(
          { key: { type: String, required: true }, change: { type: String, enum: CREDIT_STREAK_CHANGES, required: true } },
          { _id: false }
        )
      ],
      default: []
    },
    renovaciones: { type: Number, required: true, min: 0, default: 0 },
    activo: { type: Boolean, default: true }
  },
  { timestamps: true }
);

/** Perfiles del piloto de renovación, uno por cliente (waId); se cargan desde el CSV de créditos del panel. */
export const ClienteCredito = mongoose.model("ClienteCredito", ClienteCreditoSchema);
