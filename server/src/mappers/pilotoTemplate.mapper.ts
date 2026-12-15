// Arma las plantillas del piloto (parámetros en el orden de Meta + vista previa para el panel) a partir
// de los datos del cliente en BD y lo que captura el operador. Puro: sin BD ni HTTP.
// ⚠️ El orden de bodyParams y los textos deben coincidir con lo dado de alta en Meta (PILOTO_DROGA_DEL_PAGO.md §2).
import { PilotoError } from "../errors/PilotoErrores.js";
import { MAX_PILOTO_BENEFIT_LENGTH } from "../shared/limits.constants.js";
import { PILOTO_TEMPLATES } from "../shared/pilotoTemplates.constants.js";
import type { PilotoClientSourceInput } from "../types/clienteCredito.types.js";
import type { TextInput } from "../types/text.types.js";
import type {
  BuiltPilotoTemplate,
  PilotoAmountAndDueDate,
  PilotoClientData,
  PilotoTemplateBuildInput,
  PilotoTemplateInput,
  PilotoTemplateName,
  PilotoTemplateNameInput
} from "../types/piloto.types.js";
import { formatMiles, formatPesos, parseMonto } from "../utils/money.js";
import { splitWords } from "../utils/normalize.js";
import { collapseRepeatedSpaces, hasLineBreakOrTab } from "../utils/textPatterns.js";

/**
 * Los datos del cliente para las plantillas del piloto: el nombre de su crédito y la racha, el nivel y el límite de su
 * perfil del piloto. La única forma de armarlos (panel, recordatorios y gancho).
 */
export function toPilotoClientData(input: PilotoClientSourceInput): PilotoClientData {
  const { credit, cliente } = input;
  return { name: credit.nombre, streak: cliente.racha, level: cliente.nivel, limit: cliente.limite };
}

/** Valida el nombre de plantilla que manda el panel (sin espacios a los lados); uno que no es del piloto → 400. */
export function parsePilotoTemplateName(input: PilotoTemplateNameInput): PilotoTemplateName {
  const templateName = PILOTO_TEMPLATES.find((name) => name === input.rawName.trim());
  if (!templateName) throw new PilotoError({ pilotoCode: "PLANTILLA_INVALIDA" });
  return templateName;
}

/** Monto del pago que captura el operador. El formato (con o sin "$") depende de cada plantilla. */
function requireAmount(input: PilotoTemplateInput): number {
  const amount = parseMonto(input.amount);
  if (amount === null || amount <= 0) throw new PilotoError({ pilotoCode: "MONTO_INVALIDO" });
  return amount;
}

/** Monto y fecha de vencimiento, obligatorios en las plantillas de día −1 y día 0. */
function requireAmountAndDueDate(input: PilotoTemplateInput): PilotoAmountAndDueDate {
  const amount = requireAmount(input);
  const dueDate = (input.dueDate ?? "").trim();
  if (!dueDate) throw new PilotoError({ pilotoCode: "FALTA_FECHA" });
  return { amount, dueDate };
}

/**
 * Beneficio que escribe el operador. Meta no acepta saltos de línea ni tabs en una variable (ni más de 4 espacios
 * seguidos: se compactan a uno); el tope de largo es para que se lea bien en la plantilla.
 */
function requireBenefit(input: PilotoTemplateInput): string {
  const benefit = collapseRepeatedSpaces({ text: (input.benefit ?? "").trim() });
  if (!benefit) throw new PilotoError({ pilotoCode: "FALTA_BENEFICIO" });
  if (hasLineBreakOrTab({ text: benefit }) || benefit.length > MAX_PILOTO_BENEFIT_LENGTH) {
    throw new PilotoError({ pilotoCode: "BENEFICIO_INVALIDO" });
  }
  return benefit;
}

/**
 * Meta limita el encabezado a 60 caracteres ya con la variable: "Mañana toca tu pago, no rompas tu racha {{1}}!"
 * ocupa 41, así que ahí solo cabe el primer nombre (el nombre completo va en el body).
 * En BD el nombre viene "PATERNO MATERNO NOMBRE(S)": el primer nombre es la 3ª palabra; con un solo apellido, la última.
 */
function firstNameOf(input: TextInput): string {
  const words = splitWords(input);
  return words[2] ?? words[words.length - 1] ?? "";
}

/**
 * Día −2. Body: {{1}} primer nombre · {{2}} monto sin "$" (el "$" está en el texto) · {{3}} racha · {{4}} beneficio.
 * Sin fecha ni variable en el encabezado; su botón "¿Para qué sirve mi racha?" lo atiende pilotoRacha.flow.
 */
function buildTwoDaysBeforeTemplate(input: PilotoTemplateBuildInput): BuiltPilotoTemplate {
  const { client, template } = input;
  const amount = formatMiles(requireAmount(template));
  const benefit = requireBenefit(template);
  const firstName = firstNameOf({ text: client.name });
  const streak = String(client.streak);
  return {
    bodyParams: [firstName, amount, streak, benefit],
    preview:
      `*¡No rompas tu racha!*\n\n` +
      `Hola _${firstName},_ en *2 días toca tu pago de: $${amount}* 🗓️\n\n` +
      `🔥 Llevas *${streak} pagos* seguidos a tiempo.\n` +
      `Si acumulas pagos en tiempo y forma, aumenta tu racha y con eso puedes desbloquear: *${benefit}* 🎁\n\n` +
      `Mantén tu racha 🔥 y sube de nivel con TandaYa 💪\n` +
      `_Beneficios sujetos a aprobación._`
  };
}

/**
 * Día −1. Encabezado: {{1}} primer nombre. Body: {{1}} nombre · {{2}} monto sin "$" (el "$" está en el texto) ·
 * {{3}} fecha · {{4}} y {{5}} racha (Meta no dejó reutilizar {{4}}: son dos variables con el mismo valor → 5 parámetros).
 */
function buildStreakAlertTemplate(input: PilotoTemplateBuildInput): BuiltPilotoTemplate {
  const { client, template } = input;
  const { amount: amountValue, dueDate } = requireAmountAndDueDate(template);
  const amount = formatMiles(amountValue);
  const streak = String(client.streak);
  const headerText = firstNameOf({ text: client.name });
  return {
    headerText,
    bodyParams: [client.name, amount, dueDate, streak, streak],
    preview:
      `*Mañana toca tu pago, no rompas tu racha ${headerText}!*\n\n` +
      `Hola ${client.name}, mañana toca tu pago de $*${amount}* (vence *${dueDate}*).\n\n` +
      `*🔥 Tu racha: ${streak}*, sigue así!\n\n` +
      `¡Llevas una racha de *${streak} pagos en tiempo y forma*! 🔥 Así es como subes de nivel con TandaYa. No la rompas 💪`
  };
}

/** Día 0. Body: {{1}} nombre · {{2}} monto · {{3}} fecha · {{4}} racha (aparece 2 veces, se manda 1). */
function buildDueDateActionTemplate(input: PilotoTemplateBuildInput): BuiltPilotoTemplate {
  const { client, template } = input;
  const { amount: amountValue, dueDate } = requireAmountAndDueDate(template);
  const amount = formatPesos(amountValue);
  const streak = String(client.streak);
  return {
    bodyParams: [client.name, amount, dueDate, streak],
    preview:
      `*¡No rompas tu racha de pago!*\n\n` +
      `Hola ${client.name}, hoy toca tu pago 💪\n\n` +
      `Monto del pago: ${amount}\n` +
      `Vence: ${dueDate}\n\n` +
      `🔥 Tu racha: ${streak}\n\n` +
      `¡Llevas una racha de ${streak} pagos en tiempo y forma! 🔥 Así es como subes de nivel con TandaYa. ¡Sigue así!`
  };
}

/**
 * Gancho de renovación. Body: {{1}} nombre · {{2}} racha · {{3}} nivel · {{4}} límite sin "$" (el "$" está en el texto).
 * Con límite 0 no hay impulso que ofrecer: mandarle el gancho sería prometerle un crédito que no tiene.
 */
function buildRenewalHookTemplate(input: PilotoTemplateBuildInput): BuiltPilotoTemplate {
  const { client } = input;
  if (client.limit <= 0) throw new PilotoError({ pilotoCode: "RENOVACION_NO_AUTORIZADA" });
  const streak = String(client.streak);
  const level = String(client.level);
  const limit = formatMiles(client.limit);
  return {
    bodyParams: [client.name, streak, level, limit],
    preview:
      `🔥 ${client.name}, *¡Tu siguiente impulso te espera!*\n\n` +
      `🔥 Por tu racha de *${streak} pagos* en tiempo y forma, obtuviste el *Nivel ${level}* con TandaYa y tu cofre digital está casi lleno. 🚀\n\n` +
      `Si renuevas y llegas a *3 créditos seguidos bien pagados*, al tercero *subes* de nivel por tu buen comportamiento y te pueden abrir *mejores condiciones*.\n\n` +
      `💰 Tu nuevo límite disponible: *$${limit}.*\n` +
      `¿Listo para cargar tu siguiente Tanda?`
  };
}

/** Despacha a la plantilla elegida; lanza PilotoError si falta lo que captura el operador. */
export function buildPilotoTemplate(input: PilotoTemplateBuildInput): BuiltPilotoTemplate {
  switch (input.template.name) {
    case "faltan_dos_dias_pago_racha":
      return buildTwoDaysBeforeTemplate(input);
    case "streak_alert":
      return buildStreakAlertTemplate(input);
    case "due_date_action":
      return buildDueDateActionTemplate(input);
    case "prox_credito_gancho":
      return buildRenewalHookTemplate(input);
  }
}
