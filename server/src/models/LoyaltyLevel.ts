// Catálogo de niveles del cliente (spec-55 E1): número (su identidad, único), nombre y recompensa (nota para el equipo;
// el sistema no la aplica). Se administra desde el panel 🔥 Piloto sin deploy. La imagen de cada nivel NO vive aquí:
// está en disco (uploads/piloto/niveles) y el disco de Render se borra en cada deploy, así que un campo mentiría.
import mongoose from "mongoose";
import { isLoyaltyLevelNumber } from "../utils/loyaltyLevel.js";

/** Schema de un nivel del catálogo; el número se revisa con la misma regla del perfil y del CSV. */
export const LoyaltyLevelSchema = new mongoose.Schema(
  {
    number: {
      type: Number,
      required: true,
      unique: true,
      // Callback de Mongoose (contrato del framework): entra el valor crudo y se envuelve en el *Input.
      validate: { validator: (value: number) => isLoyaltyLevelNumber({ value }) }
    },
    name: { type: String, required: true, trim: true },
    // "" = sin recompensa (nunca null).
    reward: { type: String, default: "", trim: true }
  },
  { timestamps: true }
);

/** Niveles del catálogo, uno por número. */
export const LoyaltyLevel = mongoose.model("LoyaltyLevel", LoyaltyLevelSchema);
