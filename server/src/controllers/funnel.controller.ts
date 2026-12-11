// Endpoints REST del tablero del embudo (spec-14 tarea A): la lista de una pestaña, la ficha (por persona del embudo o
// por conversación, A5a), "Mover a…" y "Atendido" de la atención personalizada (A4a). Handlers delgados (§7): leen
// `req` con su mapper (Zod), delegan y responden el DTO. Los `FunnelError` (400/404/409) y cualquier falla llegan al
// errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import {
  toConversationIdParams,
  toFunnelBoardDto,
  toFunnelBoardQuery,
  toFunnelLeadDetailDto,
  toFunnelMoveBody
} from "../mappers/funnelDto.mapper.js";
import { markAttended } from "../services/asesorQueue.service.js";
import { getFunnelBoard } from "../services/funnelBoard.service.js";
import { getFunnelConversationDetail, getFunnelLeadDetail } from "../services/funnelDetail.service.js";
import { moveFunnelLeadWithNotice } from "../services/panelNotice.service.js";

/**
 * GET /api/funnel?tab=prospectos|perdidos|clientes|asesor → `{ tab, tabCounts, columns }`: cada columna con su conteo,
 * quién la mueve y sus tarjetas.
 */
export async function getFunnelBoardHandler(req: Request, res: Response) {
  const query = toFunnelBoardQuery({ query: req.query });
  const board = await getFunnelBoard(query);
  return res.status(200).json(toFunnelBoardDto({ tab: query.tab, board, now: new Date() }));
}

/**
 * GET /api/funnel/:id → `{ card, history, answers, conversation }`: la ficha de la persona del embudo (404 si no
 * existe).
 */
export async function getFunnelLeadHandler(req: Request, res: Response) {
  const detail = await getFunnelLeadDetail({ id: req.params.id ?? "" });
  return res.status(200).json(toFunnelLeadDetailDto({ detail, now: new Date() }));
}

/**
 * GET /api/funnel/conversation/:conversationId → la misma ficha, por su conversación (para quien no está en el embudo).
 * 400 si el id no es válido, 404 si la conversación no existe.
 */
export async function getFunnelConversationHandler(req: Request, res: Response) {
  const detail = await getFunnelConversationDetail(toConversationIdParams({ params: req.params }));
  return res.status(200).json(toFunnelLeadDetailDto({ detail, now: new Date() }));
}

/**
 * POST /api/funnel/:id/move   body: { from, to, lostReason?, notify? } → mueve la etapa y responde la ficha ya movida
 * con `notice` (el aviso de "No cumplió condiciones", spec-44; `null` en otro movimiento). 400 si el movimiento no
 * está permitido, 404 si no existe, 409 si alguien la movió antes. Quién lo movió sale del token.
 */
export async function moveFunnelLeadHandler(req: Request, res: Response) {
  const body = toFunnelMoveBody({ body: req.body });
  const username = panelActorOf({ authUser: req.authUser });
  const id = req.params.id ?? "";
  const notice = await moveFunnelLeadWithNotice({ id, ...body, username });
  const detail = await getFunnelLeadDetail({ id });
  return res.status(200).json({ ...toFunnelLeadDetailDto({ detail, now: new Date() }), notice });
}

/**
 * POST /api/funnel/asesor/:conversationId/release → 204. "Atendido": saca la conversación de la cola o le quita
 * "Sin contestar". 400 si el id no es válido, 409 si ya no está en atención personalizada.
 */
export async function releaseAttentionHandler(req: Request, res: Response) {
  await markAttended(toConversationIdParams({ params: req.params }));
  return res.status(204).end();
}
