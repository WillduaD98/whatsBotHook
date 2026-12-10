// Llamadas al servidor del bloqueo de contactos (spec-35), con la respuesta revisada por su schema: "Bloquear" y
// "Desbloquear" (por su persona del embudo o por su conversación, según cómo se abrió la ficha), el body que sale del
// diálogo y el aviso de morosos detectados por el sistema.
import { autoBlockNoticeSchema, funnelLeadDetailSchema } from '../schemas/funnel.schema';
import type { ApiOutcome } from '../types/api.types';
import type {
  AutoBlockNoticeDto,
  AutoBlockNoticeRequestInput,
  ContactBlockOutcome,
  ContactBlockRequest,
  ContactBlockRequestFromPendingInput,
  ContactBlockRequestInput
} from '../types/contactBlock.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';
import { AUTO_BLOCK_NOTICE_ERROR_MESSAGE, CONTACT_BLOCK_ERROR_MESSAGE } from './contactBlock';

/** Respuestas del servidor con un texto para mostrar en el diálogo: dato no válido, no existe o ya cambió. */
const REJECTION_STATUSES: readonly number[] = [400, 404, 409];

/** La ruta de la acción: `/api/funnel/:id/<acción>` o `/api/funnel/conversation/:conversationId/<acción>`. */
function contactBlockPath(input: ContactBlockRequestInput): string {
  const { target, request } = input;
  const base = target.kind === 'lead' ? '/api/funnel' : '/api/funnel/conversation';
  return `${base}/${encodeURIComponent(target.id)}/${request.action}`;
}

/**
 * "Bloquear" o "Desbloquear". Si el servidor lo rechaza (400/404/409), devuelve su texto para mostrarlo en el diálogo;
 * si sale bien, la ficha nueva. Otro error → se lanza.
 */
export async function sendContactBlock(input: ContactBlockRequestInput): Promise<ContactBlockOutcome> {
  const response = await apiFetch({
    path: contactBlockPath(input),
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.request.body),
    token: input.authToken
  });
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readSchemaResponse({ response, schema: funnelLeadDetailSchema, invalidMessage: CONTACT_BLOCK_ERROR_MESSAGE });
}

/**
 * Lo que se manda según el diálogo: la nota solo si se escribió algo (sin espacios de sobra); al bloquear, el motivo.
 * Sin motivo elegido al bloquear → `null` (no se puede confirmar).
 */
export function toContactBlockRequest(input: ContactBlockRequestFromPendingInput): ContactBlockRequest | null {
  const { action, reason } = input.pending;
  const trimmed = input.pending.note.trim();
  const note = trimmed === '' ? {} : { note: trimmed };
  if (action === 'unblock') return { action, body: note };
  return reason ? { action, body: { reason, ...note } } : null;
}

/** Pide los morosos que el sistema bloqueó en los últimos días, con sus tarjetas. */
export async function fetchAutoBlockNotice(input: AutoBlockNoticeRequestInput): Promise<ApiOutcome<AutoBlockNoticeDto>> {
  const response = await apiFetch({ path: '/api/funnel-blocks/auto-notice', token: input.authToken });
  return readSchemaResponse({ response, schema: autoBlockNoticeSchema, invalidMessage: AUTO_BLOCK_NOTICE_ERROR_MESSAGE });
}
