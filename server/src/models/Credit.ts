// Modelo Mongoose del catálogo de créditos (`Credit`): número de crédito (llave única, solo dígitos), número de
// cliente (spec-56), nombre del titular, su teléfono (spec-16; corregible a mano desde la Cartera, spec-41) y datos de pago (CLABE y referencia) que
// el bot comparte al cliente.
import mongoose from "mongoose";

const CreditSchema = new mongoose.Schema(
  {
    // Forma canónica (solo dígitos, `normalizeCreditNumber`), la misma con la que se busca. El modelo no la arma: cada
    // entrada (CSV, ruta del panel, bot, comprobante) normaliza antes de escribir o buscar (spec-56, sin setter).
    numeroCredito: { type: String, required: true, unique: true, index: true, trim: true },
    // Número de cliente (spec-56): el que ve el cliente; varios créditos (renovaciones) lo comparten, así que no es
    // único. Sale del CSV con el formato nuevo; los créditos de antes no lo tienen. Misma forma canónica (solo dígitos)
    // que `numeroCredito`, también normalizada en la entrada.
    numeroCliente: { type: String, index: true, trim: true },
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
