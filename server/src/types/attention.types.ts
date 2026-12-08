// Types de la solicitud de atención personalizada (spec-14 A4a; spec-15: un concepto = un archivo): su estado, las
// entradas del flujo, del mapper puro (transiciones, nombre, aviso del 3.er "no entendí"), de la cola y del service que
// la guarda. Solo types (§2); los valores del estado viven en shared/attention.constants.ts.
import type { FilterQuery } from "mongoose";
import type { ATTENTION_STATUSES } from "../shared/attention.constants.js";
import type { ConversationLean, ConversationStage } from "./conversation.types.js";
import type { NowInput } from "./date.types.js";
import type { FlowStepResult } from "./flow.types.js";
import type { IncomingContent, SendOptions, WaId } from "./whatsapp.types.js";

/** Estado de una solicitud de atención personalizada (`Conversation.attention.status`). */
export type AttentionStatus = (typeof ATTENTION_STATUSES)[number];

/** Entrada de `isAllowedAttentionTransition`: de qué estado a qué estado. */
export type AttentionTransitionInput = {
  from: AttentionStatus;
  to: AttentionStatus;
};

/** Entrada de `enterAttention` (único punto de entrada): de quién es la conversación y desde qué número se responde. */
export type EnterAttentionInput = {
  waId: WaId;
  sendOptions?: SendOptions | undefined;
};

/** Entrada de las escrituras de la solicitud que solo necesitan la conversación. */
export type AttentionLookupInput = {
  waId: WaId;
};

/** Entrada de `startAttention`: la conversación y el nombre que ya tenemos (`null` = hay que preguntarlo). */
export type AttentionStartInput = AttentionLookupInput & {
  knownName: string | null;
};

/** Entrada de `startQueuedAttention` (spec-19): la conversación y el motivo ya escrito por el bot. */
export type QueuedAttentionStartInput = AttentionLookupInput & {
  reason: string;
};

/**
 * Entrada de la escritura de una solicitud nueva: dónde queda la conversación (preguntas o cola), el estado, el nombre,
 * el motivo (`null` = falta preguntarlo) y ahora.
 */
export type AttentionRequestWriteInput = AttentionLookupInput & {
  stage: string;
  status: AttentionStatus;
  name: string | null;
  reason: string | null;
  now: Date;
};

/** Entrada de `enterAttentionForRejectedProof` (spec-19): a quién, el comprobante del botón y desde qué número. */
export type RejectedProofAttentionInput = EnterAttentionInput & {
  proofId: string;
};

/** Entrada de `saveAttentionName`: la conversación y el nombre ya revisado. */
export type AttentionNameInput = AttentionLookupInput & {
  name: string;
};

/** Entrada de `startAttentionReason` y `appendAttentionReason`: la conversación y el texto del mensaje del motivo. */
export type AttentionReasonInput = AttentionLookupInput & {
  text: string;
};

/** Lo que se lee de la conversación al sumar un "no entendí": cuántos lleva seguidos. */
export type UnknownCountLean = Pick<ConversationLean, "consecutiveUnknown">;

/** Campos que una transición escribe además del estado (rutas de Mongo dentro de `attention`, y el stage). */
export type AttentionMoveSet = {
  stage?: ConversationStage;
  "attention.name"?: string;
  "attention.reason"?: string;
  "attention.reasonMessages"?: number;
  "attention.asesorSince"?: Date;
};

/** Entrada de `moveAttention`: la conversación, de qué estado (en qué stage) a qué estado, y qué más escribe. */
export type AttentionMoveInput = AttentionLookupInput &
  AttentionTransitionInput & {
    stage: ConversationStage;
    set: AttentionMoveSet;
  };

/** Entrada de `firstAttentionStatus`: el nombre que ya tenemos, si lo tenemos. */
export type AttentionFirstStatusInput = Pick<AttentionStartInput, "knownName">;

/** Entrada de `isAttentionEntry`: el botón y el texto del mensaje. */
export type AttentionEntryInput = Pick<IncomingContent, "interactiveBtnId" | "text">;

/** Entrada de `buildUnknownEscalationText`: el teléfono de contacto (vacío = se omite esa parte). */
export type UnknownEscalationInput = {
  contactTel: string;
};

/** Entrada de las piezas del flujo que atienden un mensaje: de quién, su tipo, texto y botón, y por qué número se responde. */
export type AttentionMessageInput = Pick<IncomingContent, "type" | "text" | "interactiveBtnId"> & {
  waId: WaId;
  opts: SendOptions;
};

/** Entrada de `answerAttentionQuestion`: el mensaje y el estado de la solicitud ya leído. */
export type AttentionAnswerInput = AttentionMessageInput & {
  status: AttentionStatus;
};

/** Filtro sobre las conversaciones de la cola de atención (vencidas, de la pestaña, "Atendido"). */
export type AsesorConversationFilter = FilterQuery<ConversationLean>;

/**
 * Entrada de `buildAsesorExpiredFilter`: el momento actual y si solo cuentan las solicitudes del flujo nuevo (con
 * `attention`); las de la cola vieja, sin solicitud, las limpia `migrate:asesor` con el OK de WD.
 */
export type AsesorExpiredFilterInput = NowInput & {
  onlyRequests: boolean;
};

/** Entrada de `releaseExpiredQueue` y `countExpiredQueue`: si solo cuentan las solicitudes del flujo nuevo. */
export type AsesorQueueScopeInput = Pick<AsesorExpiredFilterInput, "onlyRequests">;

/** Lo que se lee de la conversación que "Atendido" cambió: solo su id. */
export type ConversationIdLean = Pick<ConversationLean, "_id">;

/**
 * Entrada de "Atendido" y del detalle por conversación del panel: el id de la conversación, ya validado como id de
 * Mongo (24 hexadecimales).
 */
export type ConversationIdInput = {
  conversationId: string;
};

/** Entrada de `toConversationIdParams`: los parámetros de la ruta tal como llegan. */
export type ConversationIdParamsInput = {
  params: unknown;
};

/** Entrada de `markPanelReply`: la conversación a la que contestó el panel y cuándo. */
export type PanelReplyInput = AttentionLookupInput & NowInput;

/** Entrada de `handleQueueEscapes`: el texto y el botón del mensaje y su forma `exitCandidate` (para "menú"/"regresar"). */
export type QueueEscapeInput = Pick<IncomingContent, "text" | "interactiveBtnId"> & {
  exitCandidate: string;
};

/** Resultado de `handleQueueEscapes`: el de cualquier flujo, más si hay que mandar el menú de preguntas frecuentes. */
export type QueueEscapeResult = FlowStepResult & {
  goToFaqMenu?: boolean;
};

/**
 * Desde cuándo cuentan los mensajes sin responder de una conversación (spec-14 A6b): sus entrantes con fecha
 * estrictamente mayor a `after`. `after: null` es la cola vieja sin solicitud: cuentan desde su último saliente de
 * cualquier tipo (excepción de "NO PASA A6") dentro de la ventana; si no hubo uno, todos los de la ventana.
 */
export type PendingReference = {
  waId: WaId;
  after: Date | null;
};

/** Entrada de `buildAttentionPendingPipeline`: la referencia de cada conversación (al menos una) y el momento actual. */
export type AttentionPendingPipelineInput = NowInput & {
  references: readonly PendingReference[];
};

/** Entrada de `referenceMatch`: la referencia de una conversación y desde cuándo se revisa la cola vieja. */
export type PendingReferenceMatchInput = {
  reference: PendingReference;
  legacySince: Date;
};

/** Un entrante sin responder tal como sale del aggregate: su fecha, tipo, texto y caption (como estén guardados). */
export type PendingMessageRow = {
  at: Date;
  type?: string | null;
  text?: string | null;
  caption?: string | null;
};

/**
 * Fila del aggregate de pendientes: el teléfono, cuántos entrantes sin responder, la fecha del más viejo y los más
 * nuevos (hasta `MAX_PENDING_MESSAGES_LISTED`, del más viejo al más nuevo).
 */
export type AttentionPendingRow = {
  _id: WaId;
  count: number;
  oldestAt: Date;
  messages: PendingMessageRow[];
};

/**
 * Un mensaje sin responder (spec-14 A6c): su tipo (`Message.type`), su texto o caption (`null` si no trae, como una foto
 * sin caption o un audio) y cuándo llegó. El servidor no pone etiquetas: las pone el panel.
 */
export type AttentionPendingMessage = {
  type: string;
  text: string | null;
  at: Date;
};

/** Mensajes sin responder de una conversación: cuántos, desde cuándo (el más viejo) y los más nuevos, en orden. */
export type AttentionPending = {
  count: number;
  oldestAt: Date;
  messages: AttentionPendingMessage[];
};

/** Un mensaje sin responder como lo recibe el panel en la ficha (fecha en ISO, §3). */
export type AttentionPendingMessageDto = {
  type: string;
  text: string | null;
  at: string;
};

/**
 * Pendientes como los recibe el panel (fecha en ISO, §3): cuántos, desde cuándo y el más nuevo (`last`, para la
 * tarjeta). `messages` (hasta `MAX_PENDING_MESSAGES_LISTED`, del más viejo al más nuevo) solo viene en la ficha.
 */
export type AttentionPendingDto = {
  count: number;
  oldestAt: string;
  last: Pick<AttentionPendingMessageDto, "type" | "text">;
  messages?: AttentionPendingMessageDto[];
};

/** Entrada de `meaningfulText`: el texto o caption guardado de un entrante (puede faltar). */
export type PendingTextInput = {
  value: string | null | undefined;
};

/** Entrada de `pendingMessageOf`: un entrante sin responder tal como sale del aggregate. */
export type PendingMessageRowInput = {
  message: PendingMessageRow;
};

/** Entrada de `toPendingByWaId`: las filas del aggregate. */
export type AttentionPendingRowsInput = {
  rows: readonly AttentionPendingRow[];
};

/** Entrada de `toAttentionPendingDto`: los pendientes de la tarjeta (`null` si no tiene) y si van con su lista (ficha). */
export type AttentionPendingDtoInput = {
  pending: AttentionPending | null;
  withMessages: boolean;
};
