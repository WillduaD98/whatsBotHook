// Mensajes del bot de prospectos que llevan datos (spec-11 y spec-12): las listas de estados, ciudades, tiempo del
// negocio, montos, plazos y días que abre, el resultado de la calculadora (T10), y la lectura de la opción que tocó el
// prospecto. Cada lista se arma y se lee con las mismas opciones (una sola fuente del id). Puro: los textos fijos
// vienen de shared/prospectMessages.constants.ts y shared/prospectApplicationMessages.constants.ts.
import { PLAZOS_SEMANAS } from "../shared/clienteCredito.constants.js";
import { WHATSAPP_LIST_ROW_TITLE_MAX_LENGTH } from "../shared/limits.constants.js";
import { BUSINESS_AGES, OFFERED_OPEN_DAYS, PROSPECT_AMOUNTS, PROSPECT_REPLY_IDS, PROSPECT_ROW_PREFIXES } from "../shared/prospect.constants.js";
import { OPEN_DAYS_LIST_BUTTON, OPEN_DAYS_TEXT, OPEN_DAYS_TITLES } from "../shared/prospectApplicationMessages.constants.js";
import {
  AMOUNT_LIST_BUTTON,
  AMOUNT_TEXT,
  BUSINESS_AGE_LIST_BUTTON,
  BUSINESS_AGE_TEXT,
  BUSINESS_AGE_TITLES,
  CITY_LIST_BUTTON,
  CITY_TEXT,
  OTHER_CITY_TITLE,
  OTHER_STATE_TITLE,
  RESULT_CAT_BY_TERM,
  RESULT_DISCLAIMER_TEXT,
  STATE_LIST_BUTTON,
  STATE_TEXT,
  TERM_LIST_BUTTON,
  TERM_ROW_SUFFIX,
  TERM_TEXT
} from "../shared/prospectMessages.constants.js";
import type { PlazoSemanas } from "../types/clienteCredito.types.js";
import type { CoverageAreaLean, CoverageCityLean, CoverageStateLean } from "../types/coverage.types.js";
import type {
  AreaOptionsInput,
  BusinessAge,
  CityFromReplyInput,
  CityListInput,
  ItemFromReplyInput,
  OfferedOpenDays,
  ProspectAmount,
  ProspectReplyIdInput,
  ReplyOption,
  ReplyOptionsInput,
  ReplyRowIdInput,
  ResultTextInput,
  StateFromReplyInput,
  StateListInput
} from "../types/prospect.types.js";
import type { WhatsAppListInput, WhatsAppListRow } from "../types/whatsapp.types.js";
import { formatPesos } from "../utils/money.js";

/** Id de una opción de lista: su prefijo y su valor. */
function replyRowId(input: ReplyRowIdInput): string {
  return `${input.prefix}${input.value}`;
}

/** Las opciones como filas de la lista de WhatsApp (la descripción solo si la opción la trae). */
function toListRows<TItem>(input: ReplyOptionsInput<TItem>): WhatsAppListRow[] {
  return input.options.map((option) => ({
    id: replyRowId({ prefix: input.prefix, value: option.key }),
    title: option.title,
    ...(option.description && { description: option.description })
  }));
}

/** Lo que representa la opción que tocó, o `null` si el id no es de esta lista (o ya no se ofrece). */
function itemFromReply<TItem>(input: ItemFromReplyInput<TItem>): TItem | null {
  const chosen = input.options.find((option) => replyRowId({ prefix: input.prefix, value: option.key }) === input.buttonId);
  return chosen ? chosen.item : null;
}

/**
 * Opciones de estados o ciudades. El título se recorta al límite de Meta (sin dejar un espacio al final); si se
 * recortó, el nombre completo va en la descripción.
 */
function areaOptions<TArea extends CoverageAreaLean>(input: AreaOptionsInput<TArea>): ReplyOption<TArea>[] {
  return input.areas.map((area) => {
    const title = area.name.slice(0, WHATSAPP_LIST_ROW_TITLE_MAX_LENGTH).trimEnd();
    return { key: String(area._id), item: area, title, ...(title !== area.name && { description: area.name }) };
  });
}

/** Opciones de T3: las respuestas del tiempo del negocio. */
function businessAgeOptions(): ReplyOption<BusinessAge>[] {
  return BUSINESS_AGES.map((age) => ({ key: age, item: age, title: BUSINESS_AGE_TITLES[age] }));
}

/** Opciones de T8: los montos del catálogo ("$5,000"). */
function amountOptions(): ReplyOption<ProspectAmount>[] {
  return PROSPECT_AMOUNTS.map((amount) => ({ key: amount, item: amount, title: formatPesos(amount) }));
}

/** Opciones de T9: los plazos de siempre ("8 semanas"). */
function termOptions(): ReplyOption<PlazoSemanas>[] {
  return PLAZOS_SEMANAS.map((weeks) => ({ key: weeks, item: weeks, title: `${weeks} ${TERM_ROW_SUFFIX}` }));
}

/** Opciones de N2: los días que abre el negocio que se ofrecen hoy (spec-20; "Otros días" ya no). */
function openDaysOptions(): ReplyOption<OfferedOpenDays>[] {
  return OFFERED_OPEN_DAYS.map((days) => ({ key: days, item: days, title: OPEN_DAYS_TITLES[days] }));
}

/** T5: los estados del panel más "Otro estado". */
export function buildStateList(input: StateListInput): WhatsAppListInput {
  const rows = toListRows({ prefix: PROSPECT_ROW_PREFIXES.STATE, options: areaOptions({ areas: input.states }) });
  return {
    bodyText: STATE_TEXT,
    buttonText: STATE_LIST_BUTTON,
    rows: [...rows, { id: PROSPECT_REPLY_IDS.OTHER_STATE, title: OTHER_STATE_TITLE }]
  };
}

/** T6: las ciudades del estado elegido más "Otra ciudad". */
export function buildCityList(input: CityListInput): WhatsAppListInput {
  const rows = toListRows({ prefix: PROSPECT_ROW_PREFIXES.CITY, options: areaOptions({ areas: input.cities }) });
  return {
    bodyText: CITY_TEXT,
    buttonText: CITY_LIST_BUTTON,
    rows: [...rows, { id: PROSPECT_REPLY_IDS.OTHER_CITY, title: OTHER_CITY_TITLE }]
  };
}

/** T3: el tiempo del negocio. */
export function buildBusinessAgeList(): WhatsAppListInput {
  const rows = toListRows({ prefix: PROSPECT_ROW_PREFIXES.AGE, options: businessAgeOptions() });
  return { bodyText: BUSINESS_AGE_TEXT, buttonText: BUSINESS_AGE_LIST_BUTTON, rows };
}

/** T8: los montos del catálogo. */
export function buildAmountList(): WhatsAppListInput {
  const rows = toListRows({ prefix: PROSPECT_ROW_PREFIXES.AMOUNT, options: amountOptions() });
  return { bodyText: AMOUNT_TEXT, buttonText: AMOUNT_LIST_BUTTON, rows };
}

/** T9: los plazos. */
export function buildTermList(): WhatsAppListInput {
  const rows = toListRows({ prefix: PROSPECT_ROW_PREFIXES.TERM, options: termOptions() });
  return { bodyText: TERM_TEXT, buttonText: TERM_LIST_BUTTON, rows };
}

/** N2: los días que abre el negocio (spec-12). */
export function buildOpenDaysList(): WhatsAppListInput {
  const rows = toListRows({ prefix: PROSPECT_ROW_PREFIXES.DAYS, options: openDaysOptions() });
  return { bodyText: OPEN_DAYS_TEXT, buttonText: OPEN_DAYS_LIST_BUTTON, rows };
}

/**
 * T10: el estimado con monto, plazo y pago en pesos ("$5,000", "$750"), la línea del CAT del plazo elegido y el aviso
 * de la visita.
 */
export function buildResultText(input: ResultTextInput): string {
  const { amount, termWeeks, weeklyPayment } = input;
  const estimate = `Con *${formatPesos(amount)}* a *${termWeeks} ${TERM_ROW_SUFFIX}*, tu pago sería de *${formatPesos(weeklyPayment)} por semana*.`;
  const catLine = `CAT promedio *${RESULT_CAT_BY_TERM[termWeeks]}*% sin IVA, para fines informativos y de comparación.`;
  return `${estimate}\n\n${catLine}\n${RESULT_DISCLAIMER_TEXT}`;
}

/** Respuesta de T3 que tocó, o `null` si no es una de la lista. */
export function businessAgeFromReply(input: ProspectReplyIdInput): BusinessAge | null {
  return itemFromReply({ prefix: PROSPECT_ROW_PREFIXES.AGE, options: businessAgeOptions(), buttonId: input.buttonId });
}

/** Monto de T8 que tocó, o `null` si no es uno de la lista. */
export function amountFromReply(input: ProspectReplyIdInput): ProspectAmount | null {
  return itemFromReply({ prefix: PROSPECT_ROW_PREFIXES.AMOUNT, options: amountOptions(), buttonId: input.buttonId });
}

/** Plazo de T9 que tocó, o `null` si no es uno de la lista. */
export function termFromReply(input: ProspectReplyIdInput): PlazoSemanas | null {
  return itemFromReply({ prefix: PROSPECT_ROW_PREFIXES.TERM, options: termOptions(), buttonId: input.buttonId });
}

/** Respuesta de N2 que tocó, o `null` si no es una de la lista de hoy (una fila "Otros días" de una lista vieja, también). */
export function openDaysFromReply(input: ProspectReplyIdInput): OfferedOpenDays | null {
  return itemFromReply({ prefix: PROSPECT_ROW_PREFIXES.DAYS, options: openDaysOptions(), buttonId: input.buttonId });
}

/** Estado de T5 que tocó, buscado entre los que hoy se ofrecen; `null` si ya no está. */
export function stateFromReply(input: StateFromReplyInput): CoverageStateLean | null {
  return itemFromReply({ prefix: PROSPECT_ROW_PREFIXES.STATE, options: areaOptions({ areas: input.states }), buttonId: input.buttonId });
}

/** Ciudad de T6 que tocó, buscada entre las que hoy se ofrecen; `null` si ya no está. */
export function cityFromReply(input: CityFromReplyInput): CoverageCityLean | null {
  return itemFromReply({ prefix: PROSPECT_ROW_PREFIXES.CITY, options: areaOptions({ areas: input.cities }), buttonId: input.buttonId });
}
