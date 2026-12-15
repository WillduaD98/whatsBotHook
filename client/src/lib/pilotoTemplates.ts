// Plantillas del piloto "droga del pago" que el asesor manda desde el chat: cuáles hay, qué datos pide cada una, el
// aviso si falta alguno y la llamada al servidor (respuesta revisada con su schema, spec-08). Nombre, racha, nivel y
// límite los pone el servidor desde la BD (la racha la calcula con los pagos, spec-33). Movido tal cual de
// PilotoTemplateModal.tsx.
import { messageDtoSchema } from '../schemas/message.schema';
import { apiFetch } from './api';
import type { ApiOutcome } from '../types/api.types';
import type { MessageDto } from '../types/message.types';
import type { PilotoTemplateCheckInput, PilotoTemplateField, PilotoTemplateRequestInput } from '../types/piloto.types';
import { readSchemaResponse } from './apiResponse';
import { SENT_MESSAGE_ERROR_MESSAGE } from './message';

/** Mismo tope que valida el servidor (BENEFICIO_MAX_CARACTERES). */
export const BENEFICIO_MAX = 60;

/** Plantillas del piloto, en el orden de la ventana, con su botón, su ayuda y los datos que pide. */
export const PILOTO_TEMPLATES = [
  {
    id: 'faltan_dos_dias_pago_racha',
    label: 'Faltan 2 días (día −2)',
    ayuda: 'Racha + beneficio que puede desbloquear. Botón: ¿Para qué sirve mi racha?',
    campos: ['monto', 'beneficio']
  },
  { id: 'streak_alert', label: 'Mañana toca (día −1)', ayuda: 'Recordatorio con su racha. Sin botones.', campos: ['monto', 'fecha'] },
  { id: 'due_date_action', label: 'Hoy toca (día 0)', ayuda: 'Pago de hoy con botones: Ya pagué / Pásame los datos / Necesito ayuda.', campos: ['monto', 'fecha'] },
  { id: 'prox_credito_gancho', label: 'Gancho renovación', ayuda: 'Imagen de su nivel + racha, nivel y límite. Su botón abre el flujo de renovación.', campos: [] }
] as const;

/** Cómo se nombra cada dato en el aviso de faltantes. */
const CAMPO_FALTANTE: Readonly<Record<PilotoTemplateField, string>> = {
  monto: 'el monto',
  fecha: 'la fecha de vencimiento',
  beneficio: 'el beneficio'
};

/** "Falta el monto y la fecha de vencimiento" si la plantilla pide datos vacíos; `null` si está completa. */
export function missingPilotoFieldsMessage(input: PilotoTemplateCheckInput): string | null {
  const fields: readonly PilotoTemplateField[] = input.template.campos;
  const missing = fields.filter((field) => !input.values[field].trim());
  if (missing.length === 0) return null;
  return `Falta ${missing.map((field) => CAMPO_FALTANTE[field]).join(' y ')}`;
}

/** Manda la plantilla al chat y devuelve el mensaje guardado. */
export async function sendPilotoTemplate(input: PilotoTemplateRequestInput): Promise<ApiOutcome<MessageDto>> {
  const { monto, fecha, beneficio } = input.values;
  const response = await apiFetch({
    path: `/api/chats/${encodeURIComponent(input.waId)}/piloto-template`,
    method: 'POST',
    token: input.authToken,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plantilla: input.plantilla, monto: monto.trim(), fecha: fecha.trim(), beneficio: beneficio.trim() })
  });
  return readSchemaResponse({ response, schema: messageDtoSchema, invalidMessage: SENT_MESSAGE_ERROR_MESSAGE });
}
