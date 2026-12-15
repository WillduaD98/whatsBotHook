// Schema de Zod de lo que manda el servidor en "Recordatorios no enviados" de la Cartera (spec-50 E3): los
// recordatorios automáticos que no salieron un día, con su turno, motivo y datos que faltan. Sus types salen con
// `z.output` en types/paymentReminderLog.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (§4).
import { z } from 'zod';

/**
 * El turno del recordatorio: 2 y 1 días antes, el día del pago (9:00 y 18:00), 1 y 2 días de atraso, moroso y el
 * gancho de renovación (spec-55 E2).
 */
export const paymentReminderTurnSchema = z.enum([
  'ANTES_2',
  'ANTES_1',
  'DIA_MANANA',
  'DIA_TARDE',
  'ATRASO_1',
  'ATRASO_2',
  'MOROSO',
  'GANCHO_RENOVACION'
]);

/** Por qué no salió (los dos últimos, del gancho de renovación: spec-55 E2). */
export const paymentReminderNotSentReasonSchema = z.enum([
  'SIN_TELEFONO',
  'FALTAN_DATOS',
  'TOPE_PLANTILLAS',
  'META_RECHAZO',
  'FUERA_DE_VENTANA',
  'ENVIO_INCIERTO',
  'FALTA_IMAGEN_NIVEL',
  'SUBIDA_IMAGEN_FALLO'
]);

/** Un dato que faltaba (nombre técnico; el panel lo muestra en español). */
export const reminderMissingFieldSchema = z.enum(['nombre', 'fecha', 'monto', 'clabe', 'referencia', 'racha']);

/**
 * Un recordatorio no enviado: crédito, turno, motivo, datos que faltaban, el motivo de Meta, el nivel sin imagen
 * (gancho; `null` si no aplica) y la hora (ISO). "Falta la imagen del nivel" siempre trae su nivel (spec-55 E2): una
 * fila así sin nivel es una forma inesperada y la lista no se acepta.
 */
export const paymentReminderNotSentSchema = z
  .object({
    numeroCredito: z.string(),
    turn: paymentReminderTurnSchema,
    reason: paymentReminderNotSentReasonSchema,
    missingFields: z.array(reminderMissingFieldSchema),
    metaReason: z.string().nullable(),
    level: z.number().nullable(),
    at: z.iso.datetime()
  })
  .refine((item) => item.reason !== 'FALTA_IMAGEN_NIVEL' || item.level !== null);

/** La lista de un día ("YYYY-MM-DD"). */
export const paymentReminderNotSentListSchema = z.object({
  day: z.iso.date(),
  items: z.array(paymentReminderNotSentSchema)
});
