// Actividad del equipo en un chat (spec-34): cada envío del panel (texto libre, plantillas del piloto, recordatorio de
// la Cartera, ejemplo de comprobante) deja la hora en la conversación (`lastTeamMessageAt`). La limpieza de prospectos
// inactivos la cuenta como actividad: a quien el equipo le escribió no se le borra. Solo desde el deploy de spec-34.
import { Conversation } from "../models/Conversation.js";
import type { TeamMessageMarkInput } from "../types/prospectPurge.types.js";
import { normalizeTo } from "../utils/normalize.js";

/** Guarda que el equipo le escribió ahora (si la conversación no existe, no hace nada). */
export async function markTeamMessage(input: TeamMessageMarkInput): Promise<void> {
  await Conversation.updateOne({ waId: normalizeTo({ waId: input.waId }) }, { $set: { lastTeamMessageAt: input.now } });
}
