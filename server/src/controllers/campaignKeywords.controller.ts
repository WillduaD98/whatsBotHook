// Endpoints REST del catálogo de palabras de campaña del panel (spec-06): listado con prospectos por palabra, alta y
// activar/desactivar. Handlers delgados (§7): leen `req`, delegan al service y responden con el DTO.
import type { Request, Response } from "express";
import {
  readCampaignKeywordActiveRequest,
  readCampaignKeywordCreateRequest,
  toCampaignKeywordDto,
  toCampaignKeywordListDto,
  toCampaignKeywordRejectionMessage
} from "../mappers/campaignKeyword.mapper.js";
import { createCampaignKeyword, listCampaignKeywords, setCampaignKeywordActive } from "../services/campaignKeyword.service.js";
import { createLogger } from "../utils/logger.js";
import { toSafeErrorFields } from "../utils/safeError.js";

const log = createLogger("campaign-keyword");

/** GET /api/campaign-keywords: todo el catálogo, cada palabra con sus prospectos. */
export const listCampaignKeywordsHandler = async (_req: Request, res: Response) => {
  try {
    const entries = await listCampaignKeywords();
    return res.status(200).json(toCampaignKeywordListDto({ entries }));
  } catch (error) {
    log.error("Error listing campaign keywords", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error listing campaign keywords" });
  }
};

/** POST /api/campaign-keywords   body: { keyword }. 400 si no es válida, está reservada o ya existe. */
export const createCampaignKeywordHandler = async (req: Request, res: Response) => {
  try {
    const request = readCampaignKeywordCreateRequest({ body: req.body ?? {} });
    if (!request.ok) return res.status(400).json({ message: request.message });

    const outcome = await createCampaignKeyword(request.input);
    if (outcome.kind !== "CREATED") return res.status(400).json({ message: toCampaignKeywordRejectionMessage(outcome) });
    return res.status(201).json(toCampaignKeywordDto(outcome.entry));
  } catch (error) {
    log.error("Error creating campaign keyword", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error creating campaign keyword" });
  }
};

/** PATCH /api/campaign-keywords/:id   body: { active }. 400 si `active` no es booleano, 404 si no existe. */
export const setCampaignKeywordActiveHandler = async (req: Request, res: Response) => {
  try {
    const request = readCampaignKeywordActiveRequest({ id: req.params.id, body: req.body ?? {} });
    if (!request.ok) return res.status(400).json({ message: request.message });

    const outcome = await setCampaignKeywordActive(request.input);
    if (!outcome.found) return res.status(404).json({ message: "Palabra de campaña no encontrada" });
    return res.status(200).json(toCampaignKeywordDto(outcome.entry));
  } catch (error) {
    log.error("Error updating campaign keyword", { error: toSafeErrorFields(error) });
    return res.status(500).json({ message: "Error updating campaign keyword" });
  }
};
