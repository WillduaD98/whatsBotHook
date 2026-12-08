// Transformaciones puras de la pantalla Cartera (spec-18 B1): lectura de la consulta, la ruta y los cuerpos (Zod, §17),
// el renglón para el panel con su estado calculado contra hoy (vence hoy / atrasado con sus días / al corriente, el aviso
// "Actualizar monto", lo pendiente, sus comprobantes, el siguiente pago) y la plantilla sugerida del recordatorio.
import { PortfolioError } from "../errors/PortfolioErrores.js";
import {
  amountUpdateBodySchema,
  physicalPaymentBodySchema,
  portfolioParamsSchema,
  portfolioQuerySchema,
  portfolioReminderBodySchema
} from "../schemas/portfolio.schema.js";
import { CREDIT_NUMBER_LENGTH } from "../shared/credit.constants.js";
import { PORTFOLIO_REMINDER_LONG_LATE_DAYS, PORTFOLIO_REMINDER_TWO_DAYS_LATE } from "../shared/limits.constants.js";
import { PAYMENT_REMINDER_REQUIRED_FIELDS, PAYMENT_REMINDER_TEMPLATE_NAMES } from "../shared/paymentReminder.constants.js";
import type {
  AmountUpdateBody,
  ApplicationsTotalInput,
  PhysicalPaymentBody,
  PortfolioBodyInput,
  PortfolioFacetInput,
  PortfolioPageDto,
  PortfolioPageLean,
  PortfolioPageDtoInput,
  PortfolioParamsInput,
  PortfolioQuery,
  PortfolioQueryInput,
  PortfolioReminderBody,
  PortfolioReminderDto,
  PortfolioRowDto,
  PortfolioRowDtoInput,
  PortfolioTab,
  ReminderFieldsInput,
  ReminderKindInput
} from "../types/portfolio.types.js";
import type { PaymentReminderFields, PaymentReminderKind } from "../types/paymentReminder.types.js";
import { daysBetween, formatSpanishDay, nextWeeklyDueDay } from "../utils/fecha.js";
import { formatMiles, round2 } from "../utils/money.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { readPageWindow } from "../utils/pagination.js";
import { amountDueOf, pendingOf } from "./creditPayment.mapper.js";

/** Consulta de `GET /api/portfolio`; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo.". */
export function toPortfolioQuery(input: PortfolioQueryInput): PortfolioQuery {
  const parsed = portfolioQuerySchema.safeParse(input.query);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  const { tab, q, page, pageSize } = parsed.data;
  return { tab, q, ...readPageWindow({ page, pageSize }) };
}

/** El número de crédito de la ruta, solo en dígitos y con el largo de siempre (`CREDIT_NUMBER_LENGTH`); si no → 400. */
export function toPortfolioCreditNumber(input: PortfolioParamsInput): string {
  const parsed = portfolioParamsSchema.safeParse(input.params);
  const numeroCredito = parsed.success ? normalizeCreditNumber({ text: parsed.data.numeroCredito }) : "";
  if (numeroCredito.length !== CREDIT_NUMBER_LENGTH) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return numeroCredito;
}

/** Cuerpo de "Pago físico"; si no cumple el schema → 400. */
export function toPhysicalPaymentBody(input: PortfolioBodyInput): PhysicalPaymentBody {
  const parsed = physicalPaymentBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Cuerpo de "Actualizar monto"; si no cumple el schema → 400. */
export function toAmountUpdateBody(input: PortfolioBodyInput): AmountUpdateBody {
  const parsed = amountUpdateBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Cuerpo de "Recordatorio"; si no cumple el schema → 400. */
export function toPortfolioReminderBody(input: PortfolioBodyInput): PortfolioReminderBody {
  const parsed = portfolioReminderBodySchema.safeParse(input.body);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/**
 * Plantilla del recordatorio según los días de atraso (spec-18): al corriente (días negativos) → `antes` (Arquitecto,
 * "Bordes de Tests"); vence hoy → `hoy`; 1 día → `atraso`; 2 → `atraso2`; 3 o más → `atrasolargo`.
 */
export function reminderKindFor(input: ReminderKindInput): PaymentReminderKind {
  if (input.lateDays < 0) return "antes";
  if (input.lateDays === 0) return "hoy";
  if (input.lateDays >= PORTFOLIO_REMINDER_LONG_LATE_DAYS) return "atrasolargo";
  if (input.lateDays >= PORTFOLIO_REMINDER_TWO_DAYS_LATE) return "atraso2";
  return "atraso";
}

/** Los datos del recordatorio desde el crédito y su pago: nombre, fecha en español, monto que toca, CLABE y referencia. */
export function toReminderFields(input: ReminderFieldsInput): PaymentReminderFields {
  const { credit, payment } = input;
  return {
    nombre: credit.nombre,
    fecha: formatSpanishDay({ day: payment.dueDay }),
    monto: formatMiles(amountDueOf({ cycle: payment })),
    clabe: credit.clabe,
    referencia: credit.referencia
  };
}

/** La pestaña de un pago frente a hoy. */
function tabOf(input: PortfolioRowDtoInput): PortfolioTab {
  if (input.row.dueDay === input.today) return "today";
  return input.row.dueDay < input.today ? "late" : "current";
}

/** La suma de los pagos aplicados de un tipo. */
function totalOf(input: ApplicationsTotalInput): number {
  return round2(input.applications.reduce((total, application) => total + application.amount, 0));
}

/** La plantilla sugerida con los datos que manda (de la tabla del envío), según los días de atraso (negativos = al corriente). */
function reminderOf(input: ReminderKindInput): PortfolioReminderDto {
  const kind = reminderKindFor(input);
  return { kind, template: PAYMENT_REMINDER_TEMPLATE_NAMES[kind], fields: PAYMENT_REMINDER_REQUIRED_FIELDS[kind] };
}

/** Un renglón de la Cartera con su estado calculado contra hoy (hora de México). */
export function toPortfolioRowDto(input: PortfolioRowDtoInput): PortfolioRowDto {
  const { row, today } = input;
  const tab = tabOf(input);
  const daysPast = daysBetween({ from: row.dueDay, to: today });
  const lateDays = tab === "late" ? daysPast : 0;
  const proofs = row.applications.filter((application) => application.kind === "PROOF");
  const lastChange = row.amountChanges.at(-1);
  return {
    numeroCredito: row.numeroCredito,
    creditName: row.creditName,
    waId: row.waId,
    tab,
    dueDay: row.dueDay,
    lateDays,
    originalAmount: row.originalAmount,
    currentAmount: row.currentAmount,
    amountDue: amountDueOf({ cycle: row }),
    appliedTotal: row.appliedTotal,
    pending: pendingOf({ cycle: row }),
    needsAmountUpdate: tab === "late" && row.amountUpdatedDay !== today,
    proofCount: proofs.length,
    proofTotal: totalOf({ applications: proofs }),
    physicalTotal: totalOf({ applications: row.applications.filter((application) => application.kind === "PHYSICAL") }),
    lastAmountChange: lastChange ? { ...lastChange, at: lastChange.at.toISOString() } : null,
    shortfall: row.shortfall,
    nextDueDay: nextWeeklyDueDay({ day: row.scheduledDay }).dueDay,
    reminder: reminderOf({ lateDays: daysPast })
  };
}

/** El `$facet` de la Cartera aplanado: la página, su total, los conteos y lo pendiente (vacío si no devolvió nada). */
export function toPortfolioPage(input: PortfolioFacetInput): PortfolioPageLean {
  const { facet } = input;
  if (!facet) return { items: [], total: 0, tabCounts: [], latePending: 0 };
  return {
    items: facet.items,
    total: facet.total[0]?.count ?? 0,
    tabCounts: facet.tabCounts,
    latePending: facet.latePending[0]?.total ?? 0
  };
}

/** Respuesta de `GET /api/portfolio`: la página como DTO, los conteos de las 3 pestañas (0 si no hay) y lo pendiente. */
export function toPortfolioPageDto(input: PortfolioPageDtoInput): PortfolioPageDto {
  const { query, page, today } = input;
  const tabCounts: Record<PortfolioTab, number> = { today: 0, late: 0, current: 0 };
  page.tabCounts.forEach((row) => {
    tabCounts[row._id] = row.count;
  });
  return {
    tab: query.tab,
    items: page.items.map((row) => toPortfolioRowDto({ row, today })),
    total: page.total,
    page: query.page,
    pageSize: query.pageSize,
    tabCounts,
    latePending: round2(page.latePending)
  };
}
