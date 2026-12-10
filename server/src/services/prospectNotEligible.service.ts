// Cierre y reapertura de la solicitud por "No cumplió condiciones" (spec-44), cuando el panel mueve a la persona del
// embudo a Perdido con ese motivo o la saca de ahí. Cada una es una sola escritura condicional (§12) que guarda o
// regresa cómo iba (`outcomeBeforeLost`, como `stageBeforeLost` del embudo). El paso del flujo no cambia, para que al
// regresar quede exactamente como estaba.
import { Prospect } from "../models/Prospect.js";
import { PROSPECT_NOT_ELIGIBLE } from "../shared/prospect.constants.js";
import type { ProspectLookupInput } from "../types/prospect.types.js";
import { closableProspectFilter } from "./prospect.service.js";

/**
 * Cierra la solicitud por "No cumplió condiciones" si todavía se puede cerrar (`closableProspectFilter`, las mismas
 * que cierra un bloqueo, spec-35). Guarda cómo iba y reinicia el tope de 24 h de su respuesta (un cierre nuevo arranca
 * de cero). Sale de "Por confirmar" y de los barridos. Sin solicitud (o ya cerrada) no hace nada.
 */
export async function closeProspectAsNotEligible(input: ProspectLookupInput): Promise<void> {
  await Prospect.updateOne(
    closableProspectFilter({ waId: input.waId, at: new Date() }),
    [{ $set: { outcomeBeforeLost: "$outcome", outcome: PROSPECT_NOT_ELIGIBLE, closedReplyAt: null } }],
    { updatePipeline: true }
  );
}

/**
 * El panel sacó de Perdido a quien estaba ahí por "No cumplió condiciones" (spec-44, R1): su solicitud vuelve a como
 * iba (por ejemplo, POR_CONFIRMAR vuelve a "Por confirmar") y el tope de 24 h se borra. Solo si sigue cerrada así y
 * sabe cómo iba; si no, no hace nada.
 */
export async function reopenProspectFromNotEligible(input: ProspectLookupInput): Promise<void> {
  await Prospect.updateOne(
    { waId: input.waId, outcome: PROSPECT_NOT_ELIGIBLE, outcomeBeforeLost: { $ne: null } },
    [{ $set: { outcome: "$outcomeBeforeLost", outcomeBeforeLost: null, closedReplyAt: null } }],
    { updatePipeline: true }
  );
}
