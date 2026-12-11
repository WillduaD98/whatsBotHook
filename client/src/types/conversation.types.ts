// Types de las conversaciones en el panel (lista de chats y cambios de etapa/verificación), derivados del schema que
// revisa la respuesta del servidor. Solo types (§25).
import type { z } from 'zod';
import type { conversationDtoSchema, conversationListSchema } from '../schemas/conversation.schema';
import type { ApiAccessInput } from './api.types';

/** Conversación como la manda el servidor (ConversationDto, spec-08 D10). */
export type ConversationDto = z.output<typeof conversationDtoSchema>;

/** Lista de chats que manda `GET /api/conversations`. */
export type ConversationListDto = z.output<typeof conversationListSchema>;

/** Campos de una conversación que el equipo cambia desde el chat (etapa o estado de verificación). */
export type ConversationPatch = {
  stage?: string;
  verificationStatus?: string;
};

/** Entrada de `updateConversation`: la sesión, de quién es el chat y qué campo cambia. */
export type ConversationUpdateRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  waId: string;
  patch: ConversationPatch;
};

/** Entrada de `fetchConversations`: con qué sesión se pide la lista. */
export type ConversationListRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** Entrada de `filterConversationsByNumber`: la lista y lo que se escribió en el buscador. */
export type ConversationSearchInput = {
  conversations: ConversationListDto;
  searchTerm: string;
};

/** Entrada de `conversationPreview`: la conversación cuyo último mensaje se resume en la lista. */
export type ConversationPreviewInput = {
  conversation: ConversationDto;
};

/** Contrato del panel para abrir un chat de la lista. */
export type SelectConversation = (conversation: ConversationDto) => void;

/** Props de la lista de chats (`Sidebar`). */
export type SidebarProps = ApiAccessInput & {
  onSelectConversation: SelectConversation;
  /** `id` del chat abierto, para marcarlo en la lista. */
  selectedConversationId?: string | undefined;
  onLogout: () => void;
};

/** Props del encabezado de la lista (título, "Cerrar todas las sesiones" y "Cerrar sesión"). */
export type SidebarHeaderProps = Pick<SidebarProps, 'authToken' | 'onUnauthorized' | 'onLogout'>;

/** Props de un chat de la lista. */
export type ConversationItemProps = {
  conversation: ConversationDto;
  selected: boolean;
  onSelect: SelectConversation;
};

/** Props de las etiquetas de un chat (etapa y cliente verificado). */
export type ConversationBadgesProps = {
  conversation: ConversationDto;
};

/** Lo que entrega `useConversations`: la lista y si todavía no llega la primera respuesta. */
export type ConversationsState = {
  conversations: ConversationListDto;
  loading: boolean;
};
