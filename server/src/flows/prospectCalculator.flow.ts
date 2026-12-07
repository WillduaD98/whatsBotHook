// Calculadora del flujo de prospectos (spec-11, T8–T10): monto, plazo y el estimado de su pago semanal (mismo cálculo
// que la renovación). "Cambiar monto" vuelve a T8; "Seguir" pasa a la parte 2 (spec-12: "¿qué vendes?").
import { amountFromReply, termFromReply } from "../mappers/prospectMessages.mapper.js";
import { estimateWeeklyPayment } from "../mappers/prospect.mapper.js";
import { PROSPECT_REPLY_IDS } from "../shared/prospect.constants.js";
import type { ProspectStepHandler } from "../types/prospect.types.js";
import { moveProspect, repeatProspectQuestion } from "./prospectQuestions.flow.js";

/** T8: guarda el monto → T9. */
export const amountStep: ProspectStepHandler = async ({ flow, reply }) => {
  const amount = amountFromReply({ buttonId: reply.buttonId });
  if (amount === null) return repeatProspectQuestion({ flow });
  return moveProspect({ flow, to: "TERM", set: { amount } });
};

/** T9: guarda el plazo y el pago semanal estimado → T10. */
export const termStep: ProspectStepHandler = async ({ flow, reply }) => {
  const termWeeks = termFromReply({ buttonId: reply.buttonId });
  const { amount } = flow.prospect;
  if (termWeeks === null || amount == null) return repeatProspectQuestion({ flow });
  const weeklyPayment = estimateWeeklyPayment({ amount, termWeeks });
  return moveProspect({ flow, to: "RESULT", set: { termWeeks, weeklyPayment } });
};

/**
 * T10: "Cambiar monto" → T8; "Seguir" → N1 (parte 2). Avanzar es una escritura condicional al paso RESULT: si llegan
 * dos "Seguir" casi juntos, solo el que gana pregunta N1 (el otro no manda nada).
 */
export const resultStep: ProspectStepHandler = async ({ flow, reply }) => {
  switch (reply.buttonId) {
    case PROSPECT_REPLY_IDS.RESULT_CHANGE_AMOUNT:
      return moveProspect({ flow, to: "AMOUNT" });
    case PROSPECT_REPLY_IDS.RESULT_CONTINUE:
      return moveProspect({ flow, to: "BUSINESS_DESCRIPTION" });
    default:
      return repeatProspectQuestion({ flow });
  }
};
