// Rutas del catálogo de palabras de campaña del panel (spec-06). Las tres son privadas (`requireAuth`, §23).
import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  createCampaignKeywordHandler,
  listCampaignKeywordsHandler,
  setCampaignKeywordActiveHandler
} from "../../controllers/campaignKeywords.controller.js";

/** Router de `/api/campaign-keywords`. */
export const campaignKeywordsRouter = Router();

campaignKeywordsRouter.get("/campaign-keywords", requireAuth, listCampaignKeywordsHandler);
campaignKeywordsRouter.post("/campaign-keywords", requireAuth, createCampaignKeywordHandler);
campaignKeywordsRouter.patch("/campaign-keywords/:id", requireAuth, setCampaignKeywordActiveHandler);
