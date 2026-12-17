// Textos que se guardan en el historial del panel cuando el equipo manda un recordatorio de pago: copia de lo que
// dice cada plantilla de Meta con sus datos (Meta no devuelve el texto final). Funciones puras, una por plantilla.
import type { PaymentReminderPreviewInput } from "../types/paymentReminder.types.js";

/** recordatorio_de_pago1 (antes del pago). */
export function previewBeforeDueDate(input: PaymentReminderPreviewInput): string {
  const { nombre, fecha, monto, clabe, referencia } = input.fields;
  return (
    `Hola ${nombre} 🙂 Te comparto los datos para realizar tu pago:\n` +
    `🗓️ Fecha de pago: ${fecha}\n` +
    `💰 Monto: $${monto}\n` +
    `🏦 CLABE interbancaria: ${clabe}\n` +
    `🔢 Número de concepto: ${referencia}`
  );
}

/** recordatorio_hoy_es_tu_pago (el día del pago). */
export function previewDueToday(input: PaymentReminderPreviewInput): string {
  const { monto, clabe, referencia } = input.fields;
  return (
    `Hola 😊 Te recordamos que *HOY* corresponde realizar tu pago.\n\n` +
    `💰 *Monto:* $${monto}\n` +
    `🏦 *CLABE:* ${clabe}\n` +
    `🔢 *Número de concepto:* ${referencia}\n\n` +
    `Te agradecemos realizarlo el día de hoy para evitar recargos por atraso. Si ya realizaste tu pago, puedes hacer caso omiso a este mensaje. ¡Muchas gracias! 🙌`
  );
}

/** pago_atrasado (primeros días de atraso). */
export function previewLate(input: PaymentReminderPreviewInput): string {
  const { clabe, referencia } = input.fields;
  return (
    `Hola 😊 Vemos que tu pago presenta algunos *días de atraso* y queremos ayudarte a regularizarlo de la mejor manera. Recuerda que *día con día* tu pago genera *comisiones por pago tardío*.\n\n` +
    `🏦 *CLABE:* ${clabe}\n` +
    `🔢 *Número de concepto:* ${referencia}\n\n` +
    `📲 Antes de realizar tu pago, *llámanos al 4777180504*. Contamos con opciones de negociación para clientes con atraso y podrías recibir una *bonificación o descuento* en la comisión generada.\n\n` +
    `¡Con gusto te ayudamos a encontrar la mejor opción! 😊`
  );
}

/** regulariza_tu_pago (2 días de atraso). */
export function previewTwoDaysLate(input: PaymentReminderPreviewInput): string {
  const { nombre, clabe, referencia } = input.fields;
  return (
    `Hola ${nombre}, tu crédito presenta *2 días de atraso* y aún no recibimos tu pago.\n\n` +
    `⚠️ Esto ya genera *comisiones por pago tardío que aumentan cada día*. De continuar, tu cuenta pasará a *cobranza formal* y se reportará a las *sociedades de información crediticia*, afectando tu historial y tu acceso a crédito futuro.\n\n` +
    `Todavía estás a tiempo de resolverlo hoy:\n` +
    `🏦 *CLABE:* ${clabe}\n` +
    `🔢 *Número de concepto:* ${referencia}\n\n` +
    `📲 *Comunícate HOY al 4777180504* para regularizar tu pago o acordar una solución. Queremos ayudarte a evitar que llegue a esa etapa.`
  );
}

/** pago_atrasado_cobranza (atraso largo). Sin el punto de más del final (rareza r1, WD spec-08). */
export function previewLongLate(input: PaymentReminderPreviewInput): string {
  const { nombre, clabe, referencia } = input.fields;
  return (
    `🚨 *TU ATRASO SIGUE GENERANDO INTERESES*\n\n` +
    `Hola ${nombre}.\n\n` +
    `⚠️ *ES URGENTE QUE TE COMUNIQUES HOY.* Tu atraso *genera intereses moratorios día con día* y puede afectar el comportamiento de tu cuenta y *tu historial crediticio*.\n\n` +
    `Podemos revisar tu caso y *NEGOCIAR UNA REDUCCIÓN DE LOS INTERESES MORATORIOS GENERADOS* si te comunicas con nosotros.\n\n` +
    `💳 *CLABE:* ${clabe}\n` +
    `🔢 *NÚMERO DE CONCEPTO:* ${referencia}\n\n` +
    `📞 *477 718 0504*\n\n` +
    `*NO DEJES PASAR MÁS DÍAS. COMUNÍCATE HOY.*\n\n`
  );
}
