// Patrones de la detección de intención del texto libre (spec-14 A4a, §4: toda regex vive en utils/). Movidos tal cual
// de router.service.detectIntent; los prueba `matchesAnyPattern` sobre el texto ya normalizado con `normalizeText`
// (minúsculas, sin acentos ni signos). Lo único nuevo es la frase de atención personalizada, que reemplaza a las
// palabras de "humano" (WD 2026-12-07: ni "asesor", ni "persona", ni "soporte", ni "atención" suelta); no es regla de
// la tabla de intenciones: la usa solo `isAttentionRequest` (un solo detector, §6).
import type { TextInput } from "../shared/text.types.js";
import type { PatternsMatchInput } from "../types/intent.types.js";
import { normalizeText } from "./normalize.js";

/** "atención personalizada", sola o dentro del mensaje. */
const ATTENTION_REQUEST_PATTERN = /\batencion personalizada\b/;

/** Pide atención personalizada. */
const ATTENTION_PATTERNS: readonly RegExp[] = [ATTENTION_REQUEST_PATTERN];

/** Saludo al inicio del mensaje. */
export const GREETING_PATTERNS: readonly RegExp[] = [/^(hola|buenas|buenos dias|buenas tardes|buenas noches)\b/, /\bque onda\b/, /\bhey\b/];

/** Agradece. */
export const THANKS_PATTERNS: readonly RegExp[] = [/\bgracias\b/, /\bmuchas gracias\b/, /\bmil gracias\b/, /\bperfecto\b/];

/** Pregunta por montos: palabras clave o cantidades (8000, 8,000, $10000). */
export const AMOUNTS_PATTERNS: readonly RegExp[] = [
  /\b(monto|montos|cantidad|cantidades)\b/,
  /(?:\$\s*)?\b\d{1,3}(?:[.,\s]\d{3})+\b/,
  /(?:\$\s*)?\b\d{4,}\b/
];

/** Habla de pagos, saldo o atrasos. */
export const PAYMENTS_PATTERNS: readonly RegExp[] = [
  /\b(pago|pagar|pague|pagare|pago hoy|abono|abonar|deposito|transferencia)\b/,
  /\b(saldo|debo|deuda|cuota|semana|diario|atraso|atrasado|mora|recargo|multa)\b/,
  /\b(fecha de pago|cuando pago|donde pago|comprobante)\b/
];

/** Pregunta por requisitos o documentos. */
export const REQUIREMENTS_PATTERNS: readonly RegExp[] = [
  /\b(requisito|requisitos|papeles|documentos|documentacion|ine|identificacion|comprobante)\b/,
  /\b(que necesito|que piden|que se requiere|que ocupo)\b/
];

/** Quiere un crédito. */
export const WANTS_CREDIT_PATTERNS: readonly RegExp[] = [
  /\b(quiero|necesito|busco|me interesa|solicito)\b.*\b(credito|prestamo)\b/,
  /\b(me prestan|me pueden prestar|me pueden dar)\b/,
  /\b(aplicar|solicitar|tramitar|iniciar|registrarme)\b.*\b(credito|prestamo)?\b/,
  /\b(cuanto me prestan|cuanto dan|monto)\b/
];

/** Pregunta cómo funciona (plazos, semanal o diario, interés). */
export const EXPLANATION_PATTERNS: readonly RegExp[] = [
  /\b(como funciona|como funciona el credito|explicacion|explica|info|informacion|detalle)\b/,
  /\b(plazo|plazos|semanal|diario|semanales|diarios|interes|tasa|cuotas)\b/,
  /\b(quiero saber mas|cuentame|dime mas)\b/
];

/** Pregunta por horarios. */
export const SCHEDULE_PATTERNS: readonly RegExp[] = [/\b(horario|horarios|abren|cierran|a que hora|domingo|sabado)\b/];

/** Pregunta por sucursal o dirección. */
export const BRANCH_PATTERNS: readonly RegExp[] = [/\b(sucursal|oficina|direccion|ubicacion|donde estan|donde quedan|maps)\b/];

/** Duda de la confianza en la financiera. */
export const TRUST_PATTERNS: readonly RegExp[] = [
  /\b(confianza|confianza en|confianza con|confianza con el|confianza con la|confianza con el banco|confianza con la banco)\b/,
  /\b(confianza en el|confianza en la|confianza en el banco|confianza en la banco|gota |got |colombia|colombia|colombianos|informal|estafa|fraude)\b/
];

/** Quiere solicitar ("solicitud", "aplicar", "verificación"…, con sus faltas de ortografía comunes). */
export const APPLY_PATTERNS: readonly RegExp[] = [
  /\b(pre|pre-solicitud|pre solicitud|pre-solicit|pre solicit|solicitud|solicitar|aplicar|aplicacion|aplicación|verificac|verificaci|verificaccion|verificaciion|verificacioon|verificacionn|berificacion|verificacion)\b/
];

/** El texto ya normalizado coincide con alguno de los patrones. */
export function matchesAnyPattern(input: PatternsMatchInput): boolean {
  return input.patterns.some((pattern) => pattern.test(input.text));
}

/** El cliente pide atención personalizada ("atención personalizada", sola o dentro del mensaje, con o sin acento). */
export function isAttentionRequest(input: TextInput): boolean {
  return matchesAnyPattern({ text: normalizeText(input.text), patterns: ATTENTION_PATTERNS });
}
