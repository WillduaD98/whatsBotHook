// Transformaciones puras de la pantalla Cartera (spec-18 B1): lectura de la consulta, la ruta y los cuerpos (Zod,
// §17), el hoy y el último día hábil de una lectura (spec-50 E4), el renglón para el panel con su estado contra hoy
// (la pestaña que calculó el aggregate; los días hábiles de atraso, spec-50 E4;
// el aviso "Actualizar monto", lo pendiente, sus comprobantes y los por revisar (spec-37), el siguiente pago, su avance
// y su racha, spec-42), la plantilla sugerida del recordatorio (su plan, en paymentReminderPlan.mapper, spec-50), sus
// preferencias ("Con acuerdo" y el beneficio, spec-50) y el estado de entrega del último que se mandó (spec-40).
import { PortfolioError } from "../errors/PortfolioErrores.js";
import {
  amountUpdateBodySchema,
  physicalPaymentBodySchema,
  portfolioParamsSchema,
  portfolioQuerySchema,
  portfolioReminderBodySchema
} from "../schemas/portfolio.schema.js";
import { PORTFOLIO_SETTLED_TAB } from "../shared/creditPayment.constants.js";
import { PAYMENT_REMINDER_REQUIRED_FIELDS, PAYMENT_REMINDER_TEMPLATE_NAMES } from "../shared/paymentReminder.constants.js";
import { PILOTO_REMINDER_BENEFIT_TEMPLATE } from "../shared/portfolio.constants.js";
import type {
  AmountUpdateBody,
  ApplicationsTotalInput,
  PhysicalPaymentBody,
  PortfolioBodyInput,
  PortfolioFacetInput,
  PortfolioLastReminderDto,
  PortfolioLastReminderInput,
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
  PortfolioRowLookupInput,
  PortfolioTab,
  ReminderFieldsInput,
  ReminderDayOffsetInput
} from "../types/portfolio.types.js";
import type { NowInput } from "../types/date.types.js";
import type { PaymentReminderFields } from "../types/paymentReminder.types.js";
import {
  countBusinessDaysAfter,
  daysBetween,
  formatSpanishDay,
  nextWeeklyDueDay,
  nthBusinessDayBackInMexico,
  todayInMexico
} from "../utils/fecha.js";
import { formatMiles, round2 } from "../utils/money.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { readPageWindow } from "../utils/pagination.js";
import { isValidCreditNumber } from "./credit.mapper.js";
import { amountDueOf, pendingOf } from "./creditPaymentAmount.mapper.js";
import { toDeliveryErrorDto } from "./messageDelivery.mapper.js";
import { reminderPlanForDay } from "./paymentReminderPlan.mapper.js";
import { reminderPrefsOf, toReminderPrefsDto } from "./reminderPrefs.mapper.js";

/** Consulta de `GET /api/portfolio`; si no cumple el schema → 400 "Revisa los datos e intenta de nuevo.". */
export function toPortfolioQuery(input: PortfolioQueryInput): PortfolioQuery {
  const parsed = portfolioQuerySchema.safeParse(input.query);
  if (!parsed.success) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
  const { tab, q, page, pageSize, withProofs } = parsed.data;
  return { tab, q, withProofs: withProofs === "true", ...readPageWindow({ page, pageSize }) };
}

/** El número de crédito de la ruta, solo en dígitos y de 4 a 10 (`isValidCreditNumber`, spec-21); si no → 400. */
export function toPortfolioCreditNumber(input: PortfolioParamsInput): string {
  const parsed = portfolioParamsSchema.safeParse(input.params);
  const numeroCredito = parsed.success ? normalizeCreditNumber({ text: parsed.data.numeroCredito }) : "";
  if (!isValidCreditNumber({ numeroCredito })) throw new PortfolioError({ portfolioCode: "DATOS_INVALIDOS" });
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

/**
 * Lo que necesita una lectura de la Cartera para la pestaña (spec-50 E4): hoy en México y el último día hábil que no
 * pasa de hoy (hoy mismo si es hábil). Una vez por lectura; lo usan el panel y la detección de morosos.
 */
export function portfolioLookupOf(input: NowInput): PortfolioRowLookupInput {
  const today = todayInMexico(input);
  return { today, lastBusinessDay: nthBusinessDayBackInMexico({ day: today, count: 1 }) };
}

/**
 * Días hábiles de atraso de un renglón en "Atrasados" (spec-50 E4): los hábiles después de su pago hasta hoy
 * (vie → lun = 1). Fuera de "Atrasados", 0. El tope son los días naturales: nunca hay más hábiles que eso.
 */
function lateDaysOf(input: PortfolioRowDtoInput): number {
  const { row, today } = input;
  if (row.tab !== "late") return 0;
  return countBusinessDaysAfter({ from: row.dueDay, to: today, limit: daysBetween({ from: row.dueDay, to: today }) });
}

/** La suma de los pagos aplicados de un tipo. */
function totalOf(input: ApplicationsTotalInput): number {
  return round2(input.applications.reduce((total, application) => total + application.amount, 0));
}

/**
 * Lo que hará "Recordatorio" para el panel, con el plan de hoy (`reminderPlanForDay`, spec-50): hoy no es día hábil
 * o aún no toca (botón deshabilitado), la plantilla del piloto (la de −2 lleva el beneficio guardado) o el aviso
 * genérico con los datos que manda.
 */
function reminderOf(input: ReminderDayOffsetInput): PortfolioReminderDto {
  const plan = reminderPlanForDay(input);
  switch (plan.kind) {
    case "DIA_INHABIL":
    case "NOT_YET":
      return plan;
    case "PILOTO":
      return { ...plan, needsBenefit: plan.template === PILOTO_REMINDER_BENEFIT_TEMPLATE };
    case "GENERIC": {
      const { reminderKind } = plan;
      const template = PAYMENT_REMINDER_TEMPLATE_NAMES[reminderKind];
      return { kind: "GENERIC", reminderKind, template, fields: PAYMENT_REMINDER_REQUIRED_FIELDS[reminderKind] };
    }
  }
}

/**
 * Un renglón de la Cartera con su estado contra hoy (hora de México), su avance y su racha (spec-42). La pestaña es la
 * que calculó el aggregate (spec-50 E4, sin copiar la regla); "Actualizar monto" la sigue.
 */
export function toPortfolioRowDto(input: PortfolioRowDtoInput): PortfolioRowDto {
  const { row, today, pendingProofs } = input;
  const { tab } = row;
  const lateDays = lateDaysOf(input);
  const proofs = row.applications.filter((application) => application.kind === "PROOF");
  const lastChange = row.amountChanges.at(-1);
  return {
    numeroCredito: row.numeroCredito,
    creditName: row.creditName,
    clientNumber: row.clientNumber,
    waId: row.waId,
    tab,
    progress: row.progress ?? null,
    streak: row.streak,
    level: row.level,
    levelName: row.levelName,
    levelReward: row.levelReward,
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
    pendingProofs,
    lastAmountChange: lastChange ? { ...lastChange, at: lastChange.at.toISOString() } : null,
    shortfall: row.shortfall,
    nextDueDay: nextWeeklyDueDay({ day: row.scheduledDay }).dueDay,
    reminder: reminderOf({ dueDay: row.dueDay, today }),
    reminderPrefs: toReminderPrefsDto({ prefs: reminderPrefsOf({ payment: row }) }),
    lastReminder: toLastReminderDto({ reminder: row.lastReminder })
  };
}

/**
 * El último recordatorio de la Cartera para la tarjeta (spec-40): su estatus, su fecha ISO y, si Meta no lo entregó, el
 * code y el título (el detalle de Meta no sale al panel). `null` si el crédito no tiene uno.
 */
export function toLastReminderDto(input: PortfolioLastReminderInput): PortfolioLastReminderDto | null {
  const { reminder } = input;
  if (!reminder) return null;
  return {
    status: reminder.status,
    at: reminder.createdAt.toISOString(),
    error: toDeliveryErrorDto({ deliveryError: reminder.deliveryError })
  };
}

/**
 * El `$facet` de la Cartera aplanado (vacío si no devolvió nada): la página, su total, los conteos, lo pendiente y los
 * comprobantes por revisar (spec-37).
 */
export function toPortfolioPage(input: PortfolioFacetInput): PortfolioPageLean {
  const { facet, proofCounts } = input;
  if (!facet) return { items: [], total: 0, tabCounts: [], renewalCount: 0, latePending: 0, proofCounts };
  return {
    items: facet.items,
    total: facet.total[0]?.count ?? 0,
    tabCounts: facet.tabCounts,
    renewalCount: facet.renewalCount[0]?.count ?? 0,
    latePending: facet.latePending[0]?.total ?? 0,
    proofCounts
  };
}

/**
 * Respuesta de `GET /api/portfolio`: la página como DTO (cada renglón con sus comprobantes por revisar), los conteos
 * de las 4 pestañas (0 si no hay; los liquidados no cuentan en las de fecha, solo en Renovaciones, spec-42), lo
 * pendiente y los dos totales de comprobantes por revisar (spec-37).
 */
export function toPortfolioPageDto(input: PortfolioPageDtoInput): PortfolioPageDto {
  const { query, page, today } = input;
  const { byCredit, portfolioTotal, unlinkedTotal } = page.proofCounts;
  const tabCounts: Record<PortfolioTab, number> = { today: 0, late: 0, current: 0, renewals: page.renewalCount };
  page.tabCounts.forEach((row) => {
    if (row._id !== PORTFOLIO_SETTLED_TAB) tabCounts[row._id] = row.count;
  });
  return {
    tab: query.tab,
    items: page.items.map((row) => toPortfolioRowDto({ row, today, pendingProofs: byCredit.get(row.numeroCredito) ?? 0 })),
    total: page.total,
    page: query.page,
    pageSize: query.pageSize,
    tabCounts,
    latePending: round2(page.latePending),
    pendingProofsTotal: portfolioTotal,
    unlinkedPendingProofs: unlinkedTotal
  };
}
