// Endpoints REST de "Cita confirmada" (spec-12; desde spec-36 se confirma desde la ficha del embudo y ya no hay lista
// aparte) y de "Reagendar" (spec-45). Handlers delgados (§7): leen `req` con su mapper (Zod), delegan y responden el
// DTO. Los `ProspectPanelError` (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { confirmProspectVisitAndNotify } from "../flows/prospectVisitConfirmation.flow.js";
import { rescheduleProspectVisitAndNotify } from "../flows/prospectVisitReschedule.flow.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toConfirmedProspectDto, toProspectConfirmBody, toProspectRescheduleBody } from "../mappers/prospectPanel.mapper.js";

/**
 * POST /api/prospects/:id/confirm   body: { visitDate: "YYYY-MM-DD" } → confirma la visita y le manda C2. Si C2 no
 * sale, la confirmación se deshace y responde 502 PROSPECT_NOTIFY_FAILED (500 si no se pudo deshacer). Responde la
 * solicitud y `notice` (C2 enviado, spec-48).
 */
export async function confirmProspectVisitHandler(req: Request, res: Response) {
  const { visitDate } = toProspectConfirmBody({ body: req.body });
  const actor = panelActorOf({ authUser: req.authUser });
  const { prospect, notice } = await confirmProspectVisitAndNotify({ id: req.params.id ?? "", visitDate, actor, now: new Date() });
  return res.status(200).json({ ...toConfirmedProspectDto({ prospect }), notice });
}

/**
 * POST /api/prospects/:id/reschedule   body: { visitDate: "YYYY-MM-DD" } (estricto) → cambia el día de la visita y le
 * manda el aviso con el día nuevo (spec-45). Responde la solicitud y `notice` (cómo le fue al aviso).
 */
export async function rescheduleProspectVisitHandler(req: Request, res: Response) {
  const { visitDate } = toProspectRescheduleBody({ body: req.body });
  const actor = panelActorOf({ authUser: req.authUser });
  const { prospect, notice } = await rescheduleProspectVisitAndNotify({ id: req.params.id ?? "", visitDate, actor, now: new Date() });
  return res.status(200).json({ ...toConfirmedProspectDto({ prospect }), notice });
}
