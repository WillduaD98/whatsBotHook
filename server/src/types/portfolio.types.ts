// Types de la pantalla Cartera (spec-18 B1): la consulta y los cuerpos de sus rutas, la lectura (renglones, conteos,
// lo pendiente), el estado calculado de cada renglón, la plantilla sugerida, sus DTOs y sus errores. Lo que se guarda
// de cada crédito vive en creditPayment.types. Solo types (§2).
import type { Response } from "express";
import type { InferSchemaType } from "mongoose";
import type { z } from "zod";
import type { Credit } from "../models/Credit.js";
import type {
  amountUpdateBodySchema,
  physicalPaymentBodySchema,
  portfolioReminderBodySchema
} from "../schemas/portfolio.schema.js";
import type { PORTFOLIO_TABS } from "../shared/creditPayment.constants.js";
import type { PILOTO_REMINDER_BENEFITS, PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT } from "../shared/portfolio.constants.js";
import type { CreditLean } from "./credit.types.js";
import type { CreditPaymentApplication, CreditPaymentLean, CreditPaymentMutateOutcome, CreditPaymentShortfall } from "./creditPayment.types.js";
import type { CalendarDay } from "./date.types.js";
import type { InvalidDataCode } from "./domainError.types.js";
import type { PaymentReminderField, PaymentReminderKind } from "./paymentReminder.types.js";
import type { PendingProofCounts } from "./proofLink.types.js";
import type { WaId } from "./whatsapp.types.js";

/** Pestaña de la Cartera: `today` (vence hoy), `late` (atrasados) o `current` (al corriente). */
export type PortfolioTab = (typeof PORTFOLIO_TABS)[number];

/** Parámetros crudos de `GET /api/portfolio`, antes de validarlos (frontera, §17). */
export type PortfolioQueryInput = {
  query: unknown;
};

/**
 * `GET /api/portfolio` ya validado: la pestaña, la página, la búsqueda (vacía = sin filtro) y si se ven solo los
 * clientes con comprobantes por revisar (spec-37).
 */
export type PortfolioQuery = {
  tab: PortfolioTab;
  page: number;
  pageSize: number;
  q: string;
  withProofs: boolean;
};

/** Entrada de las etapas de un renglón de la Cartera: el día de hoy en México (para su pestaña). */
export type PortfolioRowLookupInput = {
  today: CalendarDay;
};

/** Entrada de `hasLatePayment` (spec-35): el teléfono que escribe y el momento (de ahí sale "hoy" en México). */
export type LatePaymentLookupInput = {
  waId: WaId;
  now: Date;
};

/** Entrada de la búsqueda de la Cartera: el texto ya recortado (vacío = sin filtro). */
export type PortfolioSearchInput = {
  q: string;
};

/** Entrada de la lectura de la Cartera: la consulta y el día de hoy en México. */
export type PortfolioReadInput = PortfolioQuery & PortfolioRowLookupInput;

/**
 * Entrada de `buildPortfolioPipeline`: la lectura y, con el filtro de comprobantes (spec-37), los créditos que tienen
 * alguno por revisar (`null` = sin filtro).
 */
export type PortfolioPipelineInput = PortfolioReadInput & {
  onlyCredits: readonly string[] | null;
};

/** Entrada del filtro de comprobantes por revisar del pipeline: los créditos que se dejan (`null` = todos). */
export type PortfolioCreditsFilterInput = Pick<PortfolioPipelineInput, "onlyCredits">;

/** Un renglón de la Cartera y cuántos comprobantes por revisar le cuentan (spec-37). */
export type PortfolioRowWithProofs = {
  row: PortfolioRowLean;
  pendingProofs: number;
};

/** Entrada de la lectura de un solo renglón (tras una acción): el crédito y hoy. */
export type PortfolioRowReadInput = PortfolioRowLookupInput & {
  numeroCredito: string;
};

/** Un renglón de la Cartera como sale del aggregate: el pago y su crédito (nombre, teléfono). */
export type PortfolioRowLean = CreditPaymentLean & {
  creditName: string;
  waId: WaId | null;
};

/** Conteo de una pestaña como sale del aggregate. */
export type PortfolioTabCountRow = {
  _id: PortfolioTab;
  count: number;
};

/** Lo que devuelve el `$facet` de la Cartera, antes de aplanarlo. */
export type PortfolioFacetLean = {
  items: PortfolioRowLean[];
  total: { count: number }[];
  tabCounts: PortfolioTabCountRow[];
  latePending: { total: number }[];
};

/**
 * Entrada de `toPortfolioPage`: el `$facet` leído (o nada, si el aggregate no devolvió documento) y los comprobantes
 * por revisar (spec-37).
 */
export type PortfolioFacetInput = {
  facet: PortfolioFacetLean | undefined;
  proofCounts: PendingProofCounts;
};

/**
 * Resultado de la lectura de la Cartera: la página, su total, los conteos, lo pendiente de los atrasados y los
 * comprobantes por revisar (spec-37).
 */
export type PortfolioPageLean = {
  items: PortfolioRowLean[];
  total: number;
  tabCounts: PortfolioTabCountRow[];
  latePending: number;
  proofCounts: PendingProofCounts;
};

/** Entrada de los cuerpos de `POST .../physical-payment`, `PATCH .../amount` y `POST .../reminder` sin validar. */
export type PortfolioBodyInput = {
  body: unknown;
};

/** Entrada de la lectura del número de crédito de la ruta, sin validar. */
export type PortfolioParamsInput = {
  params: unknown;
};

/** Cuerpo de "Pago físico" ya validado. */
export type PhysicalPaymentBody = z.output<typeof physicalPaymentBodySchema>;

/** Cuerpo de "Actualizar monto" ya validado. */
export type AmountUpdateBody = z.output<typeof amountUpdateBodySchema>;

/** Cuerpo de "Recordatorio" ya validado. */
export type PortfolioReminderBody = z.output<typeof portfolioReminderBodySchema>;

/** Uno de los 2 beneficios fijos de la plantilla del piloto de 2 días antes (spec-27). */
export type PilotoReminderBenefit = (typeof PILOTO_REMINDER_BENEFITS)[number];

/** Plantilla del piloto que manda "Recordatorio" de 2 días antes al día de pago (spec-27). */
export type PilotoReminderTemplate = (typeof PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT)[number];

/** Entrada de `sendPortfolioReminder`: el crédito, el pago que vio el panel y el beneficio elegido (solo para −2). */
export type PortfolioReminderInput = {
  numeroCredito: string;
  dueDay: CalendarDay;
  benefit?: PilotoReminderBenefit | undefined;
};

/**
 * Qué hace "Recordatorio" según los días respecto del pago (spec-27, §9a): aún no toca (faltan más de 2), la plantilla
 * del piloto (de −2 al día de pago) o el aviso genérico de atraso (1 día o más).
 */
export type PortfolioReminderPlan =
  | { kind: "NOT_YET" }
  | { kind: "PILOTO"; template: PilotoReminderTemplate }
  | { kind: "GENERIC"; reminderKind: PaymentReminderKind };

/** Entrada del envío del recordatorio ya validado: el crédito activo, su teléfono, su pago y el beneficio. */
export type PortfolioReminderSendInput = {
  credit: CreditLean;
  waId: WaId;
  payment: CreditPaymentLean;
  benefit?: PilotoReminderBenefit | undefined;
};

/** Entrada del envío con la plantilla del piloto: lo del envío y qué plantilla toca. */
export type PilotoReminderSendInput = PortfolioReminderSendInput & {
  template: PilotoReminderTemplate;
};

/** Entrada del envío con el aviso genérico de atraso: lo del envío y qué aviso toca. */
export type GenericReminderSendInput = PortfolioReminderSendInput & {
  reminderKind: PaymentReminderKind;
};

/** Entrada de la respuesta con el renglón tras una acción: la respuesta de Express y el crédito. */
export type PortfolioRowResponseInput = {
  res: Response;
  numeroCredito: string;
};

/** Entrada de la revisión del desenlace de una escritura de la Cartera. */
export type CreditPaymentOutcomeInput = {
  outcome: CreditPaymentMutateOutcome;
};

/**
 * Entrada de `toPortfolioRowDto` y del renglón de una acción: el renglón, cuántos comprobantes por revisar le cuentan
 * (spec-37) y el día de hoy en México.
 */
export type PortfolioRowDtoInput = PortfolioRowWithProofs & {
  today: CalendarDay;
};

/** Entrada de `reminderKindFor`: los días desde la fecha de pago (negativo = al corriente, 0 = vence hoy). */
export type ReminderKindInput = {
  lateDays: number;
};

/** Entrada de la suma de pagos aplicados. */
export type ApplicationsTotalInput = {
  applications: readonly CreditPaymentApplication[];
};

/** Entrada de `toReminderFields`: el crédito (nombre, CLABE, referencia) y su pago. */
export type ReminderFieldsInput = {
  credit: Pick<InferSchemaType<typeof Credit.schema>, "nombre" | "clabe" | "referencia">;
  payment: CreditPaymentLean;
};

/**
 * Lo que hará "Recordatorio" para el panel (spec-27): aún no toca (botón deshabilitado), la plantilla del piloto (y si
 * pide elegir el beneficio) o el aviso genérico de atraso con su nombre en Meta y los datos que manda (de
 * `PAYMENT_REMINDER_REQUIRED_FIELDS`, la misma tabla del envío), para que el panel diga solo esos.
 */
export type PortfolioReminderDto =
  | { kind: "NOT_YET" }
  | { kind: "PILOTO"; template: PilotoReminderTemplate; needsBenefit: boolean }
  | { kind: "GENERIC"; reminderKind: PaymentReminderKind; template: string; fields: readonly PaymentReminderField[] };

/** Último cambio de monto para el diálogo "Actualizar monto": quién, cuándo (ISO), de y a. */
export type PortfolioAmountChangeDto = {
  by: string;
  at: string;
  from: number;
  to: number;
};

/** Un renglón de la Cartera para el panel (spec-18): el crédito, su pago, su estado calculado y lo de sus acciones. */
export type PortfolioRowDto = {
  numeroCredito: string;
  creditName: string;
  waId: string | null;
  tab: PortfolioTab;
  dueDay: CalendarDay;
  lateDays: number;
  originalAmount: number;
  currentAmount: number | null;
  amountDue: number;
  appliedTotal: number;
  pending: number;
  needsAmountUpdate: boolean;
  proofCount: number;
  proofTotal: number;
  physicalTotal: number;
  /** Comprobantes por revisar que le cuentan a este crédito (spec-37). */
  pendingProofs: number;
  lastAmountChange: PortfolioAmountChangeDto | null;
  shortfall: CreditPaymentShortfall | null;
  nextDueDay: CalendarDay;
  reminder: PortfolioReminderDto;
};

/**
 * Respuesta de `GET /api/portfolio`: la pestaña, su página, los conteos de las 3, lo pendiente de los atrasados y los
 * comprobantes por revisar (spec-37: los de la Cartera y los de "Sin crédito ligado"; no dependen de la búsqueda).
 */
export type PortfolioPageDto = {
  tab: PortfolioTab;
  items: PortfolioRowDto[];
  total: number;
  page: number;
  pageSize: number;
  tabCounts: Record<PortfolioTab, number>;
  latePending: number;
  pendingProofsTotal: number;
  unlinkedPendingProofs: number;
};

/** Entrada de `toPortfolioPageDto`: la consulta, lo leído y hoy. */
export type PortfolioPageDtoInput = {
  query: PortfolioQuery;
  page: PortfolioPageLean;
  today: CalendarDay;
};

/**
 * Códigos de error de la Cartera (400 datos inválidos o falta elegir el beneficio, 404 sin cartera, 409 el pago
 * cambió, sin teléfono, aún no toca el recordatorio, faltan los datos del piloto o no hay monto por cobrar).
 */
export type PortfolioErrorCode =
  | InvalidDataCode
  | "CARTERA_NO_ENCONTRADA"
  | "PAGO_YA_CAMBIO"
  | "SIN_TELEFONO"
  | "RECORDATORIO_AUN_NO"
  | "SIN_DATOS_PILOTO"
  | "SIN_MONTO_POR_COBRAR"
  | "FALTA_BENEFICIO_RECORDATORIO";

/** Entrada del constructor de `PortfolioError`. */
export type PortfolioErrorInput = {
  portfolioCode: PortfolioErrorCode;
};
