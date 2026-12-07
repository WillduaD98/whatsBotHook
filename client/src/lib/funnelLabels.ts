// Textos de la pantalla "Embudo" (spec-14): el nombre de cada etapa, motivo, columna, pestaña, pregunta del bot y de
// quién mueve, más las líneas cortas de la tarjeta y la ficha. Solo texto: qué se puede mover lo decide el servidor.
import { funnelLostReasonSchema } from '../schemas/funnel.schema';
import type {
  FunnelActorInput,
  FunnelActorKind,
  FunnelCardInput,
  FunnelColumnKey,
  FunnelDaysInStageInput,
  FunnelLostReason,
  FunnelMover,
  FunnelProspectDetailInput,
  FunnelStage,
  FunnelTabOption,
  ProspectStep
} from '../types/funnel.types';
import { kindStyle } from './coverage';
import { formatFechaCita, formatPesos } from './pilotoPanel';

/** Milisegundos de un día, para contar los días en la etapa. */
const DAY_MS = 24 * 60 * 60 * 1000;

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
  RECHAZADO_BURO: 'Rechazado en Buró',
  DESISTIO: 'Desistió',
  NO_CONTESTA: 'No contesta',
  CLIENTES_CARGADOS: 'Clientes cargados',
  ASESOR: 'Con asesor'
};

/** Pestañas en el orden de la pantalla, con su nombre (WD: la de asesor se llama "Asesor"). */
export const FUNNEL_TABS: readonly FunnelTabOption[] = [
  { tab: 'prospectos', label: 'Prospectos' },
  { tab: 'clientes', label: 'Clientes' },
  { tab: 'perdidos', label: 'Perdidos' },
  { tab: 'asesor', label: 'Asesor' }
];

/** La etapa Perdido: en "Mover a…" se elige junto con su motivo. */
export const FUNNEL_LOST_STAGE: FunnelStage = 'PERDIDO';

/** Los 6 motivos de Perdido en el orden del diálogo (los del schema, sin repetir la lista). */
export const FUNNEL_LOST_REASON_OPTIONS: readonly FunnelLostReason[] = funnelLostReasonSchema.options;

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

/** Nombre de la tarjeta: el que dio como prospecto o, si no, su número. */
export function cardTitle(input: FunnelCardInput): string {
  return input.card.displayName ?? `+${input.card.waId}`;
}

/** Cuánto lleva en la etapa: "Hoy", "1 día" o "N días". */
export function daysInStageLabel(input: FunnelDaysInStageInput): string {
  const days = Math.floor((input.now.getTime() - new Date(input.stageEnteredAt).getTime()) / DAY_MS);
  if (days <= 0) return 'Hoy';
  return days === 1 ? '1 día' : `${days} días`;
}

/** Quién hizo el cambio: su usuario si fue el equipo. */
export function actorLabel(input: FunnelActorInput): string {
  return input.actor.username ?? ACTOR_LABELS[input.actor.kind];
}

/** Monto y plazo ("$5,000.00 · 12 sem"), o `null` si aún no los contesta. */
export function amountLine(input: FunnelProspectDetailInput): string | null {
  const { amount, termWeeks } = input.prospect;
  if (amount === null) return null;
  return termWeeks === null ? formatPesos({ monto: amount }) : `${formatPesos({ monto: amount })} · ${termWeeks} sem`;
}

/** Zona de cobertura, o `null` si no la tiene. */
export function coverageLine(input: FunnelProspectDetailInput): string | null {
  const { coverageKind } = input.prospect;
  return coverageKind ? kindStyle({ kind: coverageKind }).label : null;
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
