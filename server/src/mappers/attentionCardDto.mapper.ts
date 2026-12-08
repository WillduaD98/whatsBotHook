// La solicitud de atención en la tarjeta del tablero (spec-14 A4a/A6b/A6c): su DTO, desde cuándo cuentan sus mensajes
// sin responder, los pendientes por teléfono (con su texto o caption, sin etiquetas) y el orden de la columna (primero
// las que tienen pendientes). Puro.
import type {
  AttentionPending,
  AttentionPendingDto,
  AttentionPendingDtoInput,
  AttentionPendingMessage,
  AttentionPendingRowsInput,
  PendingMessageRowInput,
  PendingTextInput
} from "../types/attention.types.js";
import type {
  AsesorConversationLean,
  AttentionCardDtoInput,
  FunnelAttentionCardDto,
  FunnelAttentionCardStatus,
  PendingReferenceInput,
  SortAttentionConversationsInput
} from "../types/funnelBoard.types.js";
import type { WaId } from "../types/whatsapp.types.js";

/** Estado de la tarjeta: "Sin contestar" si tiene la marca; si no, escribiendo o en espera (la cola vieja, en espera). */
function attentionCardStatus(input: AttentionCardDtoInput): FunnelAttentionCardStatus {
  const { attention } = input.conversation;
  if (attention?.unansweredAt) return "UNANSWERED";
  return attention?.status === "WRITING" ? "WRITING" : "QUEUED";
}

/**
 * Los pendientes como los recibe el panel (fechas en ISO): cuántos, desde cuándo y el más nuevo; en la ficha
 * (`withMessages`), también la lista. `null` si no tiene.
 */
export function toAttentionPendingDto(input: AttentionPendingDtoInput): AttentionPendingDto | null {
  const { pending, withMessages } = input;
  const last = pending?.messages.at(-1);
  if (!pending || !last) return null;
  const summary = { count: pending.count, oldestAt: pending.oldestAt.toISOString(), last: { type: last.type, text: last.text } };
  if (!withMessages) return summary;
  return { ...summary, messages: pending.messages.map((message) => ({ ...message, at: message.at.toISOString() })) };
}

/**
 * La solicitud en la tarjeta: espera desde que entró a la cola (la cola vieja, sin solicitud, desde su último
 * mensaje) y sus mensajes sin responder (con la lista solo en la ficha).
 */
export function toAttentionCardDto(input: AttentionCardDtoInput): FunnelAttentionCardDto {
  const { conversation, pending, withMessages } = input;
  const { attention } = conversation;
  const waitingSince = attention?.asesorSince ?? conversation.lastUserInteractionAt;
  return {
    conversationId: String(conversation._id),
    name: attention?.name ?? null,
    reason: attention?.reason ?? null,
    waitingSince: waitingSince.toISOString(),
    status: attentionCardStatus(input),
    pending: toAttentionPendingDto({ pending, withMessages })
  };
}

/**
 * Desde cuándo cuentan sus mensajes sin responder (spec-14 A6b): lo más reciente entre la entrada a la cola y la última
 * respuesta del panel (el bot no cuenta). `null` si no tiene ninguna (cola vieja sin solicitud): cuenta desde su último
 * saliente de cualquier tipo, excepción escrita en spec-14 "NO PASA A6" (en ASESOR el bot no contesta).
 */
export function pendingReference(input: PendingReferenceInput): Date | null {
  const { attention } = input.conversation;
  const times = [attention?.asesorSince, attention?.lastPanelReplyAt].flatMap((moment) => (moment ? [moment.getTime()] : []));
  return times.length === 0 ? null : new Date(Math.max(...times));
}

/** Texto guardado que sí dice algo (con letras, no solo espacios), o `null`. */
function meaningfulText(input: PendingTextInput): string | null {
  const { value } = input;
  return value && value.trim().length > 0 ? value : null;
}

/**
 * Un entrante sin responder: su tipo y su texto, o su caption si no trae texto (`null` si no trae ninguno: foto sin
 * caption, audio, ubicación). Sin tipo guardado cuenta como texto, el default de `Message.type`.
 */
export function pendingMessageOf(input: PendingMessageRowInput): AttentionPendingMessage {
  const { message } = input;
  return {
    type: message.type ?? "text",
    text: meaningfulText({ value: message.text }) ?? meaningfulText({ value: message.caption }),
    at: message.at
  };
}

/** Los pendientes de cada conversación leída, por teléfono. */
export function toPendingByWaId(input: AttentionPendingRowsInput): ReadonlyMap<WaId, AttentionPending> {
  return new Map(
    input.rows.map((row) => [
      row._id,
      { count: row.count, oldestAt: row.oldestAt, messages: row.messages.map((message) => pendingMessageOf({ message })) }
    ])
  );
}

/**
 * Orden de la columna de atención: primero las que tienen pendientes, de la espera más vieja a la más nueva; luego las
 * demás, en el orden en que llegaron (orden estable).
 */
export function sortAttentionConversations(input: SortAttentionConversationsInput): AsesorConversationLean[] {
  const { conversations, pendingByWaId } = input;
  const keyed = conversations.map((conversation) => ({
    conversation,
    oldestAt: pendingByWaId.get(conversation.waId)?.oldestAt.getTime() ?? null
  }));
  keyed.sort((first, second) => {
    if (first.oldestAt === null) return second.oldestAt === null ? 0 : 1;
    return second.oldestAt === null ? -1 : first.oldestAt - second.oldestAt;
  });
  return keyed.map((entry) => entry.conversation);
}
