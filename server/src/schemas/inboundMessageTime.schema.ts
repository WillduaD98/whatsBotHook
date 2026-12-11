// Schema de Zod de la hora de un mensaje entrante de Meta (§17, spec-53): el `timestamp` del mensaje crudo, en
// segundos desde 1970 escritos como texto ("1765400000"). Es el reloj de los recordatorios a prospectos: la ventana de
// 24 h de Meta cuenta desde ahí, no desde que el worker lo procesa.
import { z } from "zod";

/**
 * El mensaje crudo trae `timestamp` en segundos (texto o número) → la hora como `Date`. Las demás llaves se ignoran.
 * Si falta o no es un entero positivo, el parseo falla y quien llama usa la hora de proceso.
 */
export const inboundMessageTimeSchema = z
  .object({ timestamp: z.coerce.number().int().positive() })
  .transform((message) => new Date(message.timestamp * 1000));
