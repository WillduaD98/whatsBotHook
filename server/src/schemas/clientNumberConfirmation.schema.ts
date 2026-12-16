// Schema de Zod de las confirmaciones de "mismo cliente" que manda el panel al Aplicar el CSV de créditos (spec-60):
// el campo de texto `confirmaciones` del multipart, ya leído como JSON. Cada una nombra la fila real del CSV y su par
// (NumeroCliente, NumeroCredito), con los números en solo dígitos como el resto del CSV. Sin tope numérico propio: cada
// fila tiene que existir en el archivo y no repetirse (lo revisa el mapper), y multer topa el campo.
import { z } from "zod";
import { normalizeCreditNumber } from "../utils/normalize.js";

/** Un número del CSV (de cliente o de crédito), en solo dígitos con la misma regla del CSV. */
const csvNumberSchema = z.string().transform((text) => normalizeCreditNumber({ text }));

/** Una confirmación: la fila real del CSV (la "Fila {n}" que ve WD) y su par de números. */
export const clientNumberConfirmationSchema = z.strictObject({
  fila: z.number().int().nonnegative(),
  numeroCliente: csvNumberSchema,
  numeroCredito: csvNumberSchema
});

/** La lista de confirmaciones del campo `confirmaciones`. */
export const clientNumberConfirmationsSchema = z.array(clientNumberConfirmationSchema);
