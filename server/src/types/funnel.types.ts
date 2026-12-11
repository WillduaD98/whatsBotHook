// Types del embudo de crédito (spec-14 tarea A): etapas, motivos y quién mueve; lo guardado (lean) de la persona, su
// historial y el clic del anuncio; las entradas de las funciones del bot, del panel y del acomodo inicial, y las de
// las reglas de movimiento. Lo que arma y responde el tablero vive en funnelBoard.types. Solo types (§2); los valores
// viven en shared/funnel.constants.ts.
import type { InferSchemaType, Types } from "mongoose";
import type { z } from "zod";
import type { AdReferralSchema } from "../models/AdReferral.js";
import type { FunnelLeadSchema } from "../models/FunnelLead.js";
import type { FunnelStageChangeSchema } from "../models/FunnelStageChange.js";
import type { funnelBoardQuerySchema, funnelMoveBodySchema } from "../schemas/funnel.schema.js";
import type {
  FUNNEL_ASESOR_COLUMN,
  FUNNEL_BLOCK_LOST_REASONS,
  FUNNEL_BOT_LOST_REASONS,
  FUNNEL_LOADED_CLIENTS_COLUMN,
  FUNNEL_LOST_REASONS,
  FUNNEL_NOT_ELIGIBLE_REASON,
  FUNNEL_PROSPECT_STAGES,
  FUNNEL_STAGES,
  FUNNEL_TABS,
  PLACED_FREQUENCIES
} from "../shared/funnel.constants.js";
import type { LiveActor } from "./changeActor.types.js";
import type { InvalidDataCode } from "./domainError.types.js";
import type { ProspectLean, ProspectOutcome } from "./prospect.types.js";
import type { WaId, WhatsAppMessageId } from "./whatsapp.types.js";

/** Etapa del prospecto (Nuevo → … → Crédito colocado), en orden. */
export type FunnelProspectStage = (typeof FUNNEL_PROSPECT_STAGES)[number];

/** Cualquier etapa del embudo: las del prospecto o `PERDIDO`. */
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

/** Motivo de perdido que pone el bot al salir del flujo. */
export type FunnelBotLostReason = (typeof FUNNEL_BOT_LOST_REASONS)[number];

/** Motivo de perdido que solo pone el bloqueo (spec-35). */
export type FunnelBlockLostReason = (typeof FUNNEL_BLOCK_LOST_REASONS)[number];

/** Cualquier motivo de perdido (los del bot, los del panel y los del bloqueo). */
export type FunnelLostReason = (typeof FUNNEL_LOST_REASONS)[number];

/** Frecuencia de pago capturada al pasar a Crédito colocado (spec-46). */
export type PlacedFrequency = (typeof PLACED_FREQUENCIES)[number];

/** Lo capturado al pasar a Crédito colocado (spec-46): monto autorizado en pesos enteros y frecuencia de pago. */
export type FunnelPlacedData = {
  placedAmount: number;
  placedFrequency: PlacedFrequency;
};

/**
 * Quién hizo un cambio de etapa: el de hoy (el bot o un usuario del panel con su nombre del token verificado, §14) o
 * el acomodo inicial.
 */
export type FunnelActor = LiveActor | { kind: "MIGRACION" };

/** Pestaña del tablero. */
export type FunnelTab = (typeof FUNNEL_TABS)[number];

/** Columna del tablero: una etapa, un motivo de perdido, los clientes cargados o la de asesor. */
export type FunnelColumnKey =
  | FunnelStage
  | FunnelLostReason
  | typeof FUNNEL_LOADED_CLIENTS_COLUMN
  | typeof FUNNEL_ASESOR_COLUMN;

/** Persona del embudo tal como la devuelve `.lean()`. */
export type FunnelLeadLean = InferSchemaType<typeof FunnelLeadSchema> & { _id: Types.ObjectId };

/** Un cambio de etapa del historial tal como lo devuelve `.lean()`. */
export type FunnelStageChangeLean = InferSchemaType<typeof FunnelStageChangeSchema> & { _id: Types.ObjectId };

/** El clic del anuncio guardado (primer y último `ctwa_clid`). */
export type AdReferralLean = InferSchemaType<typeof AdReferralSchema>;

/** `ctwa_clid` del `referral` de Meta: el id del clic en el anuncio. Nunca va a los logs. */
export type CtwaClid = string;

/** Lo que se lee de la persona para decidir un movimiento: su etapa y, si está perdida, el motivo y la etapa previa. */
export type FunnelLeadPosition = Pick<FunnelLeadLean, "stage" | "lostReason" | "stageBeforeLost">;

/** Entrada de las funciones que reciben una sola etapa (`toProspectStage`, `prospectStageIndex`). */
export type FunnelStageInput = {
  stage: FunnelStage;
};

/** Entrada de `isBotLostReason`: el motivo guardado, si hay. */
export type FunnelLostReasonInput = {
  lostReason: FunnelLostReason | null | undefined;
};

/** Entrada de `isAllowedManualMove`: dónde está la persona, a qué etapa la quiere mover el panel y el motivo. */
export type FunnelManualMoveCheckInput = {
  lead: FunnelLeadPosition;
  to: FunnelStage;
  lostReason: FunnelLostReason | undefined;
};

/** Entrada de `isConfirmationOnlyMove` (spec-31): de qué etapa sale la persona y a cuál la quiere mover el panel. */
export type FunnelConfirmationMoveInput = {
  from: FunnelStage;
  to: FunnelStage;
};

/** Entrada de `isAllowedBotMove`: dónde está la persona y a qué etapa la movería el bot. */
export type FunnelBotMoveCheckInput = {
  lead: FunnelLeadPosition;
  to: FunnelStage;
};

/**
 * Entrada de `toFunnelStageUpdate`: dónde está, a qué etapa va, el motivo si es a `PERDIDO`, el momento y, solo en
 * "Mover a…" a Crédito colocado, el monto y la frecuencia (spec-46; el schema del body ya exigió los dos).
 */
export type FunnelStageUpdateInput = {
  lead: FunnelLeadPosition;
  to: FunnelStage;
  lostReason: FunnelLostReason | undefined;
  now: Date;
  placed?: FunnelPlacedData | undefined;
};

/** Entrada de `loseFunnelLeadForBlock` (spec-35): a quién, el motivo del bloqueo, quién bloquea y cuándo. */
export type FunnelBlockLossInput = {
  waId: WaId;
  reason: FunnelBlockLostReason;
  actor: FunnelActor;
  at: Date;
};

/** Entrada de `toFunnelBlockLossUpdate` (spec-35): dónde está, el motivo del bloqueo y el momento. */
export type FunnelBlockLossUpdateInput = {
  lead: FunnelLeadPosition;
  reason: FunnelBlockLostReason;
  now: Date;
};

/** Campos de la persona que cambian al moverla de etapa (con el monto y la frecuencia al colocar, spec-46). */
export type FunnelLeadStageFields = Partial<FunnelPlacedData> & {
  stage: FunnelStage;
  stageEnteredAt: Date;
  lostReason?: FunnelLostReason;
  stageBeforeLost?: FunnelProspectStage;
};

/** Escritura de un cambio de etapa: los campos nuevos y, al salir de `PERDIDO`, el motivo y la etapa previa que se borran. */
export type FunnelLeadStageUpdate = {
  $set: FunnelLeadStageFields;
  $unset?: { lostReason: 1; stageBeforeLost: 1 };
};

/** Entrada de `botLostReasonForOutcome`: cómo terminó el prospecto. */
export type FunnelOutcomeInput = {
  outcome: ProspectOutcome;
};

/**
 * Dónde queda un prospecto que ya existía en el acomodo inicial: la etapa y, si se perdió, el motivo (uno del bot, o
 * "No cumplió condiciones" si el panel cerró su solicitud, spec-44) y la etapa previa.
 */
export type FunnelPlacement = {
  stage: FunnelStage;
  lostReason?: FunnelBotLostReason | typeof FUNNEL_NOT_ELIGIBLE_REASON;
  stageBeforeLost?: FunnelProspectStage;
};

/** Entrada de `isFunnelCliente`: si está en el reporte del Piloto (`ClienteCredito`) y si verificó su crédito en el chat. */
export type FunnelClienteCheckInput = {
  inClienteCredito: boolean;
  clienteVerificado: boolean;
};

/** Entrada de `isStaleInStage`: desde cuándo está en su etapa y el momento de la consulta. */
export type FunnelStaleInput = {
  stageEnteredAt: Date;
  now: Date;
};

/** Entrada de las búsquedas por teléfono del embudo (`isFunnelClienteWaId`). */
export type FunnelWaIdInput = {
  waId: WaId;
};

/**
 * Entrada de `registerFunnelEntrySafely`: de quién es el mensaje, si su conversación ya verificó su crédito y el
 * `messageId` (lo único que va al log).
 */
export type FunnelEntryInput = {
  waId: WaId;
  clienteVerificado: boolean;
  messageId: WhatsAppMessageId | undefined;
};

/** Entrada de `moveFunnelStageByBotSafely`: a quién, a qué etapa, el motivo si se pierde y quién lo mueve. */
export type FunnelBotMoveInput = {
  waId: WaId;
  to: FunnelStage;
  lostReason?: FunnelBotLostReason;
  actor: FunnelActor;
};

/**
 * Entrada de `recordFunnelStageChange`: el cambio que se agrega al historial y la persona del embudo (`leadId`, solo
 * para la llave del evento a Meta, spec-17; no se guarda en el historial).
 */
export type FunnelStageChangeInput = {
  leadId: Types.ObjectId;
  waId: WaId;
  from: FunnelStage | undefined;
  to: FunnelStage;
  lostReason: FunnelLostReason | undefined;
  actor: FunnelActor;
  at: Date;
};

/**
 * Lo que se lee de un prospecto para ponerlo en el embudo (entrada del bot y acomodo inicial): su teléfono, cómo va o
 * terminó y desde cuándo.
 */
export type FunnelProspectSourceLean = Pick<ProspectLean, "waId" | "outcome" | "startedAt" | "updatedAt">;

/** Entrada de `funnelEntryFor`: el prospecto de ese teléfono (`null` si nunca lo fue) y el momento. */
export type FunnelEntryForInput = {
  prospect: FunnelProspectSourceLean | null;
  now: Date;
};

/** Dónde entra una persona al embudo y desde cuándo. */
export type FunnelEntry = {
  placement: FunnelPlacement;
  enteredAt: Date;
};

/** Entrada de `placeInFunnel`: a quién, dónde entra, desde cuándo y quién lo pone (el bot o el acomodo). */
export type FunnelPlaceInput = FunnelEntry & {
  waId: WaId;
  actor: FunnelActor;
};

/** Entrada de `backfillProspect`: el prospecto y si se escribe (`--apply`) o solo se cuenta. */
export type FunnelBackfillProspectInput = {
  prospect: FunnelProspectSourceLean;
  apply: boolean;
};

/**
 * Qué pasó con un prospecto en el acomodo: es cliente (no entra), ya estaba en el embudo (no se toca) o queda (o
 * quedaría, en seco) en su etapa.
 */
export type FunnelBackfillOutcome =
  | { kind: "CLIENTE" }
  | { kind: "ALREADY_IN_FUNNEL" }
  | { kind: "PLACED"; placement: FunnelPlacement };

/** Entrada de `tallyFunnelBackfill`: lo que pasó con cada prospecto. */
export type FunnelBackfillTallyInput = {
  outcomes: readonly FunnelBackfillOutcome[];
};

/** Conteo del acomodo (solo números, sin PII): por etapa o motivo de perdido, clientes y los que ya estaban. */
export type FunnelBackfillSummary = {
  placedByColumn: Partial<Record<FunnelColumnKey, number>>;
  clientes: number;
  alreadyInFunnel: number;
};

/** Entrada de `findFunnelLeadOrThrow`: el id de la persona en el embudo tal como llegó en la URL. */
export type FunnelLeadIdInput = {
  id: string;
};

/** Body de "Mover a…", ya validado. */
export type FunnelMoveBody = z.output<typeof funnelMoveBodySchema>;

/** Query de la lista del tablero, ya validada. */
export type FunnelBoardQuery = z.output<typeof funnelBoardQuerySchema>;

/** Entrada de `moveFunnelStageByPanel`: la persona, el body ya validado y quién lo mueve (del token). */
export type FunnelPanelMoveInput = FunnelLeadIdInput &
  FunnelMoveBody & {
    username: string;
  };

/**
 * Entrada de `syncProspectWithPanelMove`: la persona como estaba antes del movimiento (teléfono, etapa y motivo), a
 * qué etapa se movió y con qué motivo.
 */
export type FunnelProspectSyncInput = {
  lead: Pick<FunnelLeadLean, "waId" | "stage" | "lostReason">;
  to: FunnelStage;
  lostReason: FunnelLostReason | undefined;
};

/** Entrada de `placedDataOf` (spec-46): el monto y la frecuencia del body de "Mover a…", si vinieron. */
export type FunnelPlacedBodyInput = Pick<FunnelMoveBody, "placedAmount" | "placedFrequency">;

/** Entrada de `toFunnelMoveBody`: el body crudo. */
export type FunnelMoveBodyInput = {
  body: unknown;
};

/** Entrada de `toFunnelBoardQuery`: el query crudo. */
export type FunnelBoardQueryInput = {
  query: unknown;
};

/** Entrada de `buildFunnelColumnsPipeline`: qué personas entran y por qué campo se agrupan en columnas. */
export type FunnelColumnsPipelineInput = {
  stages: readonly FunnelStage[];
  groupBy: "stage" | "lostReason";
};

/** Entrada de `readLeadColumns`: qué personas entran, por qué campo se agrupan y el orden de las columnas. */
export type FunnelColumnsQueryInput = FunnelColumnsPipelineInput & {
  keys: readonly FunnelColumnKey[];
};

/** Fila del aggregate del tablero: una columna con su conteo total y sus primeras personas. */
export type FunnelColumnRow = {
  _id: FunnelColumnKey;
  count: number;
  leads: FunnelLeadLean[];
};

/** Quién mueve normalmente una columna de etapas: el bot (antes de EN_ANALISIS) o el equipo desde el panel. */
export type FunnelMover = "BOT" | "PANEL";

/** Entrada de `movedByForColumn`: la clave de la columna. */
export type FunnelColumnKeyInput = {
  key: FunnelColumnKey;
};

/** Entrada de `allowedManualMoves`: dónde está la persona. */
export type FunnelAllowedMovesInput = {
  lead: FunnelLeadPosition;
};

/** Entrada de `recordAdReferral`: de quién es y el `ctwa_clid` del clic. */
export type AdReferralInput = {
  waId: WaId;
  ctwaClid: CtwaClid;
};

/** Entrada de `recordAdReferralSafely`: de quién es, el clid (si vino) y el `messageId` (lo único que va al log). */
export type AdReferralAttemptInput = {
  waId: WaId;
  ctwaClid: CtwaClid | null;
  messageId: WhatsAppMessageId | undefined;
};

/**
 * Códigos de error del tablero del embudo (`ATENCION_YA_CERRADA`: "Atendido" sobre una conversación que ya salió;
 * `CONVERSACION_NO_ENCONTRADA`: el detalle por conversación de una que no existe; `CITA_SOLO_CONFIRMANDO`: avanzar a
 * mano a "Cita agendada", que solo se alcanza confirmando la cita, spec-31; `CONTACTO_BLOQUEADO`: mover a un
 * bloqueado; `CONTACTO_YA_BLOQUEADO` / `CONTACTO_NO_BLOQUEADO`: bloquear o desbloquear dos veces, spec-35).
 */
export type FunnelErrorCode =
  | InvalidDataCode
  | "PERSONA_NO_ENCONTRADA"
  | "CONVERSACION_NO_ENCONTRADA"
  | "MOVIMIENTO_NO_PERMITIDO"
  | "ETAPA_YA_CAMBIO"
  | "ATENCION_YA_CERRADA"
  | "CITA_SOLO_CONFIRMANDO"
  | "CONTACTO_BLOQUEADO"
  | "CONTACTO_YA_BLOQUEADO"
  | "CONTACTO_NO_BLOQUEADO";

/** Entrada de `FunnelError`: qué desenlace de error fue. */
export type FunnelErrorInput = {
  funnelCode: FunnelErrorCode;
};
