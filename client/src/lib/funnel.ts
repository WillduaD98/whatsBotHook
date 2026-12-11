// Embudo en el panel (spec-14): llamadas al servidor (tablero de una pestaña, ficha, "Mover a…" y "Atendido") con la
// respuesta revisada por su schema, cómo se abre la ficha de una tarjeta, el body de mover, qué abre soltar una
// tarjeta arrastrada (en "Cita agendada", "Confirmar cita", spec-31) y el buscador con el filtro "N por confirmar"
// (spec-36), que filtran en el panel lo que ya se cargó.
import { funnelBoardSchema, funnelLeadDetailSchema } from '../schemas/funnel.schema';
import { funnelMoveResultSchema } from '../schemas/panelNotice.schema';
import type { ApiOutcome } from '../types/api.types';
import type { DialogSubmitOutcome } from '../types/dialog.types';
import type {
  FunnelAttendedOutcome,
  FunnelAttendedRequestInput,
  FunnelBoardDto,
  FunnelBoardRequestInput,
  FunnelCardDto,
  FunnelCardInput,
  FunnelCardQueryInput,
  FunnelColumnDto,
  FunnelContactRequestInput,
  FunnelContactTarget,
  FunnelDropConfirmation,
  FunnelDropConfirmationInput,
  FunnelDropInput,
  FunnelLeadDetailDto,
  FunnelMoveBody,
  FunnelMoveBodyInput,
  FunnelMoveOutcome,
  FunnelMoveRequestInput,
  FunnelOpenMoveInput,
  FunnelCardFiltersInput,
  FunnelDraggedCardInput,
  FunnelSearchInput
} from '../types/funnel.types';
import { apiFetch } from './api';
import { readApiErrorMessage, readSchemaResponse } from './apiResponse';
import { FUNNEL_VISIT_SCHEDULED_STAGE } from './funnelLabels';
import { EMPTY_PLACED_DRAFT, placedBodyOf } from './funnelPlaced';
import { foldForSearch } from './text';

/** Mensaje si el tablero no carga o llega con una forma inesperada. */
export const FUNNEL_BOARD_ERROR_MESSAGE = 'Error al cargar el embudo';

/** Mensaje si la ficha no carga o llega con una forma inesperada. */
export const FUNNEL_LEAD_ERROR_MESSAGE = 'Error al cargar la ficha';

/** Mensaje si "Mover a…" falla sin un texto del servidor. */
export const FUNNEL_MOVE_ERROR_MESSAGE = 'Error al mover de etapa';

/** Respuestas de "Mover a…" que traen el texto de WD para mostrar tal cual: no permitido, no existe, ya cambió. */
const REJECTION_STATUSES: readonly number[] = [400, 404, 409];

/** Mensaje si "Atendido" falla sin un texto del servidor. */
export const FUNNEL_ATTENDED_ERROR_MESSAGE = 'Error al marcar como atendido';

/** Respuestas de "Atendido" que traen el texto del servidor para mostrar tal cual: id no válido, ya no está en atención. */
const ATTENDED_REJECTION_STATUSES: readonly number[] = [400, 409];

/** Pide el tablero de una pestaña: sus columnas y el contador de cada pestaña. */
export async function fetchFunnelBoard(input: FunnelBoardRequestInput): Promise<ApiOutcome<FunnelBoardDto>> {
  const response = await apiFetch({ path: `/api/funnel?tab=${encodeURIComponent(input.tab)}`, token: input.authToken });
  return readSchemaResponse({ response, schema: funnelBoardSchema, invalidMessage: FUNNEL_BOARD_ERROR_MESSAGE });
}

/**
 * Pide la ficha (tarjeta, historial, "Datos del prospecto" y conversación): por la persona del embudo o, si no está en
 * él, por su conversación (spec-14 A5b).
 */
export async function fetchFunnelContact(input: FunnelContactRequestInput): Promise<ApiOutcome<FunnelLeadDetailDto>> {
  const { target } = input;
  const id = encodeURIComponent(target.id);
  const path = target.kind === 'lead' ? `/api/funnel/${id}` : `/api/funnel/conversation/${id}`;
  const response = await apiFetch({ path, token: input.authToken });
  return readSchemaResponse({ response, schema: funnelLeadDetailSchema, invalidMessage: FUNNEL_LEAD_ERROR_MESSAGE });
}

/**
 * Cómo abrir la ficha de una tarjeta: por su persona del embudo si está en él; si no, por su conversación (la de su
 * solicitud de atención o la de la tarjeta). Sin ninguna de las dos (un cliente cargado que nunca escribió) → `null`.
 */
export function contactTargetOf(input: FunnelCardInput): FunnelContactTarget | null {
  const { card } = input;
  if (card.leadId) return { kind: 'lead', id: card.leadId };
  const conversationId = card.attention?.conversationId ?? card.conversationId;
  return conversationId ? { kind: 'conversation', id: conversationId } : null;
}

/**
 * "Mover a…". Si el servidor lo rechaza (400/404/409), devuelve su texto para mostrarlo en el diálogo; si sale bien,
 * la ficha ya movida. Otro error → se lanza.
 */
export async function moveFunnelLead(input: FunnelMoveRequestInput): Promise<FunnelMoveOutcome> {
  const response = await apiFetch({
    path: `/api/funnel/${encodeURIComponent(input.leadId)}/move`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input.body),
    token: input.authToken
  });
  if (REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  return readSchemaResponse({ response, schema: funnelMoveResultSchema, invalidMessage: FUNNEL_MOVE_ERROR_MESSAGE });
}

/**
 * "Atendido": saca la conversación de la cola o le quita "Sin contestar". 204 → hecho; 401 → sesión vencida; si el
 * servidor lo rechaza (400/409), su texto para mostrarlo en el diálogo. Otro error → se lanza.
 */
export async function releaseAttention(input: FunnelAttendedRequestInput): Promise<FunnelAttendedOutcome> {
  const response = await apiFetch({
    path: `/api/funnel/asesor/${encodeURIComponent(input.conversationId)}/release`,
    method: 'POST',
    token: input.authToken
  });
  if (response.status === 204) return { status: 'ok', data: null };
  if (response.status === 401) return { status: 'unauthorized' };
  if (ATTENDED_REJECTION_STATUSES.includes(response.status)) return { status: 'rejected', message: await readApiErrorMessage({ response }) };
  throw new Error(FUNNEL_ATTENDED_ERROR_MESSAGE);
}

/**
 * Body de "Mover a…": la etapa en que se vio (el servidor revisa que no haya cambiado), el motivo solo si hay y
 * `notify` solo si el diálogo preguntó si se le avisa ("No cumplió condiciones", spec-44); con Crédito colocado, el
 * monto y la frecuencia (spec-46).
 */
export function toMoveBody(input: FunnelMoveBodyInput): FunnelMoveBody {
  const { from, choice, notify, placed } = input;
  return {
    from,
    to: choice.to,
    ...(choice.lostReason ? { lostReason: choice.lostReason } : {}),
    ...(notify === null ? {} : { notify }),
    ...placedBodyOf({ choice, placed })
  };
}

/**
 * La tarjeta que se arrastra (por su `leadId`), si está entre las columnas a la vista: la que se suelta y la copia que
 * sigue al puntero mientras se arrastra.
 */
export function draggedCard(input: FunnelDraggedCardInput): FunnelCardDto | undefined {
  return input.columns.flatMap((column) => column.items).find((item) => item.leadId === input.activeId);
}

/**
 * Lo que abre soltar una tarjeta: la tarjeta y la etapa de la columna, solo si esa etapa está en sus movimientos
 * permitidos (los manda el servidor). Fuera de columna, en su misma columna o en una no permitida → `null`: no se abre
 * nada y la tarjeta regresa sola a su lugar.
 */
export function toDropMove(input: FunnelDropInput): FunnelOpenMoveInput | null {
  if (input.overId === null) return null;
  const card = draggedCard(input);
  const to = card?.allowedMoves.find((stage) => stage === input.overId);
  return card && to ? { card, to } : null;
}

/**
 * Soltar en "Cita agendada" sin poder moverla ahí a mano (spec-31): la tarjeta, para abrir "Confirmar cita". Si ahí sí
 * se puede mover (un regreso), lo atiende `toDropMove`; en otra columna, o una tarjeta sin etapa → `null`.
 */
export function toDropConfirmVisit(input: FunnelDropInput): FunnelCardInput | null {
  if (input.overId !== FUNNEL_VISIT_SCHEDULED_STAGE) return null;
  const card = draggedCard(input);
  return card?.stage ? { card } : null;
}

/**
 * Lo que sigue al soltar en "Cita agendada" (spec-31): pide la ficha; si su solicitud se puede confirmar, la regresa
 * para elegir el día. Si no, intenta el movimiento para que el servidor diga por qué no (su texto vive en un solo
 * lugar); si el servidor sí la movió, lo avisa. Sesión vencida o rechazo → tal cual.
 */
export async function loadDropConfirmation(input: FunnelDropConfirmationInput): Promise<DialogSubmitOutcome<FunnelDropConfirmation>> {
  const { authToken, card } = input;
  const target = contactTargetOf({ card });
  if (!target || !card.leadId || !card.stage) return { status: 'rejected', message: FUNNEL_MOVE_ERROR_MESSAGE };
  const contact = await fetchFunnelContact({ authToken, target });
  if (contact.status !== 'ok') return contact;
  const { application } = contact.data;
  if (application?.canConfirm) return { status: 'ok', data: { kind: 'confirm', application } };
  const choice = { to: FUNNEL_VISIT_SCHEDULED_STAGE, lostReason: null };
  const body = toMoveBody({ from: card.stage, choice, notify: null, placed: EMPTY_PLACED_DRAFT });
  const moved = await moveFunnelLead({ authToken, leadId: card.leadId, body });
  return moved.status === 'ok' ? { status: 'ok', data: { kind: 'moved' } } : moved;
}

/** La tarjeta coincide con lo buscado: su nombre o su número contienen el texto (sin acentos ni mayúsculas). */
function matchesQuery(input: FunnelCardQueryInput): boolean {
  const { card, foldedQuery } = input;
  const name = card.displayName ? foldForSearch({ text: card.displayName }) : '';
  return name.includes(foldedQuery) || card.waId.includes(foldedQuery);
}

/** La tarjeta pasa los dos filtros: lo buscado (si hay texto) y, con el filtro puesto, la marca "Por confirmar". */
function matchesFilters(input: FunnelCardFiltersInput): boolean {
  const { card, foldedQuery, pendingOnly } = input;
  if (pendingOnly && !card.pendingConfirmation) return false;
  return !foldedQuery || matchesQuery({ card, foldedQuery });
}

/**
 * Las columnas con solo las tarjetas que coinciden con el buscador y, si el filtro "N por confirmar" está puesto
 * (spec-36), solo las que llevan la marca (en lo ya cargado, sin pedir al servidor). Sin texto ni filtro, las columnas
 * tal cual. El contador de cada columna sigue siendo el total del servidor.
 */
export function filterColumns(input: FunnelSearchInput): readonly FunnelColumnDto[] {
  const { columns, pendingOnly } = input;
  const foldedQuery = foldForSearch({ text: input.query.trim() });
  if (!foldedQuery && !pendingOnly) return columns;
  return columns.map((column) => ({
    ...column,
    items: column.items.filter((card) => matchesFilters({ card, foldedQuery, pendingOnly }))
  }));
}
