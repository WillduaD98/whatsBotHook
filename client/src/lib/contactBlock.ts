// Textos del bloqueo de contactos en el panel (spec-35): el nombre de cada motivo, el sello rojo ("🚫 Bloqueado ·
// motivo", y si lo detectó el sistema, "· detectado automáticamente"), los del diálogo "Bloquear" / "Desbloquear", los
// renglones del historial, el sello de la tarjeta y la ficha (bloqueo o marca de atención) y los del aviso de morosos
// detectados. Solo texto: no importa lib/funnelLabels.ts (que toma de aquí los nombres de los motivos) ni
// lib/conversation.ts (que pone el sello en el chat).
import { contactBlockReasonSchema } from '../schemas/contactBlock.schema';
import type {
  AutoBlockNoticeTextInput,
  ContactBlockAction,
  ContactBlockChangeInput,
  ContactBlockReason,
  ContactBlockSealInput,
  ContactSeal
} from '../types/contactBlock.types';
import type { FunnelCardInput } from '../types/funnel.types';
import { AUTO_BLOCK_NOTICE_DAYS } from './limits';

/** Nombre de cada motivo de bloqueo; es también el de su columna en Perdidos. */
export const CONTACT_BLOCK_REASON_LABELS: Readonly<Record<ContactBlockReason, string>> = {
  CLIENTE_MOROSO: 'Cliente moroso',
  SOSPECHA_FRAUDE: 'Sospecha de fraude'
};

/** Los motivos en el orden del diálogo (los del schema, sin repetir la lista). */
export const CONTACT_BLOCK_REASON_OPTIONS: readonly ContactBlockReason[] = contactBlockReasonSchema.options;

/** Botón y título del diálogo de cada acción. */
export const CONTACT_BLOCK_ACTION_LABELS: Readonly<Record<ContactBlockAction, string>> = {
  block: 'Bloquear',
  unblock: 'Desbloquear'
};

/** Texto del botón mientras se manda, por acción. */
export const CONTACT_BLOCK_SAVING_LABELS: Readonly<Record<ContactBlockAction, string>> = {
  block: 'Bloqueando…',
  unblock: 'Desbloqueando…'
};

/** Qué pasa al confirmar cada acción, para leerlo antes en el diálogo. */
export const CONTACT_BLOCK_EFFECT_TEXT: Readonly<Record<ContactBlockAction, string>> = {
  block:
    'Pasa a Perdido con este motivo y ya no puede pedir crédito: si lo intenta, recibe un mensaje neutro como mucho una vez al día. Se cancela su cita si tenía y no se le mandan eventos a Meta. Si ya es cliente, puede seguir pagando y mandando comprobantes.',
  unblock: 'Ya puede volver a pedir crédito. Sigue en Perdido: si hace falta, muévelo con "Mover a…".'
};

/** Etiqueta del campo de la nota interna (no la ve el cliente). */
export const CONTACT_BLOCK_NOTE_LABEL = 'Nota interna (opcional)';

/** Título de la sección del historial de bloqueos en la ficha. */
export const CONTACT_BLOCK_HISTORY_TITLE = 'Bloqueos';

/** Mensaje si bloquear o desbloquear falla sin texto del servidor. */
export const CONTACT_BLOCK_ERROR_MESSAGE = 'Error al guardar el bloqueo';

/** Mensaje si el aviso de morosos detectados no carga o llega con una forma inesperada. */
export const AUTO_BLOCK_NOTICE_ERROR_MESSAGE = 'Error al cargar el aviso de morosos detectados';

/** El sello rojo: "🚫 Bloqueado · Cliente moroso", y "· detectado automáticamente" si lo puso el sistema. */
export function contactBlockSealText(input: ContactBlockSealInput): string {
  const { block } = input;
  const base = `🚫 Bloqueado · ${CONTACT_BLOCK_REASON_LABELS[block.reason]}`;
  return block.source === 'AUTO' ? `${base} · detectado automáticamente` : base;
}

/**
 * Textos de la marca de atención (WD 2026-12-10: un moroso que el equipo desbloqueó a mano volvió a pedir crédito; no
 * se bloquea, pero hay que revisarlo). Aprobados por WD (2026-12-10); solo viven aquí.
 */
export const CONTACT_BLOCK_ATTENTION_TEXTS = {
  seal: '⚠️ Atención · moroso desbloqueado volvió a pedir crédito',
  history: 'Atención: volvió a pedir crédito con pagos atrasados (no se bloqueó porque lo habían desbloqueado)',
  notBlocked: 'no bloqueado'
} as const;

/** El sello de la tarjeta y la ficha: el rojo si está bloqueado, el de atención si solo tiene la marca, o `null`. */
export function contactSealOf(input: FunnelCardInput): ContactSeal | null {
  const { block, blockAttention } = input.card;
  if (block) return { tone: 'BLOCK', text: contactBlockSealText({ block }) };
  if (blockAttention) return { tone: 'ATTENTION', text: CONTACT_BLOCK_ATTENTION_TEXTS.seal };
  return null;
}

/** El renglón principal de un cambio del historial: "Bloqueado: Cliente moroso", "Desbloqueado (era: …)" o la marca. */
export function contactBlockChangeText(input: ContactBlockChangeInput): string {
  const { change } = input;
  const reason = CONTACT_BLOCK_REASON_LABELS[change.reason];
  if (change.action === 'ATTENTION') return CONTACT_BLOCK_ATTENTION_TEXTS.history;
  if (change.action === 'UNBLOCK') return `Desbloqueado (era: ${reason})`;
  return change.source === 'AUTO' ? `Bloqueado: ${reason} · detectado automáticamente` : `Bloqueado: ${reason}`;
}

/** El resumen del aviso: cuántos morosos detectó el sistema en los últimos días (bloqueados o solo marcados). */
export function autoBlockNoticeSummary(input: AutoBlockNoticeTextInput): string {
  const { total } = input.notice;
  const who = total === 1 ? '1 contacto moroso' : `${total} contactos morosos`;
  return `El sistema detectó ${who} que volvieron a escribir en los últimos ${AUTO_BLOCK_NOTICE_DAYS} días. Revisa sus fichas:`;
}
