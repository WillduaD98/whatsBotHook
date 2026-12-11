// Reglas puras del embudo de crédito (spec-14 tarea A, §16 regla 9): qué movimientos de etapa se permiten a mano (y
// la lista que se le ofrece al panel; avanzar a "Cita agendada" solo confirmando, spec-31; los motivos del bloqueo
// nunca, spec-35), quién mueve cada columna, cuáles hace el bot, cómo queda la persona al moverla (con el monto y la
// frecuencia al colocar, spec-46) o al bloquearla, qué
// motivo de perdido sale de cada desenlace del prospecto,
// dónde entra al embudo quien todavía no está (nuevo o prospecto viejo, también en el acomodo inicial), quién es
// cliente y cuándo una tarjeta está atorada. Sin BD.
import {
  FUNNEL_BLOCK_LOST_REASONS,
  FUNNEL_BOT_LOST_REASONS,
  FUNNEL_FIRST_PANEL_ONLY_STAGE,
  FUNNEL_LOST_REASONS,
  FUNNEL_LOST_STAGE,
  FUNNEL_NEW_STAGE,
  FUNNEL_PLACED_STAGE,
  FUNNEL_PROSPECT_STAGES,
  FUNNEL_QUALIFYING_STAGE,
  FUNNEL_STAGES,
  FUNNEL_SUBMITTED_STAGE,
  FUNNEL_VISIT_SCHEDULED_STAGE
} from "../shared/funnel.constants.js";
import { FUNNEL_STALE_AFTER_MS } from "../shared/limits.constants.js";
import type { ProspectOutcome } from "../types/prospect.types.js";
import type {
  FunnelAllowedMovesInput,
  FunnelBackfillSummary,
  FunnelBackfillTallyInput,
  FunnelBlockLossUpdateInput,
  FunnelBotLostReason,
  FunnelBotMoveCheckInput,
  FunnelClienteCheckInput,
  FunnelColumnKeyInput,
  FunnelConfirmationMoveInput,
  FunnelEntry,
  FunnelEntryForInput,
  FunnelLeadStageUpdate,
  FunnelLostReasonInput,
  FunnelManualMoveCheckInput,
  FunnelMover,
  FunnelOutcomeInput,
  FunnelPlacedBodyInput,
  FunnelPlacedData,
  FunnelPlacement,
  FunnelProspectStage,
  FunnelStage,
  FunnelStageInput,
  FunnelStageUpdateInput,
  FunnelStaleInput
} from "../types/funnel.types.js";

/** Motivo de perdido que pone el bot según cómo terminó el prospecto; `null` si no es una salida del flujo. */
const BOT_LOST_REASON_BY_OUTCOME: Readonly<Record<ProspectOutcome, FunnelBotLostReason | null>> = {
  EN_CURSO: null,
  SALIO_VOY_A_EMPEZAR: "SIN_NEGOCIO",
  SIN_COBERTURA_ESTADO: "SIN_COBERTURA",
  SIN_COBERTURA_CIUDAD: "SIN_COBERTURA",
  SIN_COBERTURA_ZONA: "SIN_COBERTURA",
  NO_ACEPTO_AVISO: "NO_ACEPTO_AVISO",
  ABRE_POCOS_DIAS: "ABRE_POCOS_DIAS",
  PASO_A_PERSONA: null,
  POR_CONFIRMAR: null,
  CITA_CONFIRMADA: null,
  BLOQUEADO: null,
  NO_CUMPLE_CONDICIONES: null
};

/**
 * Dónde queda en el acomodo inicial un prospecto que ya existía, según cómo va o cómo terminó. Los perdidos estaban
 * calificando cuando salieron. Con asesor (`PASO_A_PERSONA`) la etapa no cambia: estaba calificando (WD, P2). Una
 * solicitud cerrada por un bloqueo (spec-35) tampoco dice en qué etapa iba: calificando. Casi nunca se usa, porque el
 * bloqueo mueve él mismo a la persona del embudo; el sello rojo sale del bloqueo, no de la etapa. "No cumplió
 * condiciones" (spec-44) lo pone el panel después de la solicitud completa: Perdido, desde "Solicitud completa".
 */
const PLACEMENT_BY_OUTCOME: Readonly<Record<ProspectOutcome, FunnelPlacement>> = {
  EN_CURSO: { stage: FUNNEL_QUALIFYING_STAGE },
  PASO_A_PERSONA: { stage: FUNNEL_QUALIFYING_STAGE },
  POR_CONFIRMAR: { stage: FUNNEL_SUBMITTED_STAGE },
  CITA_CONFIRMADA: { stage: FUNNEL_VISIT_SCHEDULED_STAGE },
  BLOQUEADO: { stage: FUNNEL_QUALIFYING_STAGE },
  SALIO_VOY_A_EMPEZAR: { stage: FUNNEL_LOST_STAGE, lostReason: "SIN_NEGOCIO", stageBeforeLost: FUNNEL_QUALIFYING_STAGE },
  SIN_COBERTURA_ESTADO: { stage: FUNNEL_LOST_STAGE, lostReason: "SIN_COBERTURA", stageBeforeLost: FUNNEL_QUALIFYING_STAGE },
  SIN_COBERTURA_CIUDAD: { stage: FUNNEL_LOST_STAGE, lostReason: "SIN_COBERTURA", stageBeforeLost: FUNNEL_QUALIFYING_STAGE },
  SIN_COBERTURA_ZONA: { stage: FUNNEL_LOST_STAGE, lostReason: "SIN_COBERTURA", stageBeforeLost: FUNNEL_QUALIFYING_STAGE },
  NO_ACEPTO_AVISO: { stage: FUNNEL_LOST_STAGE, lostReason: "NO_ACEPTO_AVISO", stageBeforeLost: FUNNEL_QUALIFYING_STAGE },
  ABRE_POCOS_DIAS: { stage: FUNNEL_LOST_STAGE, lostReason: "ABRE_POCOS_DIAS", stageBeforeLost: FUNNEL_QUALIFYING_STAGE },
  NO_CUMPLE_CONDICIONES: { stage: FUNNEL_LOST_STAGE, lostReason: "NO_CUMPLE_CONDICIONES", stageBeforeLost: FUNNEL_SUBMITTED_STAGE }
};

/** La etapa como etapa del prospecto; `null` si es `PERDIDO`. */
export function toProspectStage(input: FunnelStageInput): FunnelProspectStage | null {
  return FUNNEL_PROSPECT_STAGES.find((stage) => stage === input.stage) ?? null;
}

/** Lugar de la etapa en el orden del prospecto (Nuevo = 0); `-1` si es `PERDIDO`. */
export function prospectStageIndex(input: FunnelStageInput): number {
  return FUNNEL_PROSPECT_STAGES.findIndex((stage) => stage === input.stage);
}

/** El motivo de perdido es de los que pone el bot (sin cobertura, sin negocio, no aceptó el aviso). */
export function isBotLostReason(input: FunnelLostReasonInput): boolean {
  return FUNNEL_BOT_LOST_REASONS.some((reason) => reason === input.lostReason);
}

/** El motivo de perdido es de los que solo pone el bloqueo (cliente moroso o sospecha de fraude, spec-35). */
export function isBlockLostReason(input: FunnelLostReasonInput): boolean {
  return FUNNEL_BLOCK_LOST_REASONS.some((reason) => reason === input.lostReason);
}

/** Hay motivo y se puede poner a mano con "Mover a…": cualquiera menos los del bloqueo (spec-35). */
function isManualLostReason(input: FunnelLostReasonInput): boolean {
  return input.lostReason != null && !isBlockLostReason(input);
}

/**
 * Avanzar a "Cita agendada" desde una etapa anterior (Nuevo, Calificando o Solicitud completa): solo se alcanza
 * confirmando la cita, que elige el día y le avisa al cliente (spec-31, WD alcance A). Regresar ahí desde `PERDIDO`
 * o dar un paso atrás desde `EN_ANALISIS` no cuenta: siguen como antes.
 */
export function isConfirmationOnlyMove(input: FunnelConfirmationMoveInput): boolean {
  if (input.to !== FUNNEL_VISIT_SCHEDULED_STAGE) return false;
  const fromIndex = prospectStageIndex({ stage: input.from });
  return fromIndex !== -1 && fromIndex < prospectStageIndex({ stage: FUNNEL_VISIT_SCHEDULED_STAGE });
}

/**
 * Movimiento a mano desde el panel (WD 2026-12-07): a `PERDIDO` desde cualquier etapa con un motivo del bot o del
 * panel (los del bloqueo solo entran con "Bloquear", spec-35); de `PERDIDO` solo a la etapa en que estaba; entre
 * etapas, adelante a cualquiera y atrás solo una, salvo avanzar a "Cita agendada", que solo se hace confirmando la cita
 * (spec-31). Mover a la misma etapa no es un movimiento. El motivo solo va cuando es a `PERDIDO`.
 */
export function isAllowedManualMove(input: FunnelManualMoveCheckInput): boolean {
  const { lead, to, lostReason } = input;
  if (isConfirmationOnlyMove({ from: lead.stage, to })) return false;
  if (to === FUNNEL_LOST_STAGE) return lead.stage !== FUNNEL_LOST_STAGE && isManualLostReason({ lostReason });
  if (lostReason !== undefined) return false;
  if (lead.stage === FUNNEL_LOST_STAGE) return to === lead.stageBeforeLost;
  const fromIndex = prospectStageIndex({ stage: lead.stage });
  const toIndex = prospectStageIndex({ stage: to });
  return toIndex > fromIndex || toIndex === fromIndex - 1;
}

/**
 * Las etapas a las que el panel puede mover a la persona, con la misma regla de `isAllowedManualMove`: el panel las
 * ofrece sin volver a escribir el mapa (§6). `PERDIDO` entra si se puede perder con alguno de los 6 motivos.
 */
export function allowedManualMoves(input: FunnelAllowedMovesInput): FunnelStage[] {
  const { lead } = input;
  return FUNNEL_STAGES.filter((to) =>
    to === FUNNEL_LOST_STAGE
      ? FUNNEL_LOST_REASONS.some((lostReason) => isAllowedManualMove({ lead, to, lostReason }))
      : isAllowedManualMove({ lead, to, lostReason: undefined })
  );
}

/**
 * Quién mueve normalmente una columna de etapas: el bot antes de `EN_ANALISIS` y el equipo de ahí en adelante (P1).
 * `null` en una columna que no es una etapa del prospecto (motivos de perdido, clientes cargados, asesor).
 */
export function movedByForColumn(input: FunnelColumnKeyInput): FunnelMover | null {
  const index = FUNNEL_PROSPECT_STAGES.findIndex((stage) => stage === input.key);
  if (index === -1) return null;
  return index < prospectStageIndex({ stage: FUNNEL_FIRST_PANEL_ONLY_STAGE }) ? "BOT" : "PANEL";
}

/**
 * Movimiento automático (WD 2026-12-07, P1): el bot solo avanza y nunca regresa una etapa. Antes de `EN_ANALISIS`
 * mueve hacia adelante o a `PERDIDO`; de `EN_ANALISIS` en adelante ya no mueve. De `PERDIDO` solo regresa a
 * `CALIFICANDO` (al volver a entrar al flujo) si el motivo es del bot; un perdido que puso el panel no se toca.
 */
export function isAllowedBotMove(input: FunnelBotMoveCheckInput): boolean {
  const { lead, to } = input;
  if (lead.stage === FUNNEL_LOST_STAGE) return to === FUNNEL_QUALIFYING_STAGE && isBotLostReason({ lostReason: lead.lostReason });
  const fromIndex = prospectStageIndex({ stage: lead.stage });
  if (fromIndex >= prospectStageIndex({ stage: FUNNEL_FIRST_PANEL_ONLY_STAGE })) return false;
  if (to === FUNNEL_LOST_STAGE) return true;
  return prospectStageIndex({ stage: to }) > fromIndex;
}

/**
 * El monto y la frecuencia del body de "Mover a…" (spec-46), solo si vienen los dos (el schema los exige juntos con
 * Crédito colocado y los rechaza con otra etapa); si no, `undefined`.
 */
export function placedDataOf(input: FunnelPlacedBodyInput): FunnelPlacedData | undefined {
  const { placedAmount, placedFrequency } = input;
  return placedAmount !== undefined && placedFrequency !== undefined ? { placedAmount, placedFrequency } : undefined;
}

/**
 * Cómo queda la persona al moverla: la etapa nueva desde `now`. A `PERDIDO` guarda el motivo y la etapa en que estaba;
 * a cualquier otra borra los dos y, si viene (solo "Mover a…" a Crédito colocado, spec-46), escribe el monto y la
 * frecuencia en la misma escritura (sobrescribe los anteriores; sin `placed` no los toca). Solo se llama con un
 * movimiento ya permitido: a `PERDIDO` sin motivo, o a Crédito colocado sin monto y frecuencia, es un error nuestro.
 */
export function toFunnelStageUpdate(input: FunnelStageUpdateInput): FunnelLeadStageUpdate {
  const { lead, to, lostReason, now, placed } = input;
  if (to === FUNNEL_PLACED_STAGE && !placed) throw new Error("Movimiento a CREDITO_COLOCADO sin monto o frecuencia");
  if (to !== FUNNEL_LOST_STAGE) {
    return { $set: { stage: to, stageEnteredAt: now, ...placed }, $unset: { lostReason: 1, stageBeforeLost: 1 } };
  }
  const stageBeforeLost = toProspectStage({ stage: lead.stage });
  if (!stageBeforeLost || !lostReason) throw new Error("Movimiento a PERDIDO sin motivo o desde PERDIDO");
  return { $set: { stage: to, stageEnteredAt: now, lostReason, stageBeforeLost } };
}

/**
 * Cómo queda la persona al bloquearla (spec-35): a `PERDIDO` con el motivo del bloqueo. Si ya estaba en `PERDIDO` con
 * otro motivo, solo cambia el motivo (desde `now`) y conserva la etapa en que estaba.
 */
export function toFunnelBlockLossUpdate(input: FunnelBlockLossUpdateInput): FunnelLeadStageUpdate {
  const { lead, reason, now } = input;
  if (lead.stage !== FUNNEL_LOST_STAGE) return toFunnelStageUpdate({ lead, to: FUNNEL_LOST_STAGE, lostReason: reason, now });
  return { $set: { stage: FUNNEL_LOST_STAGE, stageEnteredAt: now, lostReason: reason } };
}

/** Motivo de perdido según cómo terminó el prospecto; `null` si no es una salida que lo pierde. */
export function botLostReasonForOutcome(input: FunnelOutcomeInput): FunnelBotLostReason | null {
  return BOT_LOST_REASON_BY_OUTCOME[input.outcome];
}

/** Dónde queda en el acomodo inicial un prospecto que ya existía, según su desenlace. */
export function funnelPlacementForOutcome(input: FunnelOutcomeInput): FunnelPlacement {
  return PLACEMENT_BY_OUTCOME[input.outcome];
}

/**
 * Dónde entra al embudo quien todavía no está (spec-14, reglas 2 y 3 de WD): quien nunca fue prospecto, a NUEVO desde
 * ahora; quien ya fue prospecto, nunca a NUEVO, sino a la etapa de su desenlace desde su último cambio, igual que en
 * el acomodo inicial. Así el resultado es el mismo sin importar si primero escribe o primero corre el acomodo.
 */
export function funnelEntryFor(input: FunnelEntryForInput): FunnelEntry {
  const { prospect, now } = input;
  if (!prospect) return { placement: { stage: FUNNEL_NEW_STAGE }, enteredAt: now };
  return {
    placement: funnelPlacementForOutcome({ outcome: prospect.outcome }),
    enteredAt: prospect.updatedAt ?? prospect.startedAt
  };
}

/**
 * Es cliente y no entra al embudo (WD 2026-12-07): está en el reporte del Piloto (`ClienteCredito`, activo o no) o su
 * conversación verificó su crédito (`clienteVerificado`).
 */
export function isFunnelCliente(input: FunnelClienteCheckInput): boolean {
  return input.inClienteCredito || input.clienteVerificado;
}

/**
 * Conteo del acomodo inicial para mostrárselo a WD antes de aplicarlo: cuántos quedan en cada etapa (los perdidos,
 * por motivo), cuántos son clientes y cuántos ya estaban en el embudo.
 */
export function tallyFunnelBackfill(input: FunnelBackfillTallyInput): FunnelBackfillSummary {
  const summary: FunnelBackfillSummary = { placedByColumn: {}, clientes: 0, alreadyInFunnel: 0 };
  for (const outcome of input.outcomes) {
    if (outcome.kind === "CLIENTE") summary.clientes += 1;
    if (outcome.kind === "ALREADY_IN_FUNNEL") summary.alreadyInFunnel += 1;
    if (outcome.kind === "PLACED") {
      const key = outcome.placement.lostReason ?? outcome.placement.stage;
      summary.placedByColumn[key] = (summary.placedByColumn[key] ?? 0) + 1;
    }
  }
  return summary;
}

/** Atorada: lleva más de 24 horas en la misma etapa (`FUNNEL_STALE_AFTER_MS`). */
export function isStaleInStage(input: FunnelStaleInput): boolean {
  return input.now.getTime() - input.stageEnteredAt.getTime() > FUNNEL_STALE_AFTER_MS;
}
