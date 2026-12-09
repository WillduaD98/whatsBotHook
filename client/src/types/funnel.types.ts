// Types de la pantalla "Embudo" del panel (spec-14): lo que manda el servidor (de sus schemas de Zod), lo que se le
// manda al mover y al marcar "Atendido", las entradas de lib/funnel.ts y lib/funnelLabels.ts, el estado de los hooks y
// las props de las piezas. Solo types (§25).
import type { DragEndEvent, SensorDescriptor, SensorOptions, UniqueIdentifier, useDraggable } from '@dnd-kit/core';
import type { z } from 'zod';
import type {
  funnelActorKindSchema,
  funnelApplicationSchema,
  funnelAttentionCardSchema,
  funnelAttentionCardStatusSchema,
  funnelAttentionPendingSchema,
  funnelPendingMessageSchema,
  funnelBoardSchema,
  funnelCardSchema,
  funnelColumnKeySchema,
  funnelColumnSchema,
  funnelLastMessageSchema,
  funnelLeadDetailSchema,
  funnelLostReasonSchema,
  funnelMoverSchema,
  funnelProspectDetailSchema,
  funnelStageChangeSchema,
  funnelStageSchema,
  funnelTabSchema,
  prospectStepSchema
} from '../schemas/funnel.schema';
import type { AdminPanelProps, ApiAccessInput, ApiOutcome, ApiRejection } from './api.types';

/** Una etapa del embudo (las del prospecto y Perdido). */
export type FunnelStage = z.output<typeof funnelStageSchema>;

/** Un motivo de Perdido. */
export type FunnelLostReason = z.output<typeof funnelLostReasonSchema>;

/** Una pestaña del tablero. */
export type FunnelTab = z.output<typeof funnelTabSchema>;

/** Clave de una columna. */
export type FunnelColumnKey = z.output<typeof funnelColumnKeySchema>;

/** Quién mueve normalmente una columna. */
export type FunnelMover = z.output<typeof funnelMoverSchema>;

/** Quién hizo un cambio de etapa. */
export type FunnelActorKind = z.output<typeof funnelActorKindSchema>;

/** Pregunta del bot en la que va el prospecto. */
export type ProspectStep = z.output<typeof prospectStepSchema>;

/** Lo que contestó como prospecto. */
export type FunnelProspectDetailDto = z.output<typeof funnelProspectDetailSchema>;

/** Una tarjeta del tablero. */
export type FunnelCardDto = z.output<typeof funnelCardSchema>;

/** Quién mandó el último mensaje de la tarjeta y cuándo (spec-30). */
export type FunnelLastMessageDto = z.output<typeof funnelLastMessageSchema>;

/** Entrada de `lastMessageNotice`: el último mensaje de la tarjeta (o `null`) y el momento actual. */
export type FunnelLastMessageNoticeInput = {
  lastMessage: FunnelLastMessageDto | null;
  now: Date;
};

/** El aviso del último mensaje en la tarjeta (spec-30): su texto y la clase de su tono (rojo o gris). */
export type FunnelLastMessageNotice = {
  text: string;
  toneClass: 'tw:text-danger' | 'tw:text-muted';
};

/** Props del aviso del último mensaje: el de la tarjeta (o `null`). */
export type FunnelLastMessageNoticeProps = Pick<FunnelLastMessageNoticeInput, 'lastMessage'>;

/** Estado de una solicitud de atención personalizada. */
export type FunnelAttentionCardStatus = z.output<typeof funnelAttentionCardStatusSchema>;

/** La solicitud de atención de una tarjeta de la pestaña "Atención personalizada". */
export type FunnelAttentionCardDto = z.output<typeof funnelAttentionCardSchema>;

/** Una tarjeta de la pestaña "Atención personalizada": siempre trae su solicitud. */
export type FunnelAttentionCard = FunnelCardDto & {
  attention: FunnelAttentionCardDto;
};

/** Entrada de las piezas de la solicitud de atención en la tarjeta. */
export type FunnelAttentionInput = {
  attention: FunnelAttentionCardDto;
};

/** Mensajes sin responder de una tarjeta de atención (spec-14 A6b): cuántos y desde cuándo. */
export type FunnelAttentionPendingDto = z.output<typeof funnelAttentionPendingSchema>;

/** Un mensaje sin responder de la ficha (spec-14 A6c). */
export type FunnelPendingMessageDto = z.output<typeof funnelPendingMessageSchema>;

/** Entrada de `pendingMessageText`: el tipo y el texto (o caption) de un mensaje sin responder. */
export type FunnelPendingMessageInput = {
  message: Pick<FunnelPendingMessageDto, 'type' | 'text'>;
};

/** Props de "Pidió:" y "Después escribió:" en la tarjeta: el motivo y el último mensaje sin responder (si hay). */
export type FunnelAttentionSummaryProps = FunnelAttentionInput;

/** Props de la lista "Después escribió" de la ficha: los mensajes sin responder, con su hora. */
export type FunnelPendingMessagesProps = {
  messages: readonly FunnelPendingMessageDto[];
};

/** Entrada de `pendingLabel` y de `FunnelPendingInfo`: los pendientes (`null` si ya se le respondió). */
export type FunnelPendingInput = {
  pending: FunnelAttentionPendingDto | null;
};

/** Entrada de `pendingLabel`: los pendientes y el momento actual. */
export type FunnelPendingLabelInput = FunnelPendingInput & {
  now: Date;
};

/** Props de "N mensajes sin responder" (punto azul) o "Respondido"; `size` es el texto de la tarjeta o de la ficha. */
export type FunnelPendingInfoProps = FunnelPendingInput & {
  size: 'card' | 'box';
};

/** Entrada de `waitingLabel`: desde cuándo espera (ISO) y el momento actual. */
export type FunnelWaitingInput = {
  waitingSince: string;
  now: Date;
};

/** Entrada de `releaseAttention`: la sesión y la conversación que se marca como atendida. */
export type FunnelAttendedRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  conversationId: string;
};

/** Resultado de "Atendido": hecho (204, sin dato), sesión vencida, o rechazado por el servidor (400/409) con su mensaje. */
export type FunnelAttendedOutcome = ApiOutcome<null> | ApiRejection;

/** Entrada de `open` de "Atendido": la tarjeta con su solicitud. */
export type FunnelOpenAttendedInput = {
  card: FunnelAttentionCard;
};

/** Entrada de `useFunnelAttended`: la sesión y qué hacer cuando el servidor ya la marcó como atendida. */
export type FunnelAttendedHookInput = ApiAccessInput & {
  onAttended: () => void;
};

/** Estado de "Atendido": la tarjeta por confirmar, si se está mandando, el error del servidor y las acciones. */
export type FunnelAttendedState = {
  pending: FunnelAttentionCard | null;
  saving: boolean;
  error: string | null;
  open: (input: FunnelOpenAttendedInput) => void;
  close: () => void;
  confirm: () => Promise<void>;
};

/** Props del diálogo "Marcar como atendido": el estado de "Atendido". */
export type FunnelAttendedDialogProps = {
  attended: FunnelAttendedState;
};

/** Props de la solicitud en la tarjeta: la solicitud y cómo abrir "Atendido" para esta tarjeta. */
export type FunnelAttentionInfoProps = FunnelOpenAttendedInput & Pick<FunnelCardActions, 'onOpenAttended'>;

/** Props del encabezado de la tarjeta: la tarjeta, si se puede arrastrar y lo que pide `useDraggable` para el asa. */
export type FunnelCardHeaderProps = FunnelCardInput &
  Pick<FunnelCardActions, 'onOpenDetail'> & {
    movable: boolean;
    handleProps: FunnelDragHandleProps;
  };

/** Atributos y eventos que `useDraggable` pone en el asa de arrastre. */
export type FunnelDragHandleProps = Pick<ReturnType<typeof useDraggable>, 'attributes' | 'listeners'>;

/** Una columna del tablero. */
export type FunnelColumnDto = z.output<typeof funnelColumnSchema>;

/** El tablero de una pestaña. */
export type FunnelBoardDto = z.output<typeof funnelBoardSchema>;

/** Un cambio del historial. */
export type FunnelStageChangeDto = z.output<typeof funnelStageChangeSchema>;

/** La ficha de una persona: su tarjeta y su historial. */
export type FunnelLeadDetailDto = z.output<typeof funnelLeadDetailSchema>;

/** Su solicitud de crédito en la ficha (spec-31): lo de "Solicitudes por confirmar" y si se puede confirmar la cita. */
export type FunnelApplicationDto = z.output<typeof funnelApplicationSchema>;

/** A dónde se mueve: la etapa y, si es Perdido, el motivo. */
export type FunnelMoveChoice = {
  to: FunnelStage;
  lostReason: FunnelLostReason | null;
};

/** Body de `POST /api/funnel/:id/move`: la etapa que se vio, a dónde va y el motivo si va a Perdido. */
export type FunnelMoveBody = {
  from: FunnelStage;
  to: FunnelStage;
  lostReason?: FunnelLostReason;
};

/** Resultado de mover: la ficha nueva, sesión vencida, o rechazado por el servidor con su mensaje. */
export type FunnelMoveOutcome = ApiOutcome<FunnelLeadDetailDto> | ApiRejection;

/** Entrada de `fetchFunnelBoard` y de `useFunnelBoard` (sin sesión): qué pestaña. */
export type FunnelTabInput = {
  tab: FunnelTab;
};

/** Entrada de `fetchFunnelBoard`: la sesión y la pestaña. */
export type FunnelBoardRequestInput = Pick<ApiAccessInput, 'authToken'> & FunnelTabInput;

/** Entrada de `moveFunnelLead`: la sesión, qué persona del embudo (su id) y el body. */
export type FunnelMoveRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  leadId: string;
  body: FunnelMoveBody;
};

/** Entrada de `toMoveBody`: la etapa en que se vio la tarjeta y a dónde se eligió moverla. */
export type FunnelMoveBodyInput = {
  from: FunnelStage;
  choice: FunnelMoveChoice;
};

/** Entrada de las funciones sobre una tarjeta (título, búsqueda, abrir su ficha o su "Mover a…"). */
export type FunnelCardInput = {
  card: FunnelCardDto;
};

/** Entrada de `matchesQuery`: la tarjeta y lo buscado, ya sin acentos ni mayúsculas. */
export type FunnelCardQueryInput = FunnelCardInput & {
  foldedQuery: string;
};

/** Una pestaña en el orden de la pantalla, con su nombre. */
export type FunnelTabOption = FunnelTabInput & {
  label: string;
};

/** Entrada de `filterColumns`: las columnas cargadas y lo que se escribió en el buscador. */
export type FunnelSearchInput = {
  columns: readonly FunnelColumnDto[];
  query: string;
};

/** Entrada de `daysInStageLabel`: desde cuándo está en la etapa (ISO) y el momento actual. */
export type FunnelDaysInStageInput = {
  stageEnteredAt: string;
  now: Date;
};

/** Entrada de las líneas del detalle del prospecto. */
export type FunnelProspectDetailInput = {
  prospect: FunnelProspectDetailDto;
};

/** Entrada de `actorLabel`: quién hizo un cambio. */
export type FunnelActorInput = {
  actor: FunnelStageChangeDto['actor'];
};

/** Entrada de `useFunnelBoard`: la sesión y la pestaña. */
export type FunnelBoardHookInput = ApiAccessInput & FunnelTabInput;

/** Estado del tablero: lo cargado (o `null`), si está cargando, el error y cómo recargarlo. */
export type FunnelBoardState = {
  board: FunnelBoardDto | null;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
};

/** Cómo se pide la ficha (spec-14 A5b): por la persona del embudo o, si no está en él, por su conversación. */
export type FunnelContactTarget = {
  kind: 'lead' | 'conversation';
  id: string;
};

/** Entrada de `fetchFunnelContact`: la sesión y qué ficha. */
export type FunnelContactRequestInput = Pick<ApiAccessInput, 'authToken'> & {
  target: FunnelContactTarget;
};

/** Pestaña de "Detalles del contacto" en el celular: la ficha o el chat. */
export type FunnelContactPane = 'ficha' | 'chat';

/** Entrada de la pestaña elegida. */
export type FunnelContactPaneInput = {
  pane: FunnelContactPane;
};

/** Entrada de `useFunnelLead`: la sesión y la ficha abierta (o `null` si no hay ficha abierta). */
export type FunnelLeadHookInput = ApiAccessInput & {
  target: FunnelContactTarget | null;
};

/**
 * Estado de la ficha: lo cargado (o `null`), el error, cómo poner la ficha que regresó "Mover a…" y cómo volver a
 * pedirla (después de "Atendido").
 */
export type FunnelLeadState = {
  detail: FunnelLeadDetailDto | null;
  error: string | null;
  replace: (input: FunnelLeadDetailInput) => void;
  reload: () => void;
};

/** Entrada de `replace` y de `onMoved`: la ficha nueva. */
export type FunnelLeadDetailInput = {
  detail: FunnelLeadDetailDto;
};

/** Entrada de `choose`: lo que se eligió en el diálogo. */
export type FunnelMoveChoiceInput = {
  choice: FunnelMoveChoice;
};

/** Lo que está por moverse: la tarjeta y lo elegido (al arrastrar ya viene la etapa; con el botón, todavía no). */
export type FunnelPendingMove = FunnelCardInput & {
  choice: FunnelMoveChoice | null;
};

/** Entrada de `open`: la tarjeta y, si se arrastró, la etapa de la columna donde se soltó. */
export type FunnelOpenMoveInput = FunnelCardInput & {
  to: FunnelStage | null;
};

/** Entrada de `useFunnelMove`: la sesión y qué hacer cuando el servidor ya movió a la persona. */
export type FunnelMoveHookInput = ApiAccessInput & {
  onMoved: (input: FunnelLeadDetailInput) => void;
};

/** Estado de "Mover a…": lo pendiente, si se está mandando, el error del servidor y las acciones del diálogo. */
export type FunnelMoveState = {
  pending: FunnelPendingMove | null;
  saving: boolean;
  error: string | null;
  open: (input: FunnelOpenMoveInput) => void;
  choose: (input: FunnelMoveChoiceInput) => void;
  close: () => void;
  confirm: () => Promise<void>;
};

/**
 * Entrada de `toDropMove`: qué tarjeta se arrastró (su `leadId`), sobre qué columna se soltó (su clave, o `null` fuera
 * de toda columna) y las columnas a la vista.
 */
export type FunnelDropInput = {
  activeId: UniqueIdentifier;
  overId: UniqueIdentifier | null;
  columns: readonly FunnelColumnDto[];
};

/**
 * Entrada de `useFunnelDrag`: las columnas a la vista, qué hacer al soltar una tarjeta en una columna permitida y al
 * soltarla en "Cita agendada" cuando solo se llega confirmando la cita (spec-31).
 */
export type FunnelDragHookInput = {
  columns: readonly FunnelColumnDto[];
  onDrop: (input: FunnelOpenMoveInput) => void;
  onDropConfirmVisit: (input: FunnelCardInput) => void;
};

/** Lo que está por confirmarse: la tarjeta y su solicitud (`null` mientras se pide, al soltar en el tablero). */
export type FunnelConfirmVisitPending = FunnelCardInput & {
  application: FunnelApplicationDto | null;
};

/** Entrada de abrir "Confirmar cita" desde la ficha: la tarjeta y su solicitud, ya cargada. */
export type FunnelConfirmVisitOpenInput = FunnelCardInput & {
  application: FunnelApplicationDto;
};

/** Entrada de `loadDropConfirmation`: con qué sesión se pide y la tarjeta que se soltó en "Cita agendada". */
export type FunnelDropConfirmationInput = Pick<ApiAccessInput, 'authToken'> & FunnelCardInput;

/**
 * Qué sale de soltar en "Cita agendada" (spec-31): su solicitud se puede confirmar (se abre el día), o el servidor sí
 * la movió (la tarjeta venía vieja y ese regreso sí se permite).
 */
export type FunnelDropConfirmation = { kind: 'confirm'; application: FunnelApplicationDto } | { kind: 'moved' };

/** Entrada de `useFunnelConfirmVisit`: la sesión y qué hacer cuando ya se confirmó (recargar tablero y ficha). */
export type FunnelConfirmVisitHookInput = ApiAccessInput & {
  onConfirmed: () => void;
};

/** Estado de "Confirmar cita": lo pendiente, el texto del servidor si no se puede, y abrir, cerrar y terminar. */
export type FunnelConfirmVisitState = {
  pending: FunnelConfirmVisitPending | null;
  error: string | null;
  open: (input: FunnelConfirmVisitOpenInput) => void;
  openFromDrop: (input: FunnelCardInput) => void;
  close: () => void;
  done: () => Promise<void>;
};

/** Props de la ventana "Confirmar cita": la sesión y su estado. */
export type FunnelConfirmVisitDialogProps = ApiAccessInput & {
  confirmVisit: FunnelConfirmVisitState;
};

/** Lo que da `useFunnelDrag` al `DndContext`: los sensores (puntero con distancia y teclado) y qué hacer al soltar. */
export type FunnelDragState = {
  sensors: SensorDescriptor<SensorOptions>[];
  onDragEnd: (event: DragEndEvent) => void;
};

/**
 * Estado de la pantalla: pestaña, buscador, tablero (ya filtrado), "Detalles del contacto" abierto (su ficha y su
 * pestaña en el celular), "Mover a…" y "Atendido".
 */
export type FunnelScreenState = FunnelTabInput & {
  attended: FunnelAttendedState;
  query: string;
  setQuery: (input: FunnelSearchQueryInput) => void;
  selectTab: (input: FunnelTabInput) => void;
  board: FunnelBoardState;
  columns: readonly FunnelColumnDto[];
  lead: FunnelLeadState;
  contactOpen: boolean;
  openDetail: (input: FunnelCardInput) => void;
  closeDetail: () => void;
  pane: FunnelContactPane;
  selectPane: (input: FunnelContactPaneInput) => void;
  move: FunnelMoveState;
  confirmVisit: FunnelConfirmVisitState;
};

/** Props de la pantalla: las de todos los paneles. */
export type FunnelPanelProps = AdminPanelProps;

/** Props de las pestañas: cuál está abierta, cuántas hay en cada una y cómo cambiar. */
export type FunnelTabsProps = FunnelTabInput & {
  counts: FunnelBoardDto['tabCounts'] | null;
  onSelect: (input: FunnelTabInput) => void;
};

/** Props del buscador. */
export type FunnelSearchBoxProps = {
  query: string;
  onChange: (input: FunnelSearchQueryInput) => void;
};

/** Props del encabezado: el buscador y cómo volver a los chats. */
export type FunnelHeaderProps = FunnelSearchBoxProps & {
  onBack: () => void;
};

/** Entrada de `onChange` del buscador: lo escrito. */
export type FunnelSearchQueryInput = {
  query: string;
};

/** Acciones de una tarjeta: abrir su ficha, su "Mover a…" y, en la pestaña de atención, su "Atendido". */
export type FunnelCardActions = {
  onOpenDetail: (input: FunnelCardInput) => void;
  onOpenMove: (input: FunnelOpenMoveInput) => void;
  onOpenAttended: (input: FunnelOpenAttendedInput) => void;
};

/** Props del tablero: las columnas a la vista, las acciones de las tarjetas y soltar en "Cita agendada" (spec-31). */
export type FunnelBoardProps = FunnelCardActions & Pick<FunnelDragHookInput, 'onDropConfirmVisit'> & {
  columns: readonly FunnelColumnDto[];
};

/** Props de una columna. */
export type FunnelColumnProps = FunnelCardActions & {
  column: FunnelColumnDto;
};

/** Props de una tarjeta. */
export type FunnelCardProps = FunnelCardActions & FunnelCardInput;

/** Props del historial de la ficha. */
export type FunnelHistoryProps = {
  history: readonly FunnelStageChangeDto[];
};

/** Props del diálogo "Mover a…": el estado de mover. */
export type FunnelMoveDialogProps = {
  move: FunnelMoveState;
};

/** Props de las opciones del diálogo: la tarjeta, lo elegido y cómo elegir. */
export type FunnelMoveOptionsProps = FunnelCardInput & Pick<FunnelMoveState, 'choose'> & {
  choice: FunnelMoveChoice | null;
};

/** Props de una opción del diálogo (una etapa o un motivo de Perdido). */
export type FunnelMoveOptionProps = Pick<FunnelMoveState, 'choose'> & {
  option: FunnelMoveChoice;
  label: string;
  checked: boolean;
};
