// Catálogo de palabras de campaña (spec-06 tarea 0b): las palabras que manda la publicidad de Meta, editables desde
// el panel. Solo se activan o desactivan (no se borran) para no perder el conteo de prospectos que trajo cada una.
import mongoose from "mongoose";
import { CAMPAIGN_KEYWORD_ACTIONS } from "../shared/campaign.constants.js";

/**
 * Un cambio en el historial de la palabra: qué se hizo y cuándo. Sin datos personales (ni quién, ni teléfonos).
 * Exportado como fuente de `CampaignKeywordHistoryEntry`.
 */
export const CampaignKeywordHistorySchema = new mongoose.Schema(
  {
    action: { type: String, enum: CAMPAIGN_KEYWORD_ACTIONS, required: true },
    at: { type: Date, required: true }
  },
  { _id: false }
);

/**
 * Schema de una palabra de campaña (fuente de `CampaignKeywordLean`). `keyword` se guarda ya normalizada
 * (MAYÚSCULAS, solo `[A-Z0-9]`) y es única: el índice único es la última defensa contra duplicados.
 */
export const CampaignKeywordSchema = new mongoose.Schema(
  {
    keyword: { type: String, required: true, unique: true },
    active: { type: Boolean, required: true, default: true, index: true },
    history: { type: [CampaignKeywordHistorySchema], required: true, default: [] }
  },
  { timestamps: true }
);

/**
 * Modelo Mongoose de `CampaignKeyword` (un documento por palabra). Se exporta como `CampaignKeywordModel` para no
 * chocar con el type `CampaignKeyword` (la palabra en sí), que se usa junto al modelo en el service.
 */
export const CampaignKeywordModel = mongoose.model("CampaignKeyword", CampaignKeywordSchema);
