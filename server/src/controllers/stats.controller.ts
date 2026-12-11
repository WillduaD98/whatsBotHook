// Endpoint REST de la pantalla de Estadísticas (spec-12; reescrito en spec-49 con tope al detalle). Handler delgado
// (§7): lee el rango, delega y responde. Mantiene su 500 de siempre ("Error fetching prospects stats"), sin datos.
import type { Request, Response } from "express";
import { toProspectStatsDto, toStatsRange } from "../mappers/stats.mapper.js";
import { getProspectStats } from "../services/stats.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("stats");

/**
 * GET /api/stats/prospectos?from=YYYY-MM-DD&to=YYYY-MM-DD: totales y conteos de todas las conversaciones del rango
 * (por última interacción) y el detalle de las más recientes, con `itemsTruncated` si hay más (spec-49).
 */
export const getProspectsStats = async (req: Request, res: Response) => {
  try {
    const stats = await getProspectStats(toStatsRange({ from: req.query.from, to: req.query.to }));
    return res.status(200).json(toProspectStatsDto({ stats }));
  } catch (error) {
    log.error("Error fetching prospects stats", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error fetching prospects stats" });
  }
};
