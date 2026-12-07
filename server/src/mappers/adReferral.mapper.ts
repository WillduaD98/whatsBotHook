// Lee el `ctwa_clid` del `referral` de un mensaje entrante de Meta (spec-14 tarea A): el id del clic cuando la persona
// llegó a WhatsApp desde un anuncio. Se valida con Zod (§17); lo que no tenga la forma esperada se ignora. Puro.
import { adReferralMessageSchema } from "../schemas/adReferral.schema.js";
import type { UnknownValueInput } from "../shared/unknownReaders.types.js";
import type { CtwaClid } from "../types/funnel.types.js";

/** El `ctwa_clid` del mensaje crudo; `null` si no vino de un anuncio o si no tiene la forma esperada. */
export function readCtwaClid(input: UnknownValueInput): CtwaClid | null {
  const parsed = adReferralMessageSchema.safeParse(input.value);
  return parsed.success ? parsed.data.referral.ctwa_clid : null;
}
