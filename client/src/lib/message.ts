// Mensajes de un chat en el panel: llamadas al servidor (historial, texto libre y video de ejemplo del comprobante)
// con la respuesta revisada por su schema (spec-08), el orden sin repetidos del historial y el texto de un mensaje que
// Meta no entregó (spec-40, spec-44).
import { messageDtoSchema, messageListSchema } from '../schemas/message.schema';
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type {
  ChatRequestInput,
  ChatTextRequestInput,
  MessageAttachmentKind,
  MessageDto,
  MessageInput,
  MessageListDto,
  MessageMergeInput,
  NotDeliveredTextInput,
  ProofVideoRequestInput
} from '../types/message.types';
import { readSchemaResponse } from './apiResponse';

/** Mensaje si el historial llega con una forma inesperada. */
const MESSAGE_LIST_ERROR_MESSAGE = 'Error al cargar los mensajes';

/** Mensaje si el mensaje enviado llega con una forma inesperada. */
export const SENT_MESSAGE_ERROR_MESSAGE = 'Error al leer el mensaje enviado';

/** Pide el historial del chat. */
export async function fetchChatMessages(input: ChatRequestInput): Promise<ApiOutcome<MessageListDto>> {
  const response = await apiFetch({ path: `/api/messages/${input.waId}`, token: input.authToken });
  return readSchemaResponse({ response, schema: messageListSchema, invalidMessage: MESSAGE_LIST_ERROR_MESSAGE });
}

/** Manda el texto que escribió el asesor y devuelve el mensaje guardado. */
export async function sendChatText(input: ChatTextRequestInput): Promise<ApiOutcome<MessageDto>> {
  const response = await apiFetch({
    path: '/api/messages/send',
    method: 'POST',
    token: input.authToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ waId: input.waId, text: input.text })
  });
  return readSchemaResponse({ response, schema: messageDtoSchema, invalidMessage: SENT_MESSAGE_ERROR_MESSAGE });
}

/** Sube el video y manda la plantilla ejemplo_comprobante_pago al chat; devuelve el mensaje guardado. */
export async function sendProofVideo(input: ProofVideoRequestInput): Promise<ApiOutcome<MessageDto>> {
  const body = new FormData();
  body.append('headerVideo', input.video, input.video.name);
  const response = await apiFetch({
    path: `/api/chats/${input.waId}/payment-proof-example`,
    method: 'POST',
    token: input.authToken,
    body
  });
  return readSchemaResponse({ response, schema: messageDtoSchema, invalidMessage: SENT_MESSAGE_ERROR_MESSAGE });
}

/**
 * "⚠ No entregado · 131047: Re-engagement message" (texto de WD, spec-40): el mismo en la burbuja del chat (spec-44)
 * y en el último recordatorio de la Cartera. Sin error de Meta legible, solo "⚠ No entregado".
 */
export function notDeliveredText(input: NotDeliveredTextInput): string {
  const { error } = input;
  return error ? `⚠ No entregado · ${error.code}: ${error.title}` : '⚠ No entregado';
}

/**
 * Qué se muestra arriba del texto del mensaje (mismas reglas que antes en ChatWindow). Una ubicación con coordenadas
 * lleva el link "Ver en mapa" (spec-28).
 */
export function messageAttachmentKind(input: MessageInput): MessageAttachmentKind {
  const { type, mediaUrl, mimeType, location } = input.message;
  if (type === 'location' && location !== null) return 'location';
  if (type === 'template' && !mediaUrl) return 'reminderTemplate';
  if (!mediaUrl) return 'none';
  if (type === 'image') return 'image';
  if (type === 'document') return 'document';
  if (type !== 'template') return 'none';
  return mimeType?.startsWith('video/') ? 'templateVideo' : 'templateImage';
}

/** Los mensajes de los dos grupos, sin repetidos (por `id`) y del más viejo al más nuevo. */
export function mergeMessages(input: MessageMergeInput): MessageDto[] {
  const byId = new Map<string, MessageDto>();
  for (const message of [...input.current, ...input.incoming]) byId.set(message.id, message);
  return Array.from(byId.values()).sort((first, second) => new Date(first.createdAt).getTime() - new Date(second.createdAt).getTime());
}
