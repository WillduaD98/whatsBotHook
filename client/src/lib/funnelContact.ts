// Textos y datos de la vista "Detalles del contacto" del Embudo (spec-14 A5b, textos aprobados por WD el 2026-12-07):
// títulos, pestañas del celular, el color del recuadro de atención, los datos de "Datos del prospecto" ya en texto (con
// el link "Ver en mapa" del negocio, spec-28), la línea de la tarjeta de prospecto (A6c) y el estilo de los botones y
// de las opciones como radio de sus diálogos.
// Solo texto: lo que se muestra lo decide el servidor.
import type { BusinessAge } from '../types/prospect.types';
import type { FunnelAttentionCardStatus, FunnelProspectDetailInput } from '../types/funnel.types';
import type {
  FunnelAnswerRow,
  FunnelAnswersInput,
  FunnelContactPaneOption,
  FunnelMoneyInput,
  FunnelTermInput,
  FunnelYesNoInput,
  RadioOptionClassInput
} from '../types/funnelDetail.types';
import { BUTTON_BASE_CLASS } from './buttons';
import { GOOGLE_MAPS_LINK_TEXT, googleMapsPointUrl } from './googleMaps';
import { formatPesos } from './pilotoPanel';
import { openDaysText } from './prospect';
import { joinParts } from './text';

/** Título de la vista. */
export const FUNNEL_CONTACT_TITLE = 'Detalles del contacto';

/** Nombre accesible de la flecha para volver al tablero. */
export const FUNNEL_BACK_TO_BOARD = 'Volver al tablero';

/** Las pestañas del celular, en orden. */
export const FUNNEL_CONTACT_PANES: readonly FunnelContactPaneOption[] = [
  { pane: 'ficha', label: 'Ficha' },
  { pane: 'chat', label: 'Chat' }
];

/** Título del bloque de lo que contestó el prospecto. */
export const FUNNEL_ANSWERS_TITLE = 'Datos del prospecto';

/** Subtítulos de las secciones de la ficha. */
export const FUNNEL_SECTION_TITLES = { location: 'Ubicación', business: 'Negocio', history: 'Historial', application: 'Solicitud' } as const;

/** Botón de la sección "Solicitud" que abre la ventana para elegir el día de la visita (spec-31). */
export const FUNNEL_CONFIRM_VISIT_BUTTON = 'Confirmar cita';

/** Botón de la sección "Solicitud" que cambia el día de una cita agendada (spec-45, texto de WD). */
export const FUNNEL_RESCHEDULE_BUTTON = 'Reagendar';

/** Etiqueta de la campaña con que llegó. */
export const FUNNEL_CAMPAIGN_LABEL = 'Campaña:';

/** Etiqueta de la cobertura en "Ubicación". */
export const FUNNEL_COVERAGE_LABEL = 'Cobertura';

/** Etiqueta del renglón con el punto del negocio en "Ubicación" (WD, spec-28). */
export const FUNNEL_BUSINESS_LOCATION_LABEL = 'Negocio';

/** Aviso al lado de "Negocio" cuando la ubicación cayó fuera de la ciudad que eligió (WD, spec-28). */
export const FUNNEL_OUTSIDE_CITY_NOTE = 'fuera de la ciudad que eligió';

/** Lo que se muestra en un dato que no contestó. */
export const FUNNEL_NO_DATA = 'Sin dato';

/** Lo que se muestra en la columna del chat si la persona todavía no ha escrito. */
export const FUNNEL_NO_CHAT = 'Esta persona todavía no tiene chat.';

/** Estilo de los botones con borde del embudo ("Mover a…", "Atendido"): la base (A6d), 44 px de alto y foco visible. */
export const FUNNEL_OUTLINE_BUTTON_CLASS = `${BUTTON_BASE_CLASS} tw:flex tw:min-h-11 tw:items-center tw:justify-center tw:gap-2 tw:rounded-lg tw:border tw:border-line-strong tw:bg-transparent tw:px-4 tw:text-sm tw:text-ink tw:hover:border-accent tw:focus-visible:outline-2 tw:focus-visible:outline-accent`;

/**
 * Estilo de una opción como radio de los diálogos del embudo ("Mover a…" y el motivo de "Bloquear", spec-35): 44 px
 * o más de alto (fácil de tocar en el celular), resaltada con el acento cuando está elegida.
 */
export function radioOptionClass(input: RadioOptionClassInput): string {
  const tone = input.checked ? 'tw:border-accent tw:bg-stale' : 'tw:border-line-strong';
  return `tw:flex tw:min-h-11 tw:cursor-pointer tw:items-center tw:gap-2.5 tw:rounded-lg tw:border tw:px-3 tw:text-sm ${tone}`;
}

/** Color del recuadro de atención: azul "En espera", gris "Escribiendo…", rojo "Sin contestar" (WD). */
export const FUNNEL_ATTENTION_TONES: Readonly<Record<FunnelAttentionCardStatus, string>> = {
  QUEUED: 'tw:border-accent tw:text-accent-light',
  WRITING: 'tw:border-line-strong tw:text-muted',
  UNANSWERED: 'tw:border-danger tw:text-danger'
};

/** Texto de cada antigüedad del negocio (igual que en la lista de WhatsApp). */
const BUSINESS_AGE_LABELS: Readonly<Record<BusinessAge, string>> = {
  MENOS_6_MESES: 'Menos de 6 meses',
  DE_6_A_12_MESES: 'De 6 a 12 meses',
  DE_1_A_3_ANOS: 'De 1 a 3 años',
  MAS_DE_3_ANOS: 'Más de 3 años'
};

/** Una cantidad en pesos ("$5,000.00"), o `null` si no la contestó. */
function moneyText(input: FunnelMoneyInput): string | null {
  return input.amount === null ? null : formatPesos({ monto: input.amount });
}

/** El plazo ("16 semanas"), o `null` si no lo contestó. */
function termText(input: FunnelTermInput): string | null {
  return input.termWeeks === null ? null : `${input.termWeeks} semanas`;
}

/**
 * La línea de la tarjeta de prospecto (spec-14 A6c): lo que contestó al bot, "monto · plazo · ciudad · a qué se
 * dedica"; lo que falte se omite. `null` si no contestó nada de eso. Si ya mandó su ubicación, la ciudad elegida no va
 * aquí: la línea de cobertura ya dice la ciudad de su zona (spec-32, WD "A").
 */
export function prospectSummaryLine(input: FunnelProspectDetailInput): string | null {
  const { amount, termWeeks, cityName, businessDescription, businessLocation } = input.prospect;
  const chosenCity = businessLocation ? null : cityName;
  return joinParts({ parts: [moneyText({ amount }), termText({ termWeeks }), chosenCity, businessDescription] });
}

/** "Sí" o "No", o `null` si no contestó. */
function yesNoText(input: FunnelYesNoInput): string | null {
  if (input.answer === null) return null;
  return input.answer ? 'Sí' : 'No';
}

/** Las 3 filas del crédito (lista tipo recibo, spec-14 A6a): "Monto", "Plazo" y "Pago semanal". */
export function loanRows(input: FunnelAnswersInput): FunnelAnswerRow[] {
  const { amount, termWeeks, weeklyPayment } = input.answers;
  return [
    { label: 'Monto', value: moneyText({ amount }) },
    { label: 'Plazo', value: termText({ termWeeks }) },
    { label: 'Pago semanal', value: moneyText({ amount: weeklyPayment }) }
  ];
}

/**
 * El renglón "Negocio" de "Ubicación" (spec-28): el link "Ver en mapa" al punto que mandó por WhatsApp ("Sin dato" si
 * no lo ha mandado) y, si cayó fuera de la ciudad que eligió, el aviso al lado.
 */
function businessLocationRow(input: FunnelAnswersInput): FunnelAnswerRow {
  const { businessLocation, outsideChosenCity } = input.answers;
  const note = outsideChosenCity ? FUNNEL_OUTSIDE_CITY_NOTE : undefined;
  if (businessLocation === null) return { label: FUNNEL_BUSINESS_LOCATION_LABEL, value: null, note };
  const href = googleMapsPointUrl({ point: businessLocation });
  return { label: FUNNEL_BUSINESS_LOCATION_LABEL, value: GOOGLE_MAPS_LINK_TEXT, href, note };
}

/** Los datos de "Ubicación": estado, ciudad y el negocio en el mapa (la cobertura va aparte, como etiqueta). */
export function locationRows(input: FunnelAnswersInput): FunnelAnswerRow[] {
  const { stateName, cityName } = input.answers;
  return [
    { label: 'Estado', value: stateName },
    { label: 'Ciudad', value: cityName },
    businessLocationRow(input)
  ];
}

/** Los 5 datos de "Negocio". */
export function businessRows(input: FunnelAnswersInput): FunnelAnswerRow[] {
  const { hasBusiness, businessDescription, businessAge, isMainActivity, openDays } = input.answers;
  return [
    { label: '¿Tiene negocio?', value: yesNoText({ answer: hasBusiness }) },
    { label: 'A qué se dedica', value: businessDescription },
    { label: 'Antigüedad del negocio', value: businessAge ? BUSINESS_AGE_LABELS[businessAge] : null },
    { label: '¿Es su actividad principal?', value: yesNoText({ answer: isMainActivity }) },
    { label: 'Días que abre', value: openDays ? openDaysText({ openDays }) : null }
  ];
}
