// Schemas Zod de la frontera de las preferencias del recordatorio de un crédito en la Cartera (spec-50 E2, §17):
// "Con acuerdo" y el beneficio de la plantilla de 2 días antes. Estrictos (whitelist, §23): cualquier otra llave → 400;
// el actor sale del token, nunca del cuerpo.
import { z } from "zod";
import { PILOTO_REMINDER_BENEFITS } from "../shared/portfolio.constants.js";

/** "Con acuerdo": `true` lo activa, `false` lo quita (se quita a mano, WD). */
export const reminderAgreementBodySchema = z.strictObject({
  on: z.boolean()
});

/** El beneficio de la plantilla de 2 días antes: uno de los 2 fijos (spec-27); otro texto → 400. */
export const reminderBenefitBodySchema = z.strictObject({
  benefit: z.enum(PILOTO_REMINDER_BENEFITS)
});
