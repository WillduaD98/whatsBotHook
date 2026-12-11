// Política de sesiones del panel (spec-49): un solo documento (`key: "panel"`) con la fecha "sesiones válidas desde".
// El botón "Cerrar todas las sesiones" la mueve a ahora; `requireAuth` rechaza los tokens emitidos antes. Sin PII.
import mongoose from "mongoose";

/** Schema de la política (fuente de `PanelSessionPolicyLean`). `key` único: hay un solo documento para todo el panel. */
export const PanelSessionPolicySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    sessionsValidFrom: { type: Date, required: true }
  },
  { timestamps: true }
);

/** Modelo Mongoose de la política de sesiones del panel. */
export const PanelSessionPolicy = mongoose.model("PanelSessionPolicy", PanelSessionPolicySchema);
