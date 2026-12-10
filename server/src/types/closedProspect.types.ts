// Types del prospecto cerrado que vuelve a escribir (spec-43; "No cumplió condiciones", spec-44): qué desenlaces
// cuentan como cierre, el texto que le toca, si se reinicia, si sus medios se guardan, el reclamo de 24 h de la
// respuesta y quién es cliente. Solo types (§2).
import type { PROSPECT_CLOSED_OUTCOMES } from "../shared/prospect.constants.js";
import type { ConversationSnapshot, IncomingMessageContext } from "./incomingMessage.types.js";
import type { ProspectLean, ProspectOutcome } from "./prospect.types.js";
import type { SendOptions, WaId } from "./whatsapp.types.js";

/** Un desenlace cerrado, por el bot o por el panel (`PROSPECT_CLOSED_OUTCOMES`). */
export type ClosedOutcome = (typeof PROSPECT_CLOSED_OUTCOMES)[number];

/** Entrada de `closedOutcomeOf`: el desenlace del prospecto. */
export type ClosedOutcomeInput = {
  outcome: ProspectOutcome;
};

/** Entrada de `restartsClosedProspect`: el mensaje y el desenlace del prospecto cerrado. */
export type ClosedRestartInput = {
  context: IncomingMessageContext;
  outcome: ProspectOutcome;
};

/**
 * Entrada de `replyAsClosedProspect`: a quién (y desde qué número), su desenlace y si lo que mandó es un medio. La
 * respuesta sale como mucho una vez cada 24 h.
 */
export type ClosedProspectReplyInput = ClosedReplyTextInput & {
  waId: WaId;
  opts: SendOptions;
};

/** Entrada de `closedReplyTextOf`: el desenlace del prospecto y si lo que mandó es un medio (no texto). */
export type ClosedReplyTextInput = {
  outcome: ProspectOutcome;
  sentMedia: boolean;
};

/** Lo que se lee del prospecto para decidir si es un cerrado y si sus medios se guardan. */
export type ProspectClosureLean = Pick<ProspectLean, "outcome" | "privacyAcceptedAt">;

/** Entrada de `isClientConversation`: la etapa de la conversación y si ya es cliente verificado. */
export type ClientConversationInput = Pick<ConversationSnapshot, "stage" | "clienteVerificado">;

/** Entrada de `mediaStorageAllowed`: el prospecto actual del teléfono (`null` si nunca entró al flujo). */
export type MediaStorageInput = {
  prospect: ProspectClosureLean | null;
};

/**
 * Entrada de `isKnownClient`: el teléfono y la conversación. Es cliente si la conversación lo dice o si tiene perfil
 * (`ClienteCredito`) o crédito (`Credit`) con ese teléfono.
 */
export type KnownClientInput = {
  waId: WaId;
  conversation: ClientConversationInput;
};

/** Entrada de `claimClosedReply`: el teléfono y el momento actual. */
export type ClosedReplyClaimInput = {
  waId: WaId;
  now: Date;
};

/**
 * Entrada de `readMediaStorageAllowed`: el teléfono, la conversación ya leída y si el mensaje trae algo que guardar
 * (un adjunto o una ubicación); sin nada que guardar no se lee el prospecto.
 */
export type MediaStorageReadInput = {
  waId: WaId;
  conversation: ClientConversationInput;
  carriesMedia: boolean;
};
