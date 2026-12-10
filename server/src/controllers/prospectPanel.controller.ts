// Endpoint REST de "Cita confirmada" (spec-12; desde spec-36 se confirma desde la ficha del embudo y ya no hay lista
// aparte). Handler delgado (§7): lee `req` con su mapper (Zod), delega y responde el DTO. Los `ProspectPanelError`
// (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { confirmProspectVisitAndNotify } from "../flows/prospectVisitConfirmation.flow.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toConfirmedProspectDto, toProspectConfirmBody } from "../mappers/prospectPanel.mapper.js";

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
