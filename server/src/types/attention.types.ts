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
