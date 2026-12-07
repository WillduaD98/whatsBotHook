// Schema de Zod del `referral` que Meta pone dentro de un mensaje entrante cuando la persona llegó a WhatsApp desde un
// anuncio (spec-14 tarea A, §17). Solo se lee el `ctwa_clid`; `z.object` descarta todo lo demás (minimización).
import { z } from "zod";
import { MAX_CTWA_CLID_LENGTH } from "../shared/limits.constants.js";

/** Mensaje crudo de Meta con `referral.ctwa_clid`: un texto no vacío y de largo razonable. */
export const adReferralMessageSchema = z.object({
  referral: z.object({ ctwa_clid: z.string().min(1).max(MAX_CTWA_CLID_LENGTH) })
});
