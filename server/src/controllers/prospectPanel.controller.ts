// Endpoints REST del panel "Solicitudes por confirmar" (spec-12): la lista de solicitudes POR_CONFIRMAR y "Cita
// confirmada". Handlers delgados (§7): leen `req` con su mapper (Zod), delegan y responden el DTO. Los
// `ProspectPanelError` (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { confirmProspectVisitAndNotify } from "../flows/prospectVisitConfirmation.flow.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toConfirmedProspectDto, toPendingProspectDtos, toProspectConfirmBody } from "../mappers/prospectPanel.mapper.js";
import { listPendingProspects } from "../services/prospectPanel.service.js";

/** GET /api/prospects/pending: `{ items, total }`, las más viejas primero (hasta el tope) y cuántas hay en total. */
export async function listPendingProspectsHandler(_req: Request, res: Response) {
  return res.status(200).json(toPendingProspectDtos(await listPendingProspects()));
}

/**
 * POST /api/prospects/:id/confirm   body: { visitDate: "YYYY-MM-DD" } → confirma la visita y le manda C2. Si C2 no
 * sale, la confirmación se deshace y responde 502 PROSPECT_NOTIFY_FAILED (500 si no se pudo deshacer).
 */
export async function confirmProspectVisitHandler(req: Request, res: Response) {
  const { visitDate } = toProspectConfirmBody({ body: req.body });
  const actor = panelActorOf({ authUser: req.authUser });
  const prospect = await confirmProspectVisitAndNotify({ id: req.params.id ?? "", visitDate, actor, now: new Date() });
  return res.status(200).json(toConfirmedProspectDto({ prospect }));
}
