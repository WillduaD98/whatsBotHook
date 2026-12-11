// Types del tablero del embudo (spec-14 tareas A y A2a): lo que se lee para armar las tarjetas (persona del embudo,
// prospecto, campaña, quién mandó el último mensaje, bloqueo de spec-35, marca "Por confirmar" de spec-36), las
// columnas y la ficha ya armadas, y lo que responde al panel (DTO: ids en texto, fechas en ISO, §3). Las etapas,
// motivos y reglas viven en funnel.types; los conteos y sus pipelines, en funnelCount.types. Solo types (§2).
import type { FUNNEL_ATTENTION_CARD_STATUSES, FUNNEL_LAST_MESSAGE_SENDERS } from "../shared/funnel.constants.js";
import type { AttentionPending, AttentionPendingDto } from "./attention.types.js";
import type { CampaignKeywordDisplayText } from "./campaign.types.js";
import type {
  ContactBlockAttentionDto,
  ContactBlockChangeDto,
  ContactBlockChangeLean,
  ContactBlockDto,
  ContactBlockSummaryLean
} from "./contactBlock.types.js";
import type { CoverageCircleLean, GeoPoint } from "./coverage.types.js";
import type { CoverageNames } from "./coverageNames.types.js";
import type { CreditContact } from "./credit.types.js";
import type { MetaEventDto, MetaEventSummaryLean } from "./metaEvents.types.js";
import type { ConversationDto, ConversationLean } from "./conversation.types.js";
import type { CalendarDay, NowInput } from "./date.types.js";
import type { MessageLean } from "./panelMessage.types.js";
import type { WaId } from "./whatsapp.types.js";
import type {
  FunnelApplicationDto,
  FunnelApplicationLean,
  FunnelPlacedDto,
  FunnelProspectAnswers,
  FunnelProspectAnswersDto
} from "./funnelDetail.types.js";
import type { ChangeActorDto } from "./changeActor.types.js";
import type { LoadedClienteLean } from "./funnelCount.types.js";
import type {
  FunnelColumnKey,
  FunnelColumnRow,
  FunnelLeadLean,
  FunnelLostReason,
  FunnelMover,
  FunnelStage,
  FunnelStageChangeLean,
  FunnelTab
} from "./funnel.types.js";
import type { ProspectLean, ProspectStep } from "./prospect.types.js";

/**
 * Lo que se lee de `Prospect` para la tarjeta y la ficha (WD 2026-12-07, A2a): nombre, monto y plazo, zona, en qué
 * pregunta va y día de la visita; desde spec-14 A6c, su ciudad (del catálogo o la de "Otro") y a qué se dedica; desde
 * spec-32, la zona de cobertura donde cayó y el punto de su negocio (para "Ver en mapa"); desde spec-36, su desenlace
 * (para la marca "Por confirmar"). Ni fotos, ni comprobante.
 */
export type FunnelProspectSummaryLean = Pick<
  ProspectLean,
  | "waId"
  | "outcome"
  | "fullName"
  | "amount"
  | "termWeeks"
  | "coverageKind"
  | "step"
  | "visitDate"
  | "cityId"
  | "otherCityText"
  | "businessDescription"
  | "matchedCircleId"
  | "location"
>;

/** Zona de cobertura leída para las tarjetas (spec-32): su nombre y su ciudad. */
export type FunnelCoverageCircleLean = Pick<CoverageCircleLean, "_id" | "name" | "cityId">;

/**
 * Dónde cae la cobertura de una tarjeta (spec-32): la ciudad de la zona donde cayó su ubicación (o la que eligió, si
 * no cayó en una o esa ciudad no está en el catálogo) y el nombre de la zona (`null` si no cayó en una).
 */
export type FunnelCoverageZone = {
  cityName: string | null;
  zoneName: string | null;
};

/** Conversación de la pestaña "Atención personalizada": su id, teléfono, último mensaje y su solicitud. */
export type AsesorConversationLean = Pick<ConversationLean, "_id" | "waId" | "lastUserInteractionAt" | "attention">;

/** Estado de la solicitud en la tarjeta: escribiendo, en espera o "Sin contestar". */
export type FunnelAttentionCardStatus = (typeof FUNNEL_ATTENTION_CARD_STATUSES)[number];

/**
 * La solicitud de atención en la tarjeta como la recibe el panel: el id de la conversación (para "Atendido"), nombre y
 * motivo (`null` si no los dio), desde cuándo espera (ISO), su estado y sus mensajes sin responder (`null` si no tiene,
 * spec-14 A6b).
 */
export type FunnelAttentionCardDto = {
  conversationId: string;
  name: string | null;
  reason: string | null;
  waitingSince: string;
  status: FunnelAttentionCardStatus;
  pending: AttentionPendingDto | null;
};

/**
 * Entrada de `toAttentionCardDto`: la conversación de la tarjeta, sus mensajes sin responder y si van con su lista
 * (solo en la ficha).
 */
export type AttentionCardDtoInput = {
  conversation: AsesorConversationLean;
  pending: AttentionPending | null;
  withMessages: boolean;
};

/** Entrada de `pendingReference`: la conversación de la pestaña de atención. */
export type PendingReferenceInput = {
  conversation: AsesorConversationLean;
};

/** Las conversaciones de la pestaña de atención (base de las entradas de pendientes y de su orden). */
export type AttentionConversationsInput = {
  conversations: readonly AsesorConversationLean[];
};

/** Entrada de `readPendingByWaId`: las conversaciones cuyos pendientes se leen y el momento actual. */
export type ReadPendingInput = AttentionConversationsInput & NowInput;

/** Entrada de `sortAttentionConversations`: las conversaciones en su orden actual y sus pendientes por teléfono. */
export type SortAttentionConversationsInput = AttentionConversationsInput & {
  pendingByWaId: ReadonlyMap<WaId, AttentionPending>;
};

/**
 * La pestaña "Atención personalizada" leída completa: todas sus conversaciones, primero las que tienen pendientes
 * (spec-14 A6b), y los pendientes de cada una por teléfono.
 */
export type AttentionTab = {
  conversations: AsesorConversationLean[];
  pendingByWaId: ReadonlyMap<WaId, AttentionPending>;
};

/** Lo de la pestaña de atención en la tarjeta de la ficha: su conversación y sus pendientes (`null` si no está ahí). */
export type AttentionCardParts = Pick<FunnelCard, "conversation" | "pending">;

/** Entrada de los lectores de pestaña y del contador: la pestaña de atención ya leída una vez por consulta. */
export type FunnelBoardReadInput = {
  attentionTab: AttentionTab;
};

/**
 * Entrada de las búsquedas por varios teléfonos (`readCardSupport`, `readCardLastMessages` y
 * `buildFunnelLastMessagePipeline`, spec-30).
 */
export type FunnelWaIdsInput = {
  waIds: readonly WaId[];
};

/** Quién mandó el último mensaje en la tarjeta (spec-30): el cliente o nosotros (bot o equipo). */
export type FunnelLastMessageSender = (typeof FUNNEL_LAST_MESSAGE_SENDERS)[number];

/** El último mensaje de una conversación como lo lee la tarjeta (spec-30): solo su dirección y su fecha (sin texto, §18). */
export type FunnelLastMessageLean = Pick<MessageLean, "direction"> & {
  at: Date;
};

/** Fila del aggregate del último mensaje (`buildFunnelLastMessagePipeline`): el teléfono y su último mensaje. */
export type FunnelLastMessageRow = FunnelLastMessageLean & {
  waId: WaId;
};

/** Entrada de `toLastMessagesByWaId`: las filas leídas del último mensaje. */
export type FunnelLastMessageRowsInput = {
  rows: readonly FunnelLastMessageRow[];
};

/** Entrada de `toLastMessageDto`: el último mensaje leído de la tarjeta. */
export type FunnelLastMessageDtoInput = {
  lastMessage: FunnelLastMessageLean;
};

/** El último mensaje como lo recibe el panel (spec-30): quién lo mandó y cuándo (ISO). */
export type FunnelLastMessageDto = {
  from: FunnelLastMessageSender;
  at: string;
};

/** Entrada de `toProspectsByWaId`: los prospectos leídos. */
export type FunnelProspectSummariesInput = {
  rows: readonly FunnelProspectSummaryLean[];
};

/**
 * Id y teléfono de una conversación (para abrir la ficha por conversación, spec-14 A5a) y su último mensaje del
 * cliente (abre la ventana de 24 h de la marca "Por confirmar", spec-36).
 */
export type ConversationRefLean = Pick<ConversationLean, "_id" | "waId" | "lastUserInteractionAt">;

/** Entrada de `toConversationIdsByWaId` y `toLastUserInteractionsByWaId`: las conversaciones leídas. */
export type ConversationRefsInput = {
  rows: readonly ConversationRefLean[];
};

/**
 * Datos de apoyo de las tarjetas, por teléfono: su prospecto (si lo fue), lo que se muestra de su última campaña, el
 * id (en texto) de su conversación, si ya escribió, y el crédito ligado a su teléfono (spec-16).
 */
export type FunnelCardSupport = {
  prospectsByWaId: ReadonlyMap<WaId, FunnelProspectSummaryLean>;
  cityNameByWaId: ReadonlyMap<WaId, string>;
  /** Ciudad y zona de cobertura de cada prospecto (spec-32). */
  coverageByWaId: ReadonlyMap<WaId, FunnelCoverageZone>;
  campaignByWaId: ReadonlyMap<WaId, CampaignKeywordDisplayText>;
  conversationIdByWaId: ReadonlyMap<WaId, string>;
  /** El último mensaje del cliente de cada conversación (spec-36); quien no ha escrito o no tiene fecha no está. */
  lastUserInteractionByWaId: ReadonlyMap<WaId, Date>;
  creditContactByWaId: ReadonlyMap<WaId, CreditContact>;
  /**
   * Bloqueo de cada teléfono (spec-35), con la llave en el formato interno: los activos y los desbloqueados con marca
   * de atención.
   */
  blockByWaId: ReadonlyMap<WaId, ContactBlockSummaryLean>;
};

/** Entrada de `toFunnelCard`: la persona del embudo (si está), su teléfono y los datos de apoyo. */
export type FunnelCardInput = {
  lead: FunnelLeadLean | null;
  waId: WaId;
  support: FunnelCardSupport;
};

/**
 * Entrada de `toFunnelProspectDetailDto`: el prospecto de la tarjeta, si lo fue, el nombre de su ciudad y su ciudad y
 * zona de cobertura (spec-32).
 */
export type FunnelProspectDetailInput = {
  prospect: FunnelProspectSummaryLean | null;
  cityName: string | null;
  coverage: FunnelCoverageZone | null;
};

/** Entrada de `toCityNamesByWaId`: los prospectos leídos y los nombres de sus ciudades del catálogo. */
export type ProspectCityNamesInput = {
  prospects: readonly FunnelProspectSummaryLean[];
  names: CoverageNames;
};

/** Entrada de `matchedCircleIdsOf` y `readMatchedCircles` (spec-32): los prospectos leídos del tablero. */
export type FunnelMatchedCirclesInput = Pick<ProspectCityNamesInput, "prospects">;

/** Entrada de `circlePlacesOf` (spec-32): las zonas leídas, para pedir el nombre de sus ciudades. */
export type FunnelCoverageCirclesInput = {
  circles: readonly FunnelCoverageCircleLean[];
};

/** Entrada de `toCoverageZonesByWaId` (spec-32): los prospectos, sus zonas leídas y los nombres del catálogo. */
export type FunnelCoverageZonesInput = ProspectCityNamesInput & FunnelCoverageCirclesInput;

/** Entrada de `toCoverageDetailDto` (spec-32): el prospecto de la tarjeta y su ciudad y zona de cobertura. */
export type FunnelCoverageDetailInput = {
  prospect: FunnelProspectSummaryLean;
  coverage: FunnelCoverageZone | null;
};

/** La parte de cobertura del detalle de la tarjeta (spec-32): ciudad, zona y el punto de su negocio. */
export type FunnelCoverageDetailDto = Pick<FunnelProspectDetailDto, "coverageCityName" | "coverageZoneName" | "businessLocation">;

/** Entrada de `coverageZoneOf`: un prospecto, las zonas por id (en texto) y los nombres del catálogo. */
export type FunnelCoverageZoneInput = {
  prospect: FunnelProspectSummaryLean;
  circlesById: ReadonlyMap<string, FunnelCoverageCircleLean>;
  names: CoverageNames;
};

/** Entrada de `toLoadedClienteCards`: los clientes cargados del reporte del Piloto y los datos de apoyo. */
export type LoadedClienteCardsInput = {
  clientes: readonly LoadedClienteLean[];
  support: FunnelCardSupport;
};

/** Entrada de `toAsesorCards`: las conversaciones con asesor, sus personas del embudo, los datos de apoyo y sus pendientes. */
export type AsesorCardsInput = {
  conversations: readonly AsesorConversationLean[];
  leads: readonly FunnelLeadLean[];
  support: FunnelCardSupport;
  pendingByWaId: ReadonlyMap<WaId, AttentionPending>;
};

/**
 * Una tarjeta del tablero ya armada, antes de pasar a DTO. `conversationId`: el de su conversación, si ya escribió.
 * `conversation`: su solicitud, solo si está en "Atención personalizada"; `pending`: sus mensajes sin responder, solo
 * ahí y si tiene (spec-14 A6b). `creditContact`: el crédito ligado a su teléfono (spec-16), si tiene.
 */
export type FunnelCard = {
  lead: FunnelLeadLean | null;
  waId: WaId;
  prospect: FunnelProspectSummaryLean | null;
  campaignKeyword: CampaignKeywordDisplayText | null;
  conversationId: string | null;
  cityName: string | null;
  /** Ciudad y zona de cobertura (spec-32); `null` si nunca fue prospecto. */
  coverage: FunnelCoverageZone | null;
  conversation: AsesorConversationLean | null;
  pending: AttentionPending | null;
  creditContact: CreditContact | null;
  /** Su bloqueo activo (spec-35); `null` si no está bloqueado. */
  block: ContactBlockSummaryLean | null;
  /** Desde cuándo tiene la marca de atención (moroso desbloqueado a mano, WD 2026-12-10); `null` si no la tiene. */
  blockAttention: Date | null;
  /** El último mensaje del cliente, si ya escribió (abre la ventana de 24 h de la marca "Por confirmar", spec-36). */
  lastUserInteractionAt: Date | null;
  /** Solo en "Solicitud completa" y "Cita agendada" del tablero de prospectos (spec-30); `null` en lo demás. */
  lastMessage: FunnelLastMessageLean | null;
};

/** Cuántas personas hay en cada pestaña del tablero. */
export type FunnelTabCounts = Record<FunnelTab, number>;

/** Lo que lee el tablero para una pestaña: sus columnas y el contador de cada pestaña. */
export type FunnelBoard = {
  columns: FunnelColumn[];
  tabCounts: FunnelTabCounts;
  /** Cuántas tarjetas de la pestaña llevan la marca "Por confirmar" (spec-36), sin el tope por columna. */
  pendingConfirmationCount: number;
};

/** Una columna del tablero ya armada: su clave, cuántas hay en total y sus primeras tarjetas. */
export type FunnelColumn = {
  key: FunnelColumnKey;
  count: number;
  cards: FunnelCard[];
};

/** Entrada de `toFunnelColumns`: las filas del aggregate, el orden de las columnas y los datos de apoyo. */
export type FunnelColumnsInput = {
  rows: readonly FunnelColumnRow[];
  keys: readonly FunnelColumnKey[];
  support: FunnelCardSupport;
  /** El último mensaje de las tarjetas que lo muestran (spec-30); las demás no están. */
  lastMessageByWaId: ReadonlyMap<WaId, FunnelLastMessageLean>;
};

/** Entrada de `lastMessageWaIds` (spec-30): las filas del aggregate de columnas. */
export type FunnelColumnRowsInput = Pick<FunnelColumnsInput, "rows">;

/**
 * Entrada de `toFunnelCardDto`: la tarjeta, el momento de la consulta y si sus mensajes sin responder van con su lista
 * (solo en la ficha, spec-14 A6c).
 */
export type FunnelCardDtoInput = {
  card: FunnelCard;
  now: Date;
  withPendingMessages: boolean;
};

/** Entrada de `toFunnelBoardDto`: la pestaña, lo leído del tablero y el momento de la consulta. */
export type FunnelBoardDtoInput = {
  tab: FunnelTab;
  board: FunnelBoard;
  now: Date;
};

/**
 * La ficha ya leída: la tarjeta (con su solicitud si está en atención), su historial (lo más reciente primero; vacío
 * si no está en el embudo), lo que contestó como prospecto y su solicitud de crédito (spec-31), y su conversación
 * (`null` si no lo fue o no ha escrito).
 */
export type FunnelLeadDetail = {
  card: FunnelCard;
  history: FunnelStageChangeLean[];
  answers: FunnelProspectAnswers | null;
  /** Su solicitud de crédito (spec-31); `null` si nunca fue prospecto. */
  application: FunnelApplicationLean | null;
  conversation: ConversationLean | null;
  /** Sus eventos a Meta (spec-17 C1b), del más viejo al más nuevo; `[]` sin persona del embudo o sin eventos. */
  metaEvents: MetaEventSummaryLean[];
  /** Sus bloqueos y desbloqueos (spec-35), lo más reciente primero; `[]` si nunca se bloqueó. */
  blockHistory: ContactBlockChangeLean[];
};

/** Entrada de `toFunnelStageChangeDto`: un cambio del historial. */
export type FunnelStageChangeDtoInput = {
  change: FunnelStageChangeLean;
};

/** Entrada de `toFunnelLeadDetailDto`: la ficha y el momento de la consulta. */
export type FunnelLeadDetailDtoInput = {
  detail: FunnelLeadDetail;
  now: Date;
};

/**
 * Detalle del prospecto en la tarjeta y la ficha: monto y plazo, ciudad y a qué se dedica (la línea de la tarjeta,
 * spec-14 A6c), zona, en qué pregunta va (la clave del paso; el texto lo pone el panel) y el día de la visita
 * (`YYYY-MM-DD`). Todo `null` si no lo ha contestado o nunca fue
 * prospecto.
 */
export type FunnelProspectDetailDto = {
  amount: number | null;
  termWeeks: number | null;
  cityName: string | null;
  businessDescription: string | null;
  coverageKind: ProspectLean["coverageKind"] | null;
  step: ProspectStep | null;
  visitDate: CalendarDay | null;
  /** La ciudad de la zona donde cayó su ubicación, o la que eligió (spec-32). */
  coverageCityName: string | null;
  /** El nombre de la zona de cobertura donde cayó, o `null` (spec-32). */
  coverageZoneName: string | null;
  /** El punto que mandó de su negocio, para "Ver en mapa" (spec-32); `null` si todavía no lo manda. */
  businessLocation: GeoPoint | null;
};

/**
 * Tarjeta del tablero como la recibe el panel. `leadId` es `null` en un cliente cargado o en una conversación con
 * asesor que no está en el embudo; entonces tampoco hay etapa ni movimientos. `conversationId`: el de su conversación
 * (para abrir la ficha sin `leadId`), `null` si nunca ha escrito. `stale`: más de 24 horas en la misma etapa.
 * `allowedMoves`: las etapas a las que el panel la puede mover (la regla vive en el servidor).
 */
export type FunnelCardDto = {
  leadId: string | null;
  conversationId: string | null;
  waId: WaId;
  displayName: string | null;
  /** Nombre del titular según el CSV de créditos (spec-16); sin el número de crédito, por minimización. */
  creditName: string | null;
  stage: FunnelStage | null;
  lostReason: FunnelLostReason | null;
  stageEnteredAt: string | null;
  stale: boolean;
  allowedMoves: FunnelStage[];
  campaignKeyword: CampaignKeywordDisplayText | null;
  prospect: FunnelProspectDetailDto;
  /** Solo en la pestaña "Atención personalizada" (spec-14 A4a); `null` en las demás. */
  attention: FunnelAttentionCardDto | null;
  /** Quién mandó el último mensaje y cuándo (spec-30); `null` sin mensajes o fuera de las dos columnas que lo muestran. */
  lastMessage: FunnelLastMessageDto | null;
  /** Su bloqueo activo para el sello rojo (spec-35); `null` si no está bloqueado (entonces tampoco tiene movimientos). */
  block: ContactBlockDto | null;
  /** Su marca de atención para el sello (moroso desbloqueado a mano, WD 2026-12-10); `null` si no la tiene. */
  blockAttention: ContactBlockAttentionDto | null;
  /**
   * La marca "Por confirmar" (spec-36): solo si su solicitud está POR_CONFIRMAR y la tarjeta no está en Perdido; lleva
   * su último mensaje (ISO, o `null` si no se sabe) para contar las 24 h. `null` si no la lleva.
   */
  pendingConfirmation: FunnelPendingConfirmationDto | null;
};

/** La marca "Por confirmar" de una tarjeta (spec-36): desde cuándo corre la ventana de 24 h (ISO, o `null`). */
export type FunnelPendingConfirmationDto = {
  lastUserInteractionAt: string | null;
};

/** Entrada de `toPendingConfirmationDto`: la tarjeta ya armada. */
export type FunnelPendingConfirmationInput = {
  card: FunnelCard;
};

/** Lo que aporta a la tarjeta su persona del embudo (todo vacío si no está en él). */
export type FunnelCardLeadFieldsDto = Pick<FunnelCardDto, "leadId" | "stage" | "lostReason" | "stageEnteredAt" | "stale" | "allowedMoves">;

/** Entrada de `toCardLeadFieldsDto`: la persona del embudo (si está), si está bloqueada y el momento de la consulta. */
export type FunnelCardLeadFieldsInput = {
  lead: FunnelLeadLean | null;
  blocked: boolean;
  now: Date;
};

/** Columna del tablero como la recibe el panel; `movedBy` es `null` en las que no son una etapa del prospecto. */
export type FunnelColumnDto = {
  key: FunnelColumnKey;
  count: number;
  movedBy: FunnelMover | null;
  items: FunnelCardDto[];
};

/** Respuesta de `GET /api/funnel?tab=…`: la pestaña, sus columnas y el contador de cada pestaña. */
export type FunnelBoardDto = {
  tab: FunnelTab;
  tabCounts: FunnelTabCounts;
  /** "N por confirmar" (spec-36): las tarjetas de la pestaña con la marca, contadas en el servidor sin el tope. */
  pendingConfirmationCount: number;
  columns: FunnelColumnDto[];
};

/** Un cambio del historial como lo recibe el panel (fecha en ISO). */
export type FunnelStageChangeDto = {
  from: FunnelStage | null;
  to: FunnelStage;
  lostReason: FunnelLostReason | null;
  actor: ChangeActorDto;
  at: string;
};

/**
 * Respuesta de `GET /api/funnel/:id`, `GET /api/funnel/conversation/:conversationId` y `POST /api/funnel/:id/move`:
 * la tarjeta, su historial, "Datos del prospecto" y su solicitud (spec-31; los dos `null` si nunca fue prospecto) y
 * su conversación para el chat (`null` si no ha escrito).
 */
export type FunnelLeadDetailDto = {
  card: FunnelCardDto;
  history: FunnelStageChangeDto[];
  answers: FunnelProspectAnswersDto | null;
  /** Su solicitud de crédito para confirmar la cita (spec-31); `null` si nunca fue prospecto. */
  application: FunnelApplicationDto | null;
  /** Monto autorizado y frecuencia al colocar el crédito (spec-46); `null` si nunca se colocó o no está en el embudo. */
  placed: FunnelPlacedDto | null;
  conversation: ConversationDto | null;
  /** Sus eventos a Meta (spec-17 C1b); siempre viene, `[]` si no hay. */
  metaEvents: MetaEventDto[];
  /** Sus bloqueos y desbloqueos (spec-35); siempre viene, `[]` si nunca se bloqueó. */
  blockHistory: ContactBlockChangeDto[];
};
