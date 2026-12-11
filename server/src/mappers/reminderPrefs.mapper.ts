// Piezas puras de las preferencias del recordatorio de un crédito (spec-50 E2): completarlas con sus valores por
// defecto (los documentos de antes no las traen), pasarlas al panel y leer los cuerpos de "Con acuerdo" y del
// beneficio (Zod). Sin BD ni red.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import { reminderAgreementBodySchema, reminderBenefitBodySchema } from "../schemas/reminderPrefs.schema.js";
import { PILOTO_REMINDER_BENEFITS } from "../shared/portfolio.constants.js";
import type {
  ReminderAgreementBody,
  ReminderBenefitBody,
  ReminderPrefs,
  ReminderPrefsBodyInput,
  ReminderPrefsDto,
  ReminderPrefsDtoInput,
  ReminderPrefsReadInput
} from "../types/reminderPrefs.types.js";

/** Las preferencias del pago; si faltan, sin "Con acuerdo" y con el beneficio `PILOTO_REMINDER_BENEFITS[0]`. */
export function reminderPrefsOf(input: ReminderPrefsReadInput): ReminderPrefs {
  const prefs = input.payment.reminderPrefs;
  return { withAgreement: prefs?.withAgreement ?? null, benefit: prefs?.benefit ?? PILOTO_REMINDER_BENEFITS[0] };
}

/** Las preferencias para el panel, con la fecha de "Con acuerdo" en ISO. */
export function toReminderPrefsDto(input: ReminderPrefsDtoInput): ReminderPrefsDto {
  const { withAgreement, benefit } = input.prefs;
  return { withAgreement: withAgreement && { by: withAgreement.by, at: withAgreement.at.toISOString() }, benefit };
}

/** Cuerpo de "Con acuerdo"; si no cumple el schema → 400. */
export function toReminderAgreementBody(input: ReminderPrefsBodyInput): ReminderAgreementBody {
  const parsed = reminderAgreementBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Cuerpo del beneficio; si no cumple el schema → 400. */
export function toReminderBenefitBody(input: ReminderPrefsBodyInput): ReminderBenefitBody {
  const parsed = reminderBenefitBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return parsed.data;
}
