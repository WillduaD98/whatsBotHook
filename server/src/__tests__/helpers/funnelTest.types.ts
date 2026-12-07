// Types de los tests del embudo de crédito (spec-14 A1). Solo types (CLAUDE.md §2).
import type { FunnelLeadLean, FunnelLostReason, FunnelProspectStage, FunnelStage } from '../../types/funnel.types.js';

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

/** Una etapa del aggregate tal como la recibe el fake (solo se mira si es la `$facet` de la columna). */
export type AggregateStageFixture = Record<string, unknown>;
