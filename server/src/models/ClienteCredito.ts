// Perfil de crédito del cliente para el piloto de renovación: límite, plazos autorizados, tasa, nivel y racha.
// Se busca por waId; el nombre, la CLABE y la referencia NO se duplican aquí: salen de Credit vía numeroCredito.
import mongoose from "mongoose";
import { PLAZOS_SEMANAS, TASA_SEMANAL_DEFAULT } from "../shared/clienteCredito.constants.js";
import { CREDIT_STREAK_CHANGES } from "../shared/creditPayment.constants.js";
import { MIN_LOYALTY_LEVEL } from "../shared/loyaltyLevel.constants.js";

/**
 * Schema del perfil del piloto. `waId` se guarda normalizado (52 + 10 dígitos, sin el "1" de 521) para que haga
 * match con `Conversation.waId`.
 */
export const ClienteCreditoSchema = new mongoose.Schema(
  {
    waId: { type: String, required: true, unique: true, index: true, trim: true },
    // Forma canónica (solo dígitos), la misma que Credit; la normaliza la carga del CSV antes de escribir (spec-56, sin
    // setter).
    numeroCredito: { type: String, required: true, index: true, trim: true },
    // Número de cliente (spec-56): sale del CSV con el formato nuevo; los perfiles de antes no lo tienen. Misma forma
    // canónica (solo dígitos), normalizada en la entrada.
    numeroCliente: { type: String, index: true, trim: true },
    // 0 = renovación no autorizada (su historial no lo permite por ahora); en ese caso plazos puede ir vacío.
    limite: { type: Number, required: true, min: 0 },
    plazos: { type: [{ type: Number, enum: [...PLAZOS_SEMANAS] }], default: [] },
    tasaSemanal: { type: Number, required: true, min: 0, default: TASA_SEMANAL_DEFAULT },
    // Nivel del catálogo (spec-55 E1): entero desde 1, sin tope (cada renovación sube uno). El modelo solo pone el piso;
    // que sea entero lo garantizan sus únicas escrituras: el CSV (`isLoyaltyLevelNumber`), el +1/−1 con piso del
    // sistema al marcar "renovado" y este valor por omisión.
    nivel: { type: Number, required: true, default: MIN_LOYALTY_LEVEL, min: MIN_LOYALTY_LEVEL },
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
