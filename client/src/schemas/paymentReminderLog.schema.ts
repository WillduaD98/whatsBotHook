// Schema de Zod de lo que manda el servidor en "Recordatorios no enviados" de la Cartera (spec-50 E3): los
// recordatorios automáticos que no salieron un día, con su turno, motivo y datos que faltan. Sus types salen con
// `z.output` en types/paymentReminderLog.types.ts. Sin topes `.max()`: lo que manda el servidor no se limita (§4).
import { z } from 'zod';

/** El turno del recordatorio: 2 y 1 días antes, el día del pago (9:00 y 18:00), 1 y 2 días de atraso y moroso. */
export const paymentReminderTurnSchema = z.enum(['ANTES_2', 'ANTES_1', 'DIA_MANANA', 'DIA_TARDE', 'ATRASO_1', 'ATRASO_2', 'MOROSO']);

/** Por qué no salió. */
export const paymentReminderNotSentReasonSchema = z.enum([
  'SIN_TELEFONO',
  'FALTAN_DATOS',
  'TOPE_PLANTILLAS',
  'META_RECHAZO',
  'FUERA_DE_VENTANA',
  'ENVIO_INCIERTO'
]);

/** Un dato que faltaba (nombre técnico; el panel lo muestra en español). */
export const reminderMissingFieldSchema = z.enum(['nombre', 'fecha', 'monto', 'clabe', 'referencia', 'racha']);

/** Un recordatorio no enviado: crédito, turno, motivo, datos que faltaban, el motivo de Meta y la hora (ISO). */
export const paymentReminderNotSentSchema = z.object({
  numeroCredito: z.string(),
  turn: paymentReminderTurnSchema,
  reason: paymentReminderNotSentReasonSchema,
  missingFields: z.array(reminderMissingFieldSchema),
  metaReason: z.string().nullable(),
  at: z.iso.datetime()
});

/** La lista de un día ("YYYY-MM-DD"). */
export const paymentReminderNotSentListSchema = z.object({
  day: z.iso.date(),
  items: z.array(paymentReminderNotSentSchema)
});
