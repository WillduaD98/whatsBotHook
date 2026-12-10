// Lo que pasa al bloquear un contacto (spec-35), lo bloquee el panel o la detección de morosos: en el embudo pasa a
// Perdido con el motivo del bloqueo, su solicitud en curso, por confirmar o con visita por venir se cierra (sale de
// "Por confirmar"), sus eventos pendientes a Meta se cancelan y su conversación sale del flujo de solicitud. Cada paso
// es una escritura condicional que no depende de los otros: van en paralelo. El bloqueo mismo vive en
// contactBlock.service; el mensaje al cliente, en flows/contactBlock.flow.
import { PROSPECT_VISIT_CONFIRMED } from "../shared/prospect.constants.js";
import type { ContactBlockCascadeInput } from "../types/contactBlock.types.js";
import { loseFunnelLeadForBlock } from "./funnel.service.js";
import { cancelPendingMetaEvents } from "./metaEventsOutbox.service.js";
import { closeProspectForBlock } from "./prospect.service.js";
import { releaseProspectConversation } from "./prospectPanel.service.js";

/**
 * Aplica el bloqueo a todo lo demás del contacto. Devuelve `true` si canceló una visita ya confirmada que no había
 * pasado: entonces el cliente recibe el mensaje neutro (WD 2026-12-09).
 */
export async function applyContactBlock(input: ContactBlockCascadeInput): Promise<boolean> {
  const { waId, reason, actor, at } = input;
  const [previousOutcome] = await Promise.all([
    closeProspectForBlock({ waId, at }),
    loseFunnelLeadForBlock({ waId, reason, actor, at }),
    cancelPendingMetaEvents({ waId }),
    releaseProspectConversation({ waId })
  ]);
  return previousOutcome === PROSPECT_VISIT_CONFIRMED;
}
