// Rutas del catálogo de palabras de campaña del panel (spec-06). Las tres son privadas (`requireAuth`, §23); crear y
// activar o desactivar, 60 por minuto por usuario (spec-48).
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { panelClicksLimit } from "../../middleware/rateLimit.js";
import {
  createCampaignKeywordHandler,
  listCampaignKeywordsHandler,
  setCampaignKeywordActiveHandler
} from "../../controllers/campaignKeywords.controller.js";

/** Router de `/api/campaign-keywords`. */
export const campaignKeywordsRouter = Router();

campaignKeywordsRouter.get("/campaign-keywords", requireAuth, listCampaignKeywordsHandler);
campaignKeywordsRouter.post("/campaign-keywords", requireAuth, panelClicksLimit, createCampaignKeywordHandler);
campaignKeywordsRouter.patch("/campaign-keywords/:id", requireAuth, panelClicksLimit, setCampaignKeywordActiveHandler);
