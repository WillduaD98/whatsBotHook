// Destrabar las citas atoradas (spec-45b, aprobado por WD 2026-12-10): antes de spec-45, regresar una tarjeta de "Cita
// agendada" a "Solicitud completa" dejaba la solicitud con su cita. Este script busca las tarjetas en "Solicitud
// completa" cuya solicitud sigue con la cita confirmada y se la quita con la misma escritura de spec-45
// (`undoScheduledVisit`): vuelven a POR_CONFIRMAR, sin aviso al cliente ni evento a Meta. Correrlo dos veces no cambia
// nada. Por defecto corre en seco: solo imprime el conteo (sin teléfonos ni nombres, §18/§22).
// Uso: cd server && npm run migrate:stuck-visits            (en seco)
//      cd server && npm run migrate:stuck-visits -- --apply  (escribe; solo con el visto bueno de WD)
import { FunnelLead } from "../models/FunnelLead.js";
import { Prospect } from "../models/Prospect.js";
import { SCHEDULED_VISIT_FILTER, undoScheduledVisit } from "../services/prospectPanel.service.js";
import { FUNNEL_SUBMITTED_STAGE } from "../shared/funnel.constants.js";
import type { FunnelLeadWaIdLean } from "../types/funnelCount.types.js";
import type { StuckVisitProspectLean, StuckVisitsTally, StuckVisitsUndoInput } from "../types/prospectPanel.types.js";
import type { MongoScriptTaskInput } from "../types/script.types.js";
import type { WaId } from "../types/whatsapp.types.js";
import { createLogger } from "../utils/logger.js";
import { waIdListVariants } from "../utils/normalize.js";
import { runMongoScript } from "./runMongoScript.js";

const log = createLogger("stuck-visits");

/**
 * Los teléfonos (como se guardaron en la solicitud) de las citas atoradas: tarjeta en "Solicitud completa" y su
 * solicitud con la cita confirmada. El cruce busca las dos formas de un número de México (`52…` y `521…`), por si la
 * tarjeta y la solicitud quedaron guardadas distinto.
 */
async function findStuckVisitWaIds(): Promise<WaId[]> {
  const leads = await FunnelLead.find({ stage: FUNNEL_SUBMITTED_STAGE }, { waId: 1, _id: 0 }).lean<FunnelLeadWaIdLean[]>();
  const waIds = waIdListVariants({ waIds: leads.map((lead) => lead.waId) });
  const prospects = await Prospect.find({ waId: { $in: waIds }, ...SCHEDULED_VISIT_FILTER }, { waId: 1, _id: 0 }).lean<
    StuckVisitProspectLean[]
  >();
  return prospects.map((prospect) => prospect.waId);
}

/** Les quita la cita una por una; las que ya no la tenían al escribir cuentan como "ya destrabadas". */
async function undoStuckVisits(input: StuckVisitsUndoInput): Promise<StuckVisitsTally> {
  const { waIds } = input;
  let undone = 0;
  for (const waId of waIds) {
    if (await undoScheduledVisit({ waId })) undone += 1;
  }
  return { found: waIds.length, undone, alreadyUndone: waIds.length - undone };
}

/** En seco solo cuenta (nunca llega a la escritura); con `--apply`, las destraba y loguea el conteo. */
async function run(input: MongoScriptTaskInput): Promise<void> {
  const waIds = await findStuckVisitWaIds();
  if (!input.apply) {
    log.info("Citas atoradas en seco: no se escribió nada", { found: waIds.length });
    return;
  }
  log.info("Citas atoradas destrabadas", await undoStuckVisits({ waIds }));
}

void runMongoScript({ log, failMessage: "Destrabar las citas atoradas falló", task: run });
