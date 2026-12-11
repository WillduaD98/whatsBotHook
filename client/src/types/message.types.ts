// Types de los mensajes de un chat en el panel (historial, texto libre, plantillas), derivados del schema que revisa
// la respuesta del servidor. Solo types (§25).
import type { z } from 'zod';
import type { deliveryErrorSchema, messageDtoSchema, messagePageSchema } from '../schemas/message.schema';
import type { ApiAccessInput } from './api.types';

/** Mensaje como lo manda el servidor (MessageDto, spec-08 D10). */
export type MessageDto = z.output<typeof messageDtoSchema>;

/** Por qué Meta no entregó un mensaje: su code y su título (spec-40). */
export type DeliveryErrorDto = z.output<typeof deliveryErrorSchema>;

/** Entrada de `notDeliveredText`: el error de Meta, o `null` si "failed" llegó sin uno legible. */
export type NotDeliveredTextInput = {
  error: DeliveryErrorDto | null;
};

/** Una página del chat que manda `GET /api/messages/:waId` (spec-49). */
export type MessagePageDto = z.output<typeof messagePageSchema>;

/** Entrada de `fetchChatPage`: el chat y el id del mensaje más viejo que ya se tiene (`null`: la página más reciente). */
export type ChatPageRequestInput = ChatRequestInput & {
  before: string | null;
};

/** Entrada de las llamadas de un chat: la sesión y de quién es. */
export type ChatRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  waId: string;
};

/** Entrada de `sendChatText`: el chat y el texto que escribió el asesor. */
export type ChatTextRequestInput = ChatRequestInput & {
  text: string;
};

/** Entrada de `sendProofVideo`: el chat y el video elegido. */
export type ProofVideoRequestInput = ChatRequestInput & {
  video: File;
};

/**
 * Qué se muestra arriba del texto de un mensaje: foto, plantilla con video (ejemplo_comprobante_pago), plantilla con
 * imagen (consejo_semanal_v1, mensajes viejos), documento, la etiqueta del recordatorio de pago, la ubicación que
 * mandó el cliente con su link al mapa (spec-28), la nota de un archivo que no se guardó por el tope diario del número
 * (spec-48), o nada.
 */
export type MessageAttachmentKind =
  | 'mediaRejected'
  | 'image'
  | 'templateVideo'
  | 'templateImage'
  | 'document'
  | 'reminderTemplate'
  | 'location'
  | 'none';

/** Entrada de `messageAttachmentKind`: el mensaje del historial. */
export type MessageInput = {
  message: MessageDto;
};

/** Entrada de `mergeMessages`: los mensajes que ya se ven y los que llegaron. */
export type MessageMergeInput = {
  current: readonly MessageDto[];
  incoming: readonly MessageDto[];
};
