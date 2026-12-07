// Pipeline del conteo de prospectos por palabra de campaña (spec-06, §15): constructor puro, sin BD. Cuenta los
// documentos de `CampaignTouch` por `firstKeyword` (la palabra con que el prospecto llegó la primera vez).
import type { PipelineStage } from "mongoose";
import type { CountProspectsInput } from "../types/campaign.types.js";

/**
 * Stages del aggregate sobre `CampaignTouch`: solo las palabras pedidas y una fila por palabra con su conteo
 * (`{ _id: palabra, prospectCount }`, ver `ProspectCountRow`). Una palabra sin prospectos no aparece.
 */
export function buildProspectCountPipeline(input: CountProspectsInput): PipelineStage[] {
  return [
    { $match: { firstKeyword: { $in: [...input.keywords] } } },
    { $group: { _id: "$firstKeyword", prospectCount: { $sum: 1 } } }
  ];
}
