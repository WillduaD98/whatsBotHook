// Modelo Mongoose del catálogo de créditos (`Credit`): número de crédito (llave única, solo dígitos), nombre del
// titular, su teléfono (spec-16; corregible a mano desde la Cartera, spec-41) y datos de pago (CLABE y referencia) que
// el bot comparte al cliente.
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
    // Teléfono del titular (spec-16), 52 + 10 dígitos; lo escribe la carga del CSV (con el mismo valor que el perfil
    // del piloto de esa fila) o la Cartera al corregirlo (spec-41). No es único: una renovación repite el teléfono.
    // Indexado para leer por teléfono.
    waId: { type: String, trim: true, index: true },
    activo: { type: Boolean, default: true },
    // Cuándo se corrigió el teléfono a mano en la Cartera (spec-41, WD 2A). Si no es null, el CSV ya no pisa el
    // teléfono de este crédito ni el de su perfil del piloto; se vuelve a cambiar solo desde la tarjeta.
    phoneEditedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

/** Catálogo de créditos que se carga desde el panel por CSV y que el bot consulta por número de crédito. */
export const Credit = mongoose.model("Credit", CreditSchema);
