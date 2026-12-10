// Props de las piezas de la pantalla "Embudo" (spec-14): la pantalla, el encabezado y sus pestañas, el contador
// "N por confirmar" (spec-36), el tablero, sus columnas y tarjetas (con su encabezado, su aviso del último mensaje, su
// solicitud de atención y su marca "Por confirmar"), el historial de la ficha y los diálogos. Las formas que manda el
// servidor y el estado de los hooks viven en funnel.types.ts. Solo types (§25).
import type { useDraggable } from '@dnd-kit/core';
import type { AdminPanelProps, ApiAccessInput } from './api.types';
import type {
  FunnelAttendedState,
  FunnelAttentionInput,
  FunnelBoardDto,
  FunnelCardInput,
  FunnelColumnDto,
  FunnelConfirmVisitState,
  FunnelDragHookInput,
  FunnelLastMessageNoticeInput,
  FunnelMoveChoice,
  FunnelMoveState,
  FunnelOpenAttendedInput,
  FunnelOpenMoveInput,
  FunnelPendingConfirmTextInput,
  FunnelPendingInput,
  FunnelPendingMessageDto,
  FunnelSearchQueryInput,
  FunnelStageChangeDto,
  FunnelTabInput
} from './funnel.types';

/** Props de la pantalla: las de todos los paneles. */
export type FunnelPanelProps = AdminPanelProps;

/** Props de las pestañas: cuál está abierta, cuántas hay en cada una y cómo cambiar. */
export type FunnelTabsProps = FunnelTabInput & {
  counts: FunnelBoardDto['tabCounts'] | null;
  onSelect: (input: FunnelTabInput) => void;
};

/**
 * Props del contador "N por confirmar" (spec-36): cuántas hay en la pestaña (`null` mientras carga), si el filtro está
 * puesto y cómo ponerlo o quitarlo.
 */
export type FunnelPendingConfirmFilterProps = {
  count: number | null;
  active: boolean;
  onToggle: () => void;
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

/** Acciones de una tarjeta: abrir su ficha, su "Mover a…" y, en la pestaña de atención, su "Atendido". */
export type FunnelCardActions = {
  onOpenDetail: (input: FunnelCardInput) => void;
  onOpenMove: (input: FunnelOpenMoveInput) => void;
  onOpenAttended: (input: FunnelOpenAttendedInput) => void;
};

/** Props del tablero: las columnas a la vista, las acciones de las tarjetas y soltar en "Cita agendada" (spec-31). */
export type FunnelBoardProps = FunnelCardActions &
  Pick<FunnelDragHookInput, 'onDropConfirmVisit'> & {
    columns: readonly FunnelColumnDto[];
  };

/** Props de una columna. */
export type FunnelColumnProps = FunnelCardActions & {
  column: FunnelColumnDto;
};

/** Props de una tarjeta. */
export type FunnelCardProps = FunnelCardActions & FunnelCardInput;

/** Props de la copia de la tarjeta que sigue al puntero mientras se arrastra (spec-36): la tarjeta. */
export type FunnelCardPreviewProps = FunnelCardInput;

/** Atributos y eventos que `useDraggable` pone en el asa de arrastre. */
export type FunnelDragHandleProps = Pick<ReturnType<typeof useDraggable>, 'attributes' | 'listeners'>;

/** Props del encabezado de la tarjeta: la tarjeta, si se puede arrastrar y lo que pide `useDraggable` para el asa. */
export type FunnelCardHeaderProps = FunnelCardInput &
  Pick<FunnelCardActions, 'onOpenDetail'> & {
    movable: boolean;
    handleProps: FunnelDragHandleProps;
  };

/** Props de la marca "Por confirmar" de la tarjeta (spec-36): desde cuándo corren las 24 h. */
export type FunnelPendingConfirmMarkProps = Pick<FunnelPendingConfirmTextInput, 'pendingConfirmation'>;

/** Props del aviso del último mensaje: el de la tarjeta (o `null`). */
export type FunnelLastMessageNoticeProps = Pick<FunnelLastMessageNoticeInput, 'lastMessage'>;

/** Props de "Pidió:" y "Después escribió:" en la tarjeta: el motivo y el último mensaje sin responder (si hay). */
export type FunnelAttentionSummaryProps = FunnelAttentionInput;

/** Props de la solicitud en la tarjeta: la solicitud y cómo abrir "Atendido" para esta tarjeta. */
export type FunnelAttentionInfoProps = FunnelOpenAttendedInput & Pick<FunnelCardActions, 'onOpenAttended'>;

/** Props de "N mensajes sin responder" (punto azul) o "Respondido"; `size` es el texto de la tarjeta o de la ficha. */
export type FunnelPendingInfoProps = FunnelPendingInput & {
  size: 'card' | 'box';
};

/** Props de la lista "Después escribió" de la ficha: los mensajes sin responder, con su hora. */
export type FunnelPendingMessagesProps = {
  messages: readonly FunnelPendingMessageDto[];
};

/** Props del historial de la ficha. */
export type FunnelHistoryProps = {
  history: readonly FunnelStageChangeDto[];
};

/** Props del diálogo "Marcar como atendido": el estado de "Atendido". */
export type FunnelAttendedDialogProps = {
  attended: FunnelAttendedState;
};

/** Props de la ventana "Confirmar cita": la sesión y su estado. */
export type FunnelConfirmVisitDialogProps = ApiAccessInput & {
  confirmVisit: FunnelConfirmVisitState;
};

/**
 * Props del diálogo "Mover a…", de sus botones (Confirmar, o "Avisarle por WhatsApp" / "Mover sin avisar" con "No
 * cumplió condiciones", spec-44) y del texto del aviso después de mover: el estado de mover.
 */
export type FunnelMoveDialogProps = {
  move: FunnelMoveState;
};

/** Props de las opciones del diálogo: la tarjeta, lo elegido y cómo elegir. */
export type FunnelMoveOptionsProps = FunnelCardInput &
  Pick<FunnelMoveState, 'choose'> & {
    choice: FunnelMoveChoice | null;
  };

/** Props de una opción del diálogo (una etapa o un motivo de Perdido). */
export type FunnelMoveOptionProps = Pick<FunnelMoveState, 'choose'> & {
  option: FunnelMoveChoice;
  label: string;
  checked: boolean;
};
