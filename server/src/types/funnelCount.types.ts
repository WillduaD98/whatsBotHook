// Types de los conteos del tablero del embudo: las filas de `$count`, la columna de clientes cargados (su total y los
// primeros) y las entradas de los pipelines que cuentan sin el tope por columna, incluido "N por confirmar"
// (spec-36). Solo types (§2).
import type { FunnelLeadLean, FunnelStage } from "./funnel.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Teléfono de un cliente ya cargado del reporte del Piloto. */
export type LoadedClienteLean = { waId: WaId };

/**
 * Entrada de los pipelines de clientes cargados: el nombre de la colección de `FunnelLead`, para quitar a los que ya
 * están en Crédito colocado.
 */
export type FunnelLoadedClientsPipelineInput = {
  funnelLeadsCollection: string;
};

/** Fila de `$count`: cuántos documentos quedaron. */
export type FunnelCountRow = {
  count: number;
};

/** Fila única del aggregate de la columna de clientes cargados: su total y los primeros. */
export type LoadedClientsColumnRow = {
  total: FunnelCountRow[];
  clientes: LoadedClienteLean[];
};

/** Entrada de los pipelines que cuentan las tarjetas "Por confirmar": la colección de `Prospect` (spec-36). */
export type FunnelAwaitingCountPipelineInput = {
  prospectsCollection: string;
};

/** Entrada del conteo "Por confirmar" de personas del embudo: sus etapas y la colección de `Prospect`. */
export type FunnelLeadsAwaitingCountPipelineInput = FunnelAwaitingCountPipelineInput & {
  stages: readonly FunnelStage[];
};

/** Entrada de `countLeadsAwaitingConfirmation`: las etapas cuyas personas se cuentan. */
export type FunnelLeadsAwaitingCountInput = Pick<FunnelLeadsAwaitingCountPipelineInput, "stages">;

/** Teléfono de una persona del embudo (para quitar del conteo "Por confirmar" a las que están en Perdido). */
export type FunnelLeadWaIdLean = Pick<FunnelLeadLean, "waId">;

/** Entrada del conteo "Por confirmar" de clientes cargados: las colecciones de `FunnelLead` y de `Prospect`. */
export type FunnelLoadedAwaitingCountPipelineInput = FunnelLoadedClientsPipelineInput & FunnelAwaitingCountPipelineInput;
