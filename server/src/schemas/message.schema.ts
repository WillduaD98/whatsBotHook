// Schema de Zod de los datos libres que se guardan con un mensaje (`Message.metadata`, tipo `Object` en Mongo): se
// revisan antes de mandarlos al panel (spec-08, decisión WD).
import { z } from "zod";

/** `metadata` de un mensaje: un objeto con claves de texto (p. ej. { template, tipo, variables }). */
export const messageMetadataSchema = z.record(z.string(), z.unknown());
