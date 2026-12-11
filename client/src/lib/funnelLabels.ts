// Textos de la pantalla "Embudo" (spec-14): el nombre de cada etapa, motivo, columna, pestaña, pregunta del bot y de
// quién mueve, más las líneas cortas de la tarjeta y la ficha, los de "Atención personalizada" (estado, tiempo
// esperando, mensajes sin responder y el diálogo de "Atendido") y el aviso de quién mandó el último mensaje (spec-30),
// con el estilo de etiqueta que comparten. Solo texto: qué se puede mover lo decide el servidor.
import { funnelManualLostReasonSchema } from '../schemas/funnel.schema';
import { localDateTime } from './chatDates';
import { CONTACT_BLOCK_REASON_LABELS } from './contactBlock';
import { contactName } from './contactName';
import { LAST_MESSAGE_LABELS } from './conversation';
import { FUNNEL_US_LAST_MESSAGE_NOTICE_AFTER_MS } from './limits';
import type {
  ChangeByLineInput,
  FunnelActorInput,
  FunnelActorKind,
  FunnelAttentionCardStatus,
  FunnelAttentionInput,
  FunnelCardInput,
  FunnelColumnKey,
  FunnelDaysInStageInput,
  FunnelLastMessageNotice,
  FunnelLastMessageNoticeInput,
  FunnelLostReason,
  FunnelMover,
  FunnelPendingLabelInput,
  FunnelPendingMessageInput,
  FunnelProspectDetailInput,
  FunnelStage,
  FunnelTabOption,
  FunnelWaitingInput,
  ProspectStep
} from '../types/funnel.types';
import { kindStyle } from './coverage';
import { formatFechaCita } from './pilotoPanel';
import { joinParts } from './text';

/** Milisegundos de un minuto, para el tiempo esperando atención. */
const MINUTE_MS = 60 * 1000;

/** Milisegundos de una hora, para el tiempo esperando atención. */
const HOUR_MS = 60 * MINUTE_MS;

/** Milisegundos de un día, para contar los días en la etapa y los de espera. */
const DAY_MS = 24 * HOUR_MS;

/** Nombre de cada columna: las etapas, los motivos de Perdido, los clientes cargados y la de asesor. */
export const FUNNEL_COLUMN_LABELS: Readonly<Record<FunnelColumnKey, string>> = {
  NUEVO: 'Nuevo',
  CALIFICANDO: 'Calificando',
  SOLICITUD_COMPLETA: 'Solicitud completa',
  CITA_AGENDADA: 'Cita agendada',
  EN_ANALISIS: 'Visitado / en análisis',
  APROBADO: 'Aprobado',
  CREDITO_COLOCADO: 'Crédito colocado',
  PERDIDO: 'Perdido',
  SIN_COBERTURA: 'Sin cobertura',
  SIN_NEGOCIO: 'Sin negocio',
  NO_ACEPTO_AVISO: 'No aceptó el aviso',
  ABRE_POCOS_DIAS: 'Abre pocos días',
  RECHAZADO_BURO: 'Rechazado en Buró',
  NO_CUMPLE_CONDICIONES: 'No cumplió condiciones',
  DESISTIO: 'Desistió',
  NO_CONTESTA: 'No contesta',
  ...CONTACT_BLOCK_REASON_LABELS,
  CLIENTES_CARGADOS: 'Clientes cargados',
  ASESOR: 'Atención personalizada'
};

/** Pestañas en el orden de la pantalla, con su nombre (WD, spec-14 A4b: la de asesor es "Atención personalizada"). */
export const FUNNEL_TABS: readonly FunnelTabOption[] = [
  { tab: 'prospectos', label: 'Prospectos' },
  { tab: 'clientes', label: 'Clientes' },
  { tab: 'perdidos', label: 'Perdidos' },
  { tab: 'asesor', label: 'Atención personalizada' }
];

/** Etiqueta del estado de una solicitud de atención en su tarjeta (textos de WD, spec-14 A4b). */
export const FUNNEL_ATTENTION_STATUS_LABELS: Readonly<Record<FunnelAttentionCardStatus, string>> = {
  WRITING: 'Escribiendo…',
  QUEUED: 'En espera',
  UNANSWERED: 'Sin contestar'
};

/** Título del diálogo de "Atendido" (texto de WD). */
export const FUNNEL_ATTENDED_TITLE = 'Marcar como atendido';

/** Botón de la tarjeta y del diálogo para confirmar (texto de WD). */
export const FUNNEL_ATTENDED_BUTTON = 'Atendido';

/** Lo que dice el diálogo si la solicitud no trae motivo (cola vieja). */
const FUNNEL_NO_REASON = 'Sin motivo';

/** La etapa Perdido: en "Mover a…" se elige junto con su motivo. */
export const FUNNEL_LOST_STAGE: FunnelStage = 'PERDIDO';

/** Lo que dice la sección "Solicitud" de la ficha si la solicitud no trae nombre completo (spec-31). */
export const FUNNEL_APPLICATION_NO_NAME = 'Sin nombre';

/** Etiqueta de las marcas del expediente en la sección "Solicitud" de la ficha (spec-31). */
export const FUNNEL_APPLICATION_FLAGS_LABEL = 'Marcas:';

/** La etapa "Cita agendada": avanzar a ella solo se hace confirmando la cita (spec-31). */
export const FUNNEL_VISIT_SCHEDULED_STAGE: FunnelStage = 'CITA_AGENDADA';

/** La etapa "Crédito colocado": moverla ahí pide el monto autorizado y la frecuencia (spec-46). */
export const FUNNEL_PLACED_STAGE: FunnelStage = 'CREDITO_COLOCADO';

/**
 * Los 7 motivos de Perdido de "Mover a…", en el orden del diálogo (los del schema, sin repetir la lista). Los del
 * bloqueo no van: solo los pone "Bloquear" (spec-35).
 */
export const FUNNEL_LOST_REASON_OPTIONS: readonly FunnelLostReason[] = funnelManualLostReasonSchema.options;

/** Quién mueve normalmente una columna, como se lee en su encabezado. */
export const FUNNEL_MOVER_LABELS: Readonly<Record<FunnelMover, string>> = { BOT: 'Bot', PANEL: 'Tú' };

/** Quién hizo un cambio (el del equipo se muestra con su usuario). */
const ACTOR_LABELS: Readonly<Record<FunnelActorKind, string>> = { BOT: 'Bot', PANEL: 'Equipo', MIGRACION: 'Acomodo inicial' };

/** Texto de cada pregunta del bot, para "Va en: …". */
const STEP_LABELS: Readonly<Record<ProspectStep, string>> = {
  HAS_BUSINESS: '¿Tiene negocio?',
  BUSINESS_AGE: 'Antigüedad del negocio',
  MAIN_ACTIVITY: 'Actividad principal',
  STATE: 'Estado',
  OTHER_STATE: 'Otro estado',
  CITY: 'Ciudad',
  OTHER_CITY: 'Otra ciudad',
  PRIVACY: 'Aviso de privacidad',
  LOCATION: 'Ubicación',
  AMOUNT: 'Monto',
  TERM: 'Plazo',
  RESULT: 'Resultado',
  BUSINESS_DESCRIPTION: 'Descripción del negocio',
  OPEN_DAYS: 'Días que abre',
  PHOTOS: 'Fotos del negocio',
  FULL_NAME: 'Nombre completo',
  ADDRESS_PROOF: 'Comprobante de domicilio',
  AWAITING_VISIT: 'Esperando la visita',
  DONE: 'Terminó'
};

/** Aviso del diálogo "Mover a…" (texto del diseño aprobado): los eventos a Meta son la tarea C. */
export const FUNNEL_META_NOTICE = 'Algunas etapas (Cita, Aprobado, Colocado) avisarán a Meta cuando se active esa parte. Revisa antes de confirmar.';

/**
 * Título de la tarjeta (spec-16, corrección de WD 2026-12-08): el de `contactName`, el nombre del CSV de créditos o
 * su número. El nombre que dio la persona no es título: va en `statedNameLine`.
 */
export function cardTitle(input: FunnelCardInput): string {
  const { card } = input;
  return contactName({ creditName: card.creditName, waId: card.waId });
}

/** Etiqueta del nombre que la persona dijo, en la tarjeta (spec-16; texto aprobado por WD: "dijo llamarse esta bien"). */
export const FUNNEL_STATED_NAME_LABEL = 'Dijo llamarse';

/**
 * Línea del resumen bajo el título (spec-16): "Dijo llamarse: Ana" con el nombre que dio al pedir atención o, si no,
 * como prospecto; solo si no tiene nombre del CSV (ese ya es el título y gana). `null` = no va la línea.
 */
export function statedNameLine(input: FunnelCardInput): string | null {
  const { card } = input;
  const stated = card.attention?.name ?? card.displayName;
  return card.creditName === null && stated ? `${FUNNEL_STATED_NAME_LABEL}: ${stated}` : null;
}

/**
 * Milisegundos desde `waitingSince` hasta ahora (nunca negativo). Lo usan los días en la etapa, el texto del tiempo y
 * la regla de 24 h.
 */
function elapsedMs(input: FunnelWaitingInput): number {
  return Math.max(0, input.now.getTime() - new Date(input.waitingSince).getTime());
}

/** Días completos desde `waitingSince` hasta ahora, en texto: "1 día" o "N días". */
function daysText(input: FunnelWaitingInput): string {
  const days = Math.floor(elapsedMs(input) / DAY_MS);
  return days === 1 ? '1 día' : `${days} días`;
}

/** Cuánto lleva en la etapa: "Hoy" (menos de un día), "1 día" o "N días". */
export function daysInStageLabel(input: FunnelDaysInStageInput): string {
  const since = { waitingSince: input.stageEnteredAt, now: input.now };
  if (elapsedMs(since) < DAY_MS) return 'Hoy';
  return daysText(since);
}

/** Tiempo desde `waitingSince` hasta ahora: "5 min", "3 h", "1 día" o "2 días". */
function elapsedText(input: FunnelWaitingInput): string {
  const elapsed = elapsedMs(input);
  if (elapsed < HOUR_MS) return `${Math.floor(elapsed / MINUTE_MS)} min`;
  if (elapsed < DAY_MS) return `${Math.floor(elapsed / HOUR_MS)} h`;
  return daysText(input);
}

/** Cuánto lleva esperando atención: "Esperando 5 min", "Esperando 3 h" o "Esperando 2 días" (textos de WD). */
export function waitingLabel(input: FunnelWaitingInput): string {
  return `Esperando ${elapsedText(input)}`;
}

/** Estilo de etiqueta de la tarjeta (píldora): lo comparten el estado de atención y el aviso del último mensaje. */
export const FUNNEL_TAG_CLASS = 'tw:rounded-full tw:bg-column tw:px-2 tw:py-0.5 tw:font-medium';

/**
 * Aviso de quién mandó el último mensaje (spec-30, textos aprobados por WD): si fue el cliente, siempre, en rojo
 * ("💬 Cliente · espera respuesta hace 3 h"); si fuimos nosotros, solo con más de
 * `FUNNEL_US_LAST_MESSAGE_NOTICE_AFTER_MS`, en gris ("↩️ Nosotros · sin respuesta del cliente hace 2 días"). Sin
 * último mensaje, o nuestro y reciente, `null`.
 */
export function lastMessageNotice(input: FunnelLastMessageNoticeInput): FunnelLastMessageNotice | null {
  const { lastMessage, now } = input;
  if (!lastMessage) return null;
  const since = { waitingSince: lastMessage.at, now };
  const elapsed = elapsedText(since);
  if (lastMessage.from === 'CLIENT') return { text: `💬 Cliente · espera respuesta hace ${elapsed}`, toneClass: 'tw:text-danger' };
  if (elapsedMs(since) <= FUNNEL_US_LAST_MESSAGE_NOTICE_AFTER_MS) return null;
  return { text: `↩️ Nosotros · sin respuesta del cliente hace ${elapsed}`, toneClass: 'tw:text-muted' };
}

/** Títulos del resumen de atención (spec-14 A6c, textos aprobados por WD): lo que pidió y lo que escribió después. */
export const FUNNEL_ATTENTION_SUMMARY_TITLES = { asked: 'Pidió', wroteAfter: 'Después escribió' } as const;

/** Lo que se muestra de un mensaje sin responder que no es texto y cuyo tipo no tiene etiqueta. */
export const FUNNEL_UNKNOWN_MESSAGE_LABEL = 'Mensaje';

/**
 * Un mensaje sin responder en texto (spec-14 A6c): su texto o caption; si no trae, la etiqueta de su tipo de la lista
 * de chats ("📷 Foto", "🎤 Audio"…); si el tipo no tiene etiqueta, "Mensaje".
 */
export function pendingMessageText(input: FunnelPendingMessageInput): string {
  const { type, text } = input.message;
  return text ?? LAST_MESSAGE_LABELS[type] ?? FUNNEL_UNKNOWN_MESSAGE_LABEL;
}

/** Texto de la tarjeta de atención cuando ya se le respondió todo (spec-14 A6b, texto aprobado por WD). */
export const FUNNEL_ANSWERED_LABEL = 'Respondido';

/**
 * Mensajes sin responder (spec-14 A6b, textos aprobados por WD): "1 mensaje sin responder · hace 5 min" o "3 mensajes
 * sin responder · hace 2 h", contando desde el más viejo; "Respondido" si no tiene.
 */
export function pendingLabel(input: FunnelPendingLabelInput): string {
  const { pending, now } = input;
  if (!pending) return FUNNEL_ANSWERED_LABEL;
  const messages = pending.count === 1 ? '1 mensaje sin responder' : `${pending.count} mensajes sin responder`;
  return `${messages} · hace ${elapsedText({ waitingSince: pending.oldestAt, now })}`;
}

/** Motivo completo de la solicitud, o "Sin motivo" si no lo dio (para el diálogo de "Atendido"). */
export function attentionReasonText(input: FunnelAttentionInput): string {
  return input.attention.reason ?? FUNNEL_NO_REASON;
}

/** Quién hizo el cambio: su usuario si fue el equipo. */
export function actorLabel(input: FunnelActorInput): string {
  return input.actor.username ?? ACTOR_LABELS[input.actor.kind];
}

/** La línea chica de un renglón de historial (embudo y bloqueos): "quién · fecha y hora". */
export function changeByLine(input: ChangeByLineInput): string {
  return `${actorLabel(input)} · ${localDateTime({ date: input.at })}`;
}

/**
 * Línea de cobertura de la tarjeta (spec-32): "Ciudad · Zona · Con cobertura", con lo que tenga. Ciudad y zona solo
 * si ya mandó su ubicación (si no, solo el tipo, como antes); `null` si no hay nada.
 */
export function coverageLine(input: FunnelProspectDetailInput): string | null {
  const { coverageKind, coverageCityName, coverageZoneName, businessLocation } = input.prospect;
  const kind = coverageKind ? kindStyle({ kind: coverageKind }).label : null;
  const place = businessLocation ? [coverageCityName, coverageZoneName] : [];
  return joinParts({ parts: [...place, kind] });
}

/** En qué pregunta va ("Va en: Fotos del negocio"), o `null` si nunca fue prospecto. */
export function stepLine(input: FunnelProspectDetailInput): string | null {
  const { step } = input.prospect;
  return step ? `Va en: ${STEP_LABELS[step]}` : null;
}

/** Día de la visita ("Visita: vie 30 oct 2026"), o `null` si no tiene. */
export function visitLine(input: FunnelProspectDetailInput): string | null {
  const { visitDate } = input.prospect;
  return visitDate ? `Visita: ${formatFechaCita({ date: visitDate })}` : null;
}
