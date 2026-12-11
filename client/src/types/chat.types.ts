// Types de la pantalla de chat del panel (ChatWindow y sus piezas en components/chat/, spec-08 1c): props de cada
// componente y lo que entregan sus hooks. Solo types (§25).
import type { ChangeEventHandler, Dispatch, ReactNode, RefObject, SetStateAction } from 'react';
import type { ApiAccessInput, ApiOutcome } from './api.types';
import type { ConversationDto } from './conversation.types';
import type { MediaDownloadKind } from './media.types';
import type { MessageDto } from './message.types';
import type { PaymentReminderForm, PaymentReminderKind } from './paymentReminder.types';

/** Props de la pantalla de chat. */
export type ChatWindowProps = ApiAccessInput & {
  conversation: ConversationDto | null;
  onBack?: () => void;
};

/** Entrada de los hooks del chat abierto: la sesión y la conversación. */
export type OpenChatInput = ApiAccessInput & {
  conversation: ConversationDto;
};

/** Props del chat abierto (la pantalla de chat ya con una conversación). */
export type OpenChatProps = OpenChatInput & Pick<ChatWindowProps, 'onBack'>;

/** Contrato para agregar al historial visible un mensaje que se acaba de mandar. */
export type AddChatMessage = (message: MessageDto) => void;

/** Entrada de los hooks que mandan algo y lo agregan al historial. */
export type ChatSenderInput = OpenChatInput & {
  onSent: AddChatMessage;
};

/**
 * Lo que entrega `useChatMessages`: el historial, si está cargando, cómo agregar un mensaje enviado y la carga de los
 * anteriores (spec-49).
 */
export type ChatMessagesState = ChatOlderPages & {
  messages: MessageDto[];
  loading: boolean;
  addMessage: AddChatMessage;
};

/** Mensajes anteriores del chat (spec-49): si quedan en el servidor, si se están pidiendo y cómo pedirlos. */
export type ChatOlderPages = {
  hasMore: boolean;
  loadingOlder: boolean;
  loadOlder: () => void;
};

/** Lo que entrega `useOlderChatPages`: si se están pidiendo los anteriores y cómo pedirlos. */
export type OlderChatPagesState = Pick<ChatOlderPages, 'loadingOlder' | 'loadOlder'>;

/**
 * Entrada de `useOlderChatPages`: la sesión, el chat, el historial que ya se tiene, si el servidor dijo que hay más y
 * cómo actualizar los dos.
 */
export type OlderChatPagesInput = OpenChatInput & {
  messages: MessageDto[];
  hasMore: boolean;
  setMessages: Dispatch<SetStateAction<MessageDto[]>>;
  setHasMore: Dispatch<SetStateAction<boolean>>;
};

/** Entrada de `useChatScroll`: el chat abierto, su historial y la carga de los anteriores. */
export type ChatScrollInput = ChatOlderPages & {
  waId: string;
  messages: MessageDto[];
};

/** Lo que entrega `useChatScroll`: el contenedor con scroll del historial y qué hacer cuando se mueve. */
export type ChatScrollState = {
  containerRef: RefObject<HTMLDivElement>;
  onScroll: () => void;
};

/** Dónde estaba el asesor al cambiar el historial: primer y último mensaje y su distancia al final (px). */
export type ChatScrollMarks = {
  oldestId: string | null;
  newestId: string | null;
  initialDone: boolean;
  atBottom: boolean;
  anchorFromBottom: number | null;
};

/** Entrada de las medidas del scroll del chat: el contenedor del historial. */
export type ChatScrollContainerInput = {
  container: HTMLDivElement;
};

/** Entrada de `restoreChatScroll`: el contenedor, las marcas de antes y el historial nuevo (con al menos un mensaje). */
export type ChatScrollRestoreInput = {
  container: HTMLDivElement;
  marks: ChatScrollMarks;
  messages: MessageDto[];
};

/** Entrada de un cambio de valor en un selector del chat (etapa o estado de verificación). */
export type SelectValueInput = {
  value: string;
};

/** Lo que entrega `useConversationControls`: la etapa y el estado de verificación, y cómo cambiarlos. */
export type ConversationControlsState = {
  stage: string;
  verificationStatus: string;
  changeStage: (input: SelectValueInput) => void;
  changeVerificationStatus: (input: SelectValueInput) => void;
};

/**
 * Entrada de `runChatAction`: la llamada y los avisos de siempre si falla (uno si el servidor respondió con error,
 * otro si no hubo conexión).
 */
export type ChatActionInput<TData> = {
  request: () => Promise<ApiOutcome<TData>>;
  onUnauthorized: () => void;
  serverErrorMessage: string;
  connectionErrorMessage: string;
};

/** Lo que entrega `useChatComposer`: el texto que se escribe, si se está mandando y cómo mandarlo. */
export type ChatComposerState = {
  inputText: string;
  setInputText: Dispatch<SetStateAction<string>>;
  sending: boolean;
  send: () => void;
};

/** Estado común de una ventana de envío (abierta, enviando, error). */
export type SendModalState = {
  open: boolean;
  sending: boolean;
  error: string | null;
  openModal: () => void;
  close: () => void;
  send: () => void;
};

/** Antes de mandar desde una ventana: el envío listo, o el mensaje a mostrar si falta algo. */
export type SendModalPrepareOutcome =
  | { ok: true; request: () => Promise<ApiOutcome<MessageDto>> }
  | { ok: false; message: string };

/**
 * Entrada de `useSendModal`: cómo preparar el envío con lo capturado, qué hacer con el mensaje enviado, el aviso si
 * falla sin mensaje y qué limpiar al terminar bien.
 */
export type SendModalInput = Pick<ApiAccessInput, 'onUnauthorized'> & {
  prepare: () => SendModalPrepareOutcome;
  onSent: AddChatMessage;
  fallbackErrorMessage: string;
  onDone?: () => void;
};

/** Lo que entrega `useProofVideo`: la ventana y el video elegido. */
export type ProofVideoState = SendModalState & {
  video: File | null;
  setVideo: Dispatch<SetStateAction<File | null>>;
};

/** Entrada de `updateForm`: los datos de la ventana que cambiaron. */
export type PaymentReminderFormChangeInput = Partial<PaymentReminderForm>;

/** Lo que entrega `usePaymentReminder`: la ventana y lo capturado. */
export type PaymentReminderState = SendModalState & {
  form: PaymentReminderForm;
  updateForm: (input: PaymentReminderFormChangeInput) => void;
};

/** Props del encabezado del chat: la conversación (su nombre, número y crédito, spec-16) y su etapa actual. */
export type ChatHeaderProps = {
  conversation: ConversationDto;
  stage: string;
  onBack?: (() => void) | undefined;
  onToggleActions: () => void;
};

/** Entrada de `chatHeaderSubtitle`: la conversación y su etapa actual (la que acaba de cambiar el asesor). */
export type ChatHeaderSubtitleInput = {
  conversation: ConversationDto;
  stage: string;
};

/** Props del panel de acciones del asesor. */
export type AdvisorPanelProps = {
  controls: ConversationControlsState;
  onOpenReminder: () => void;
  onOpenProofVideo: () => void;
  onOpenPiloto: () => void;
};

/** Props de un botón del panel de acciones del asesor. */
export type AdvisorActionButtonProps = {
  title: string;
  onClick: () => void;
  children: ReactNode;
};

/** Props del marco de una ventana: título, si está ocupada (no se cierra) y cómo cerrarla. */
export type ModalShellProps = {
  title: ReactNode;
  busy: boolean;
  onClose: () => void;
  /** Ventanas largas: alto máximo con scroll. */
  scrollable?: boolean;
  children: ReactNode;
};

/** Props de los botones "Cancelar" / "Enviar" de una ventana. */
export type ModalActionsProps = {
  sending: boolean;
  sendDisabled: boolean;
  onCancel: () => void;
  onSend: () => void;
};

/** Props de la ventana del video de ejemplo del comprobante. */
export type ProofVideoModalProps = {
  waId: string;
  state: ProofVideoState;
};

/** Props de la ventana del recordatorio de pago. */
export type PaymentReminderModalProps = {
  state: PaymentReminderState;
};

/** Entrada de `optionButtonStyle`: si el botón es la opción elegida. */
export type OptionButtonStyleInput = {
  active: boolean;
};

/** Props de los botones para elegir el tipo de recordatorio. */
export type ReminderKindPickerProps = {
  selected: PaymentReminderKind;
  disabled: boolean;
  onSelect: (input: Pick<PaymentReminderForm, 'tipo'>) => void;
};

/** Props de un campo de texto con su etiqueta en una ventana. */
export type LabeledInputProps = {
  label: ReactNode;
  value: string;
  placeholder: string;
  disabled: boolean;
  onChange: ChangeEventHandler<HTMLInputElement>;
  maxLength?: number;
};

/** Props del historial del chat. */
export type MessageListProps = Pick<ApiAccessInput, 'authToken' | 'onUnauthorized'> &
  ChatScrollState & {
    messages: MessageDto[];
    loading: boolean;
    loadingOlder: boolean;
  };

/** Props de un mensaje del historial (y de sus piezas). */
export type MessageBubbleProps = Pick<ApiAccessInput, 'authToken' | 'onUnauthorized'> & {
  message: MessageDto;
};

/** Props de las palomitas de entrega de un mensaje saliente. */
export type DeliveryTicksProps = Pick<MessageDto, 'status'>;


/** Props de una imagen del historial con su liga de descarga. */
export type ImageWithDownloadProps = Pick<ApiAccessInput, 'authToken' | 'onUnauthorized'> & {
  mediaUrl: string;
  alt: string;
  date: string;
};

/** Props de la liga de descarga de una media. */
export type DownloadLinkProps = {
  url: string;
  mediaUrl: string;
  kind: MediaDownloadKind;
  date: string;
  caption?: string | undefined;
  children: ReactNode;
};

/** Props de la caja de texto para escribir al cliente. */
export type ChatInputProps = {
  stage: string;
  composer: ChatComposerState;
};
