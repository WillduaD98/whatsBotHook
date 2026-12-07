// Modelo Mongoose del catálogo de créditos (`Credit`): número de crédito (llave única, solo dígitos), nombre del
// titular y datos de pago (CLABE y referencia) que el bot comparte al cliente.
import mongoose from "mongoose";
import { normalizeCreditNumber } from "../utils/normalize.js";

const CreditSchema = new mongoose.Schema(
  {
    numeroCredito: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
      // Se guarda en su forma canónica (solo dígitos), la misma con la que se busca. Callback de Mongoose (contrato
      // del framework): aquí entra el valor crudo y se envuelve en el *Input.
      set: (value: unknown) => normalizeCreditNumber({ text: String(value ?? "") })
    },
    nombre: { type: String, required: true, trim: true },
    clabe: { type: String, required: true, trim: true },
    referencia: { type: String, required: true, trim: true },
    activo: { type: Boolean, default: true }
  },
  { timestamps: true }
);

/** Catálogo de créditos que se carga desde el panel por CSV y que el bot consulta por número de crédito. */
export const Credit = mongoose.model("Credit", CreditSchema);
