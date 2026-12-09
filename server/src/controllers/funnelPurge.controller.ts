// Aviso del Embudo de la limpieza de prospectos inactivos (spec-34): cuántos se borrarán en los próximos 7 días, por
// etapa, y si el borrado está encendido. Solo lectura; delgado (§7): delega en prospectPurge.service.
import type { Request, Response } from "express";
import { previewProspectPurge } from "../services/prospectPurge.service.js";

/** GET /api/funnel-purge/preview → `{ enabled, total, byStage }`. */
export async function getFunnelPurgePreviewHandler(_req: Request, res: Response) {
  return res.status(200).json(await previewProspectPurge({ now: new Date() }));
}
