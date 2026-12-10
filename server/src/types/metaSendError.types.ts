// Types del rechazo de Meta al mandar desde el panel (spec-40; el aviso de spec-44): lo que se lee del body de error
// de Graph, la entrada del error de dominio que ve el panel (502 `META_SEND_FAILED`) y la del envío que lo registra
// con su desenlace. Solo types (§2).
import type { MessageDeliveryError, OutgoingMessageRecordInput } from "./panelMessage.types.js";
import type { MetaErrorResponseBody } from "./piloto.types.js";
import type { WhatsAppMessageId, WhatsAppTemplateInput } from "./whatsapp.types.js";

/** Código de dominio con que el panel reconoce que Meta no aceptó el envío (spec-40). */
export type MetaSendFailedCode = "META_SEND_FAILED";

/** Entrada de `MetaSendError`: el `code` de Meta y su título, que el panel muestra en la ventana. */
export type MetaSendErrorInput = {
  metaCode: number;
  metaTitle: string;
};

/** Entrada de `toMetaSendRejection`: el body de error de Graph ya validado con `metaErrorResponseSchema`. */
export type MetaSendRejectionInput = {
  response: MetaErrorResponseBody;
};

/**
 * Lo que se lee del rechazo de Meta: el error que se guarda en el mensaje "failed" (code, título y detalle) y el
 * subcódigo, que solo va al log (`null` si Meta no lo dio).
 */
export type MetaSendRejection = {
  deliveryError: MessageDeliveryError;
  subcode: number | null;
};

/** Entrada de `readGraphErrorBody`: el valor que lanzó el envío (un error de axios o cualquier otra cosa). */
export type GraphErrorReadInput = {
  error: unknown;
};

/**
 * Entrada del envío de una plantilla que registra el rechazo de Meta: la plantilla y lo que se guardaría en el chat
 * (sin el id de Meta ni el error, que llegan después).
 */
export type RecordedTemplateSendInput = {
  template: WhatsAppTemplateInput;
  record: OutgoingMessageRecordInput;
};

/**
 * Entrada de `sendRecordingRejection`: el envío a Meta (texto o plantilla; devuelve el id que dio Meta) y lo que se
 * guardaría en el chat si Meta lo rechaza (spec-40; el recordatorio de pago y el aviso de spec-44).
 */
export type RecordedSendInput = {
  send: () => Promise<WhatsAppMessageId | undefined>;
  record: OutgoingMessageRecordInput;
};

/**
 * Cómo terminó un envío que registra el rechazo de Meta: aceptado (con el id de Meta), rechazado con su error (el
 * mensaje "failed" ya quedó en el chat) o sin respuesta de Meta (timeout, red, body que no se reconoce), con lo que
 * lanzó el envío tal cual, para que quien llama lo relance (500, §9) o lo muestre (aviso de spec-44).
 */
export type RecordedSendOutcome =
  | { kind: "SENT"; messageId: WhatsAppMessageId | undefined }
  | { kind: "REJECTED"; rejection: MetaSendRejection }
  | { kind: "UNANSWERED"; error: unknown };

/** Un envío que Meta contestó: aceptado o rechazado (el aviso de spec-44 ya sacó aparte el que no contestó). */
export type SentOrRejectedOutcome = Exclude<RecordedSendOutcome, { kind: "UNANSWERED" }>;

/**
 * Entrada de `recordSendRejection`: lo que se guarda en el chat y el body de error de Graph ya validado, del que sale
 * el error del mensaje "failed".
 */
export type SendRejectionRecordInput = MetaSendRejectionInput & {
  record: OutgoingMessageRecordInput;
};
