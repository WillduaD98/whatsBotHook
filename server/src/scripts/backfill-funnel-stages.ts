// Acomodo inicial del embudo de crédito (spec-14 tarea A, aprobado por WD 2026-12-07): pone en su etapa a los
// prospectos que ya existían, según cómo van o cómo terminaron. Los clientes no entran y a quien ya está en el embudo
// no se le toca: correrlo dos veces no cambia nada. No borra nada.
// Por defecto corre en seco: solo imprime el conteo por etapa (sin teléfonos), para mostrárselo a WD antes de
// aplicarlo. Uso: cd server && npm run migrate:funnel            (en seco)
//                 cd server && npm run migrate:funnel -- --apply  (escribe; solo con el visto bueno de WD)
import { funnelEntryFor, tallyFunnelBackfill } from "../mappers/funnel.mapper.js";
import { Prospect } from "../models/Prospect.js";
import { isFunnelClienteWaId, isInFunnel, placeInFunnel } from "../services/funnel.service.js";
import { FUNNEL_MIGRATION_ACTOR } from "../shared/funnel.constants.js";
import type { FunnelBackfillOutcome, FunnelBackfillProspectInput, FunnelProspectSourceLean } from "../types/funnel.types.js";
import type { MongoScriptTaskInput } from "../types/script.types.js";
import { createLogger } from "../utils/logger.js";
import { runMongoScript } from "./runMongoScript.js";

const log = createLogger("funnel-backfill");

/**
 * Qué pasa con un prospecto: si es cliente o ya está en el embudo, nada; si no, queda en su etapa (en seco solo se
 * cuenta), con la misma regla que la entrada del bot (`funnelEntryFor`): desde su último cambio, para que "atorada"
 * tenga sentido.
 */
async function backfillProspect(input: FunnelBackfillProspectInput): Promise<FunnelBackfillOutcome> {
  const { prospect, apply } = input;
  const { waId } = prospect;
  if (await isFunnelClienteWaId({ waId })) return { kind: "CLIENTE" };
  if (await isInFunnel({ waId })) return { kind: "ALREADY_IN_FUNNEL" };
  const entry = funnelEntryFor({ prospect, now: new Date() });
  if (!apply) return { kind: "PLACED", placement: entry.placement };
  const placed = await placeInFunnel({ waId, ...entry, actor: FUNNEL_MIGRATION_ACTOR });
  return placed ? { kind: "PLACED", placement: entry.placement } : { kind: "ALREADY_IN_FUNNEL" };
}

/** Recorre los prospectos uno por uno y loguea el conteo (solo números). */
async function backfillAll(input: MongoScriptTaskInput): Promise<void> {
  const { apply } = input;
  const prospects = await Prospect.find({}, { waId: 1, outcome: 1, startedAt: 1, updatedAt: 1, _id: 0 }).lean<
    FunnelProspectSourceLean[]
  >();
  const outcomes: FunnelBackfillOutcome[] = [];
  for (const prospect of prospects) {
    outcomes.push(await backfillProspect({ prospect, apply }));
  }
  const message = apply ? "Acomodo aplicado" : "Acomodo en seco: no se escribió nada";
  log.info(message, { total: prospects.length, ...tallyFunnelBackfill({ outcomes }) });
}

void runMongoScript({ log, failMessage: "El acomodo del embudo falló", task: backfillAll });
