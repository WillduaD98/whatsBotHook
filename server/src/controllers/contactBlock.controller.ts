// Endpoints REST del bloqueo de contactos (spec-35): "Bloquear" y "Desbloquear" desde la ficha (por la persona del
// embudo o por la conversación de quien no está en él) y el aviso del tablero de los morosos detectados. Handlers
// delgados (§7): leen `req` con su mapper (Zod, lista blanca), toman al usuario del token (§23), delegan y responden el
// DTO. Los `FunnelError` (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { toAutoBlockNoticeDto } from "../mappers/autoBlockNotice.mapper.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toContactBlockBody, toContactUnblockBody } from "../mappers/contactBlock.mapper.js";
import { toConversationIdParams, toFunnelLeadDetailDto } from "../mappers/funnelDto.mapper.js";
import { blockContactFromPanel, unblockContactFromPanel } from "../flows/contactBlock.flow.js";
import { getAutoBlockNotice } from "../services/funnelBoard.service.js";

/**
 * POST /api/funnel/:id/block   body: { reason, note? } → la ficha ya bloqueada. 400 si el body no es válido, 404 si no
 * existe, 409 si ya estaba bloqueado.
 */
export async function blockLeadHandler(req: Request, res: Response) {
  const body = toContactBlockBody({ body: req.body });
  const username = panelActorOf({ authUser: req.authUser });
  const detail = await blockContactFromPanel({ target: { kind: "LEAD", id: req.params.id ?? "" }, ...body, username });
  return res.status(200).json(toFunnelLeadDetailDto({ detail, now: new Date() }));
}

/** POST /api/funnel/:id/unblock   body: { note? } → la ficha ya desbloqueada. 404 si no existe, 409 si no estaba bloqueado. */
export async function unblockLeadHandler(req: Request, res: Response) {
  const body = toContactUnblockBody({ body: req.body });
  const username = panelActorOf({ authUser: req.authUser });
  const detail = await unblockContactFromPanel({ target: { kind: "LEAD", id: req.params.id ?? "" }, ...body, username });
  return res.status(200).json(toFunnelLeadDetailDto({ detail, now: new Date() }));
}

/**
 * POST /api/funnel/conversation/:conversationId/block   body: { reason, note? } → la ficha ya bloqueada, para quien no
 * está en el embudo (p. ej. un cliente). 400 si el id o el body no son válidos, 404 si no existe, 409 si ya estaba.
 */
export async function blockConversationHandler(req: Request, res: Response) {
  const { conversationId } = toConversationIdParams({ params: req.params });
  const body = toContactBlockBody({ body: req.body });
  const username = panelActorOf({ authUser: req.authUser });
  const detail = await blockContactFromPanel({ target: { kind: "CONVERSATION", conversationId }, ...body, username });
  return res.status(200).json(toFunnelLeadDetailDto({ detail, now: new Date() }));
}

/**
 * POST /api/funnel/conversation/:conversationId/unblock   body: { note? } → la ficha ya desbloqueada. 400 si el id o el
 * body no son válidos, 404 si no existe, 409 si no estaba bloqueado.
 */
export async function unblockConversationHandler(req: Request, res: Response) {
  const { conversationId } = toConversationIdParams({ params: req.params });
  const body = toContactUnblockBody({ body: req.body });
  const username = panelActorOf({ authUser: req.authUser });
  const detail = await unblockContactFromPanel({ target: { kind: "CONVERSATION", conversationId }, ...body, username });
  return res.status(200).json(toFunnelLeadDetailDto({ detail, now: new Date() }));
}

/** GET /api/funnel-blocks/auto-notice → `{ total, items }`: los morosos que detectó el sistema en los últimos 7 días. */
export async function getAutoBlockNoticeHandler(_req: Request, res: Response) {
  const now = new Date();
  const notice = await getAutoBlockNotice({ now });
  return res.status(200).json(toAutoBlockNoticeDto({ notice, now }));
}
