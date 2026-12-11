// Preferencias del recordatorio de un crédito (spec-50 E2): "Con acuerdo" y el beneficio de la plantilla de 2 días
// antes. Se escriben con `$set` solo de su subcampo (no tocan el estado del pago ni `revision`) y repetir el mismo
// cambio no hace nada: un doble clic no pisa quién y cuándo activó el acuerdo. Sin cartera → 404.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { CreditPayment } from "../models/CreditPayment.js";
import type { ReminderAgreementChangeInput, ReminderBenefitChangeInput } from "../types/reminderPrefs.types.js";

/**
 * Activa "Con acuerdo" (con quién y cuándo, solo si no estaba activo) o lo quita (se quita a mano, WD). Mientras esté
 * activo no salen los recordatorios automáticos de atraso (spec-50 E3); el botón manual sigue igual.
 */
export async function setReminderAgreement(input: ReminderAgreementChangeInput): Promise<void> {
  const { numeroCredito, on, by, now } = input;
  const result = on
    ? await CreditPayment.updateOne(
        { numeroCredito, "reminderPrefs.withAgreement": null },
        { $set: { "reminderPrefs.withAgreement": { by, at: now } } }
      )
    : await CreditPayment.updateOne({ numeroCredito }, { $set: { "reminderPrefs.withAgreement": null } });
  if (result.matchedCount === 0 && !(await CreditPayment.exists({ numeroCredito }))) {
    throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
  }
}

/** Guarda el beneficio de la plantilla de 2 días antes que usan el botón manual y el automático. */
export async function setReminderBenefit(input: ReminderBenefitChangeInput): Promise<void> {
  const { numeroCredito, benefit } = input;
  const result = await CreditPayment.updateOne({ numeroCredito }, { $set: { "reminderPrefs.benefit": benefit } });
  if (result.matchedCount === 0) throw new PortfolioError({ portfolioCode: "CARTERA_NO_ENCONTRADA" });
}
