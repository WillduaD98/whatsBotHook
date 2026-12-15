// Types de la conversación del bot (spec-15: un concepto = un archivo, todo en types/): su etapa, intención y estado de
// verificación (los usan la escalera, los flujos y el panel) y, del panel, la fila de la lista de chats, lo que el
// equipo puede escribir y las entradas de su mapper y su service. Solo types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { Conversation } from "../models/Conversation.js";
import type { ContactBlockDto, ContactBlockSummaryLean } from "./contactBlock.types.js";
import type { CreditContact } from "./credit.types.js";
import type { ClientNumber } from "./creditNumber.types.js";
import type { ConversationSlots } from "./slots.types.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * Lo que los flujos y el panel cambian de la conversación con `updateConversationState`: en qué parte del bot va, sus
 * slots, la verificación, la oferta de suscripción y la marca de cliente verificado. Solo lo que viene se cambia.
 */
export type ConversationStatePatch = Partial<{
  stage: ConversationStage;
  lastIntent: ConversationIntent;
  slots: ConversationSlots;
  verificationStatus: ConversationVerificationStatus;
  subscriptionOfferPending: boolean;
  clienteVerificado: boolean;
}>;

/** Entrada de `updateConversationState`: el teléfono (en cualquier formato) y lo que cambia. */
export type ConversationStateUpdateInput = {
  waId: WaId;
  patch: ConversationStatePatch;
};

/**
 * Etapa de la conversación (`Conversation.stage`: `"start"`, `"ASESOR"`, las de cliente, renovación…). Valor libre:
 * así lo guarda hoy el modelo `Conversation`, sin lista cerrada (spec-08, decisión WD C2).
 */
export type ConversationStage = string;

/**
 * Última intención detectada en la conversación (`Conversation.lastIntent`: `"SALUDO"`, `"ASESOR"`…). Valor libre:
 * así lo guarda hoy el modelo `Conversation`, sin lista cerrada (spec-08, decisión WD C2).
 */
export type ConversationIntent = string;

/**
 * Estado de verificación de la conversación (`Conversation.verificationStatus`: `"NONE"`; los valores viejos en BD se
 * dejan, spec-12). Valor libre: el panel lo escribe sin validar (spec-08, rareza r5 → deuda).
 */
export type ConversationVerificationStatus = string;

/** Conversación tal como está guardada en Mongo (derivada del modelo). */
export type ConversationLean = InferSchemaType<typeof Conversation.schema> & {
  _id: Types.ObjectId;
};

/** Datos del último mensaje que la lista de chats le pega a cada conversación. */
export type LastMessageSummary = {
  lastMessageText: string;
  lastMessageType: string;
  lastMessageDirection: string;
};

/**
 * Fila de la lista de chats del panel: la conversación guardada tal cual, más la fecha con que se ordena y el texto,
 * tipo y dirección de su último mensaje (vacíos si no tiene mensajes; tipo `"text"` por default).
 */
export type ConversationListRow = ConversationLean & LastMessageSummary & {
  _sortAt: Date;
};

/** Lo que se convierte a `ConversationDto`: una conversación guardada, con o sin los datos de su último mensaje. */
export type ConversationDtoSource = ConversationLean & Partial<LastMessageSummary>;

/**
 * Entrada de `toConversationDto`: la conversación que se le manda al panel y el crédito ligado a su teléfono (spec-16;
 * `null` si no tiene).
 */
export type ConversationDtoInput = {
  conversation: ConversationDtoSource;
  creditContact: CreditContact | null;
  /** Su bloqueo activo (spec-35), para el sello rojo del chat; `null` si no está bloqueado. */
  block: ContactBlockSummaryLean | null;
};

/**
 * Conversación como la recibe el panel (spec-08 D10, campos aprobados por WD): `id` en texto y fechas ISO, sin `_id`,
 * `__v` ni campos internos. Un opcional que no está en el documento (o es `null`) no sale.
 */
export type ConversationDto = {
  id: string;
  waId: WaId;
  stage: ConversationStage;
  verificationStatus?: ConversationVerificationStatus;
  clienteVerificado?: boolean;
  lastMessageText?: string;
  lastMessageType?: string;
  lastMessageDirection?: string;
  lastMessageAt?: string;
  updatedAt: string;
  /** Nombre del titular según el CSV de créditos (spec-16); `null` si su teléfono no está ligado a un crédito. */
  creditName: string | null;
  /** Número del crédito de ese titular (el activo más reciente); `null` igual que `creditName`. */
  creditNumber: string | null;
  /** Número de cliente de ese crédito (spec-56 E1c); `null` si no tiene o no hay crédito. */
  clientNumber: ClientNumber | null;
  /** Su bloqueo activo para el sello rojo del chat (spec-35); `null` si no está bloqueado. */
  block: ContactBlockDto | null;
};

/**
 * Campos de una conversación que el equipo puede cambiar desde el panel (lista blanca, §23 API3). Solo van los que
 * llegaron. El estado de suscripción ya no se escribe (spec-08).
 */
export type ConversationPanelPatch = {
  stage?: ConversationStage;
  verificationStatus?: ConversationVerificationStatus;
};

/** Entrada de `toConversationPanelPatch`: el body crudo del PATCH. */
export type ConversationPatchBodyInput = {
  body: unknown;
};

/** Lectura del PATCH: el cambio a escribir, o el mensaje del 400 si no trae ningún campo permitido. */
export type ConversationPatchOutcome =
  | { ok: true; patch: ConversationPanelPatch }
  | { ok: false; message: string };

/**
 * Entrada de `withContactExtras` (conversationPanel.service): las conversaciones a las que se les lee el crédito y el
 * bloqueo (spec-35).
 */
export type ConversationExtrasInput = {
  conversations: readonly ConversationDtoSource[];
};

/** Entrada de `updateConversationFromPanel`: de quién es la conversación y los campos que cambia el equipo. */
export type UpdateConversationFromPanelInput = {
  waId: WaId;
  patch: ConversationPanelPatch;
};
