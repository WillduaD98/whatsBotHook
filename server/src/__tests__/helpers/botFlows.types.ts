// Types de los tests de los flows de atención personalizada y menú principal (spec-08 paso 1a.1, spec-14 A4a). Solo
// types (CLAUDE.md §2).
import type { AttentionMessageInput, QueueEscapeInput } from '../../types/attention.types.js';

/**
 * Lo que cambia por caso en la entrada de `handleQueueEscapes`. Lo que no se da sale de un mensaje de texto cualquiera
 * sin botón.
 */
export type QueueEscapeCaseInput = Partial<QueueEscapeInput>;

/** Lo que cambia por caso en un mensaje para el flujo de atención (texto, tipo o botón). */
export type AttentionMessageCaseInput = Partial<Pick<AttentionMessageInput, 'type' | 'text' | 'interactiveBtnId'>>;

/** Entrada de `queuedWith` (attentionRejectedProof.flow.test.ts): el motivo con que queda la solicitud en la cola. */
export type QueuedAttentionInput = {
  reason: string;
};
