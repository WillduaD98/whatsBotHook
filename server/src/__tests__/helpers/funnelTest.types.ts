// Types de los tests del embudo de crédito (spec-14 A1). Solo types (CLAUDE.md §2).
import type { AttentionPendingRow } from '../../types/attention.types.js';
import type { CreditContactRow } from '../../types/credit.types.js';
import type { JsonBody } from './broadcastTest.types.js';
import type { PanelJsonBody, PanelRequestInput } from './panelRoutes.types.js';
import type { FunnelLeadLean, FunnelLostReason, FunnelProspectStage, FunnelStage } from '../../types/funnel.types.js';
import type { UpdateWithAggregationPipeline } from 'mongoose';
import type { ConversationLean } from '../../types/conversation.types.js';
import type {
  AsesorConversationLean, FunnelCoverageZone, FunnelLastMessageDto, FunnelProspectDetailDto, FunnelProspectSummaryLean
} from '../../types/funnelBoard.types.js';

/** Entrada de `leadAt`: la etapa de la persona y, si está en PERDIDO, su motivo y la etapa en que estaba. */
export type LeadAtInput = {
  stage: FunnelStage;
  lostReason?: FunnelLostReason;
  stageBeforeLost?: FunnelProspectStage;
  stageEnteredAt?: Date;
};

/** Persona del embudo de prueba (lo que devuelve `FunnelLead.findOne().lean()`). */
export type FunnelLeadFixture = FunnelLeadLean;

/** Caso de una tabla de movimientos: desde dónde, a dónde, con qué motivo y si se permite. */
export type FunnelMoveCase = {
  from: LeadAtInput;
  to: FunnelStage;
  lostReason?: FunnelLostReason;
  allowed: boolean;
};

/** Entrada de `givenLead`: la persona que encuentra el bot en el embudo (o nadie). */
export type GivenLeadInput = {
  lead: FunnelLeadFixture | null;
};

/** Entrada de `expectBotMoved`: el teléfono, desde qué etapa, cómo quedó y, si es a PERDIDO, el motivo. */
export type ExpectBotMovedInput = {
  waId: string;
  from: FunnelStage;
  to: FunnelStage;
  lostReason?: FunnelLostReason;
  stageBeforeLost?: FunnelProspectStage;
  actor: FunnelActorFixture;
};

/** Quién movió en un caso de prueba (el bot o un usuario del panel). */
export type FunnelActorFixture = { kind: 'BOT' } | { kind: 'PANEL'; username: string };

/** Entrada de `columnsOf`: el cuerpo de la respuesta del tablero, como texto. */
export type ColumnsOfInput = {
  text: string;
};

/** Una columna del tablero resumida: [clave, conteo total, cuántas tarjetas trae]. */
export type BoardColumnSummary = [string, number, number];

/** Tarjeta del tablero tal como la lee el test de la respuesta JSON (solo lo que revisa). */
export type BoardItemFixture = {
  waId: string;
  stage: string | null;
  /** spec-30: quién mandó el último mensaje (solo "Solicitud completa" y "Cita agendada" del tablero de prospectos). */
  lastMessage: FunnelLastMessageDto | null;
  /** spec-32: el detalle de la tarjeta, con su ciudad, zona y punto de cobertura. */
  prospect: BoardCoverageFixture;
};

/** Una tarjeta del tablero como [teléfono, lastMessage] (spec-30). */
export type BoardLastMessageSummary = [string, FunnelLastMessageDto | null];

/** Entrada de `leadOf` (spec-30): una persona del embudo con su propio teléfono, en esa etapa. */
export type LeadOfInput = {
  waId: string;
  stage: FunnelStage;
};

/** Columna del tablero tal como la lee el test de la respuesta JSON. */
export type BoardColumnFixture = {
  key: string;
  count: number;
  movedBy: 'BOT' | 'PANEL' | null;
  items: BoardItemFixture[];
};

/** Respuesta del tablero tal como la lee el test (solo lo que revisa). */
export type BoardResponseFixture = {
  columns: BoardColumnFixture[];
};

/**
 * Entrada de `givenLoadedClientsNotPlaced`: lo que la BD responde de los clientes cargados que NO están ya en Crédito
 * colocado (el `$lookup` lo resuelve Mongo): sus teléfonos y cuántos son en total.
 */
export type GivenLoadedClientsInput = {
  waIds: readonly string[];
  total: number;
};

/** Una etapa del aggregate tal como la recibe el fake (solo se mira su forma: `$facet`, `$count` o a qué colección cruza). */
export type AggregateStageFixture = Record<string, unknown>;

/** Entrada de `isCountPipeline` y `readsProspects`: el pipeline que recibió el fake. */
export type PipelineShapeInput = {
  pipeline: readonly AggregateStageFixture[];
};

/** Fila de un conteo (`$count: 'count'`), como la devuelve Mongo. */
export type FunnelCountRowFixture = { count: number };

/** Lo que el fake de `FunnelLead.find` lee del filtro: la etapa, si la trae (spec-36: los de Perdido de la pestaña de atención). */
export type FunnelLeadFindFilterFixture = { stage?: string };

/** Entrada de `leadsAtStage`: el filtro del `find`. */
export type LeadsAtStageInput = {
  filter: FunnelLeadFindFilterFixture;
};

/** Lo que el test mira de una query de Mongoose sin BD: correrla (corre sus hooks) y el update que quedó. */
export type StampedQueryFixture = {
  exec(): Promise<unknown>;
  getUpdate(): unknown;
};

/** Entrada de cada escritura de la cola en el test de `updatedAt`: las opciones que se le pasan a Mongoose. */
export type QueueWriteSendInput = {
  options: QueueWriteOptionsFixture;
};

/** Las opciones de timestamps que prueba el caso (ninguna, `timestamps: false` o `timestamps: { updatedAt: false }`). */
export type QueueWriteOptionsFixture = {
  timestamps?: boolean | { updatedAt: boolean };
};

/** Una escritura de la cola de atención (spec-14 A5a punto 1), armada con las opciones del caso. */
export type QueueWriteCase = {
  write: string;
  update: UpdateWithAggregationPipeline;
  send: (input: QueueWriteSendInput) => StampedQueryFixture;
};

/**
 * Entrada de `givenContactConversation`: la conversación de la persona tal como la devuelve `.lean()` y, si está en
 * "Atención personalizada", lo que devuelve la lectura de la pestaña (si no, `null`).
 */
export type GivenContactConversationInput = {
  conversation: ContactConversationFixture;
  inAttention: AsesorConversationLean | null;
};

/** Conversación guardada de prueba (lo que devuelve `.lean()` sin proyección): el documento completo. */
export type ContactConversationFixture = ConversationLean;

/**
 * Entrada de `givenAttentionTab` (spec-14 A6b): los teléfonos de la pestaña "Atención personalizada" (en el orden en que
 * los devuelve la BD) y cuáles tienen mensajes sin responder (uno cada uno).
 */
export type GivenAttentionTabInput = {
  waIds: readonly string[];
  withPending: readonly string[];
};

/** Entrada de `pendingRow` (funnelAttentionTab.routes.test.ts): de quién, el más viejo (ISO) y cuántos pendientes. */
export type PendingRowFixtureInput = {
  waId: string;
  oldestAt: string;
  count: number;
};

/** Fila del aggregate de mensajes sin responder (spec-14 A6b) tal como la devuelve `Message.aggregate`. */
export type AttentionPendingRowFixture = AttentionPendingRow;

/** Fila de la lectura del crédito de cada teléfono (spec-16) tal como la devuelve `Credit.aggregate`. */
export type CreditContactRowFixture = CreditContactRow;

/** Un caso de `toCoverageZonesByWaId` (spec-32): el prospecto de la tarjeta y la ciudad y zona que le tocan. */
export type CoverageZoneCase = {
  label: string;
  prospect: FunnelProspectSummaryLean;
  zone: FunnelCoverageZone;
};

/** Entrada de `prospectInZone` (spec-32): el teléfono del prospecto y la zona donde cayó su ubicación. */
export type ProspectInZoneInput = {
  waId: string;
  matchedCircleId: string;
};

/** Una tarjeta del tablero como [teléfono, su detalle de cobertura] (spec-32). */
export type BoardCoverageSummary = [string, BoardCoverageFixture];

/** La línea de cobertura de una tarjeta tal como la lee el test de la respuesta JSON (spec-32). */
export type BoardCoverageFixture = Pick<FunnelProspectDetailDto, 'coverageCityName' | 'coverageZoneName' | 'businessLocation'>;

/** Entrada de `prospectOf` (funnelPendingConfirmation.routes.test.ts): el teléfono y el estado de su solicitud. */
export type ProspectOfInput = {
  waId: string;
  outcome: string;
};

/** Entrada de `marksOf` (funnelPendingConfirmation.routes.test.ts): la respuesta del tablero y la columna a leer. */
export type MarksOfInput = {
  text: string;
  key: string;
};

/** spec-44: el último mensaje del cliente (abre su ventana de 24 h), o `null` si nunca escribió. */
export type LastMessageAtInput = {
  at: Date | null;
};

/** spec-44: el body de un "Mover a…". */
export type LostMoveInput = {
  json: PanelJsonBody;
};

/** spec-44: lo que respondió "Mover a…": su status y el aviso tal como salió en el JSON. */
export type LostMoveResult = {
  status: number;
  notice: JsonBody[string];
};

/** spec-45: la etapa a la que queda la tarjeta después de moverla desde "Cita agendada". */
export type ScheduledLeadMoveInput = {
  stage: FunnelStage;
};

/** Entrada de `rejectedFlags` (panelRateLimit.routes.test.ts, spec-48): las peticiones al panel, en orden. */
export type PanelCallsInput = {
  calls: PanelRequestInput[];
};

/** Entrada de `leadIdOf`/`moveCall`/`unblockCall`: el número de tarjeta (un id distinto por número). */
export type LeadIndexInput = {
  index: number;
};

/** Entrada de `tooFast`/`tooManyTemplates`: los segundos que faltan en el 429. */
export type WaitSecondsInput = {
  seconds: number;
};

/** Entrada de `reminderCall`: a qué WhatsApp y qué usuario del panel lo manda. */
export type ReminderCallInput = {
  waId: string;
  username: string;
};
