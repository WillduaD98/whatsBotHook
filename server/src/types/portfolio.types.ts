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
import type { PORTFOLIO_RENEWALS_TAB, PORTFOLIO_SETTLED_TAB, PORTFOLIO_TABS } from "../shared/creditPayment.constants.js";
import type { PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT } from "../shared/portfolio.constants.js";
import type { ClientNumber } from "./creditNumber.types.js";
import type { CreditPaymentApplication, CreditPaymentLean, CreditPaymentMutateOutcome, CreditPaymentShortfall } from "./creditPayment.types.js";
import type { CreditPaymentProgress } from "./creditProgress.types.js";
import type { CalendarDay } from "./date.types.js";
import type { InvalidDataCode } from "./domainError.types.js";
import type { MessageDeliveryError, MessageDeliveryErrorDto, MessageDeliveryStatus } from "./panelMessage.types.js";
import type { PaymentReminderField, PaymentReminderKind } from "./paymentReminder.types.js";
import type { PendingProofCounts } from "./proofLink.types.js";
import type { ReminderPrefsDto } from "./reminderPrefs.types.js";
import type { WaId } from "./whatsapp.types.js";

/**
 * Pestaña que pide el panel: `today` (vence hoy), `late` (atrasados), `current` (al corriente) o `renewals`
 * (Renovaciones, spec-42, que se cruza con las otras tres).
 */
export type PortfolioTab = (typeof PORTFOLIO_TABS)[number];

/**
 * La pestaña de fecha de un renglón: vence hoy, atrasado, al corriente o `settled` (liquidado, spec-42: no tiene pago
 * por cobrar y solo sale en Renovaciones). Renovaciones no es de un renglón: se cruza.
 */
export type PortfolioRowTab = Exclude<PortfolioTab, typeof PORTFOLIO_RENEWALS_TAB> | typeof PORTFOLIO_SETTLED_TAB;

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

/**
 * Entrada de las etapas de un renglón de la Cartera: el día de hoy en México y el último día hábil que no pasa de hoy
 * (`lastBusinessDay`, hoy mismo si es hábil). Atrasado ⇔ su pago es anterior a ese día (spec-50 E4: un pago vencido
 * sin 1 día hábil de atraso se queda en "Vence hoy"). Se calcula una vez por lectura (`portfolioLookupOf`).
 */
export type PortfolioRowLookupInput = {
  today: CalendarDay;
  lastBusinessDay: CalendarDay;
};

/** Entrada de `hasLatePayment` (spec-35): el teléfono que escribe y el momento (de ahí sale "hoy" en México). */
export type LatePaymentLookupInput = {
  waId: WaId;
  now: Date;
};

/** Entrada de `readLateWaIds` (spec-55 E2): los teléfonos a revisar y el momento (de ahí sale "hoy" en México). */
export type LateWaIdsInput = {
  waIds: readonly WaId[];
  now: Date;
};

/**
 * Entrada de `readLateRows`: los teléfonos ya en todas sus variantes, el momento y, si basta con saber si hay alguno,
 * cuántos leer como mucho.
 */
export type LateRowsReadInput = {
  waIds: readonly WaId[];
  now: Date;
  limit?: number | undefined;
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

/**
 * Un renglón de la Cartera (con su último recordatorio, spec-40) y cuántos comprobantes por revisar le cuentan
 * (spec-37).
 */
export type PortfolioRowWithProofs = {
  row: PortfolioReminderRowLean;
  pendingProofs: number;
};

/** Entrada de la lectura de un solo renglón (tras una acción): el crédito y hoy. */
export type PortfolioRowReadInput = PortfolioRowLookupInput & {
  numeroCredito: string;
};

/**
 * Un renglón de la Cartera como sale del aggregate: el pago, su crédito (nombre, teléfono) y su pestaña de fecha
 * (calculada una sola vez en `buildPortfolioRowStages`, spec-50 E4).
 */
export type PortfolioRowLean = CreditPaymentLean & {
  creditName: string;
  /** El número de cliente de su crédito (spec-56 E1c); `null` si todavía no tiene. */
  clientNumber: ClientNumber | null;
  waId: WaId | null;
  tab: PortfolioRowTab;
};

/**
 * El último recordatorio mandado desde la Cartera a un crédito, como sale del `$lookup` (spec-40): su estatus de
 * entrega (`null` si no tiene), su error de Meta (`null` si no falló) y cuándo se mandó.
 */
export type PortfolioLastReminderLean = {
  status: MessageDeliveryStatus | null;
  deliveryError: MessageDeliveryError | null;
  createdAt: Date;
};

/**
 * Un renglón de la página o de una acción, con su último recordatorio de la Cartera (spec-40; `null` si no tiene), la
 * racha y el nivel del perfil del piloto (spec-42 y spec-55 E3a; `null` si no hay exactamente un perfil con su número y
 * su teléfono) y el nombre y la recompensa de ese nivel (`null` si no está en el catálogo; sin recompensa, `""`).
 */
export type PortfolioReminderRowLean = PortfolioRowLean & {
  lastReminder: PortfolioLastReminderLean | null;
  streak: number | null;
  level: number | null;
  levelName: string | null;
  levelReward: string | null;
};

/** Entrada de `toLastReminderDto`: el último recordatorio del renglón, si tiene. */
export type PortfolioLastReminderInput = {
  reminder: PortfolioLastReminderLean | null;
};

/**
 * Último recordatorio de la Cartera para la tarjeta (spec-40): su estatus, cuándo (ISO) y, si Meta no lo entregó, el
 * code y el título de Meta (sin el detalle).
 */
export type PortfolioLastReminderDto = {
  status: MessageDeliveryStatus | null;
  at: string;
  error: MessageDeliveryErrorDto | null;
};

/** Conteo de una pestaña de fecha como sale del aggregate (incluye la interna de los liquidados). */
export type PortfolioTabCountRow = {
  _id: PortfolioRowTab;
  count: number;
};

/**
 * Lo que devuelve el `$facet` de la Cartera, antes de aplanarlo (la página, con su último recordatorio, spec-40, y su
 * racha, spec-42), con el conteo de Renovaciones aparte (se cruza con las de fecha).
 */
export type PortfolioFacetLean = {
  items: PortfolioReminderRowLean[];
  total: { count: number }[];
  tabCounts: PortfolioTabCountRow[];
  renewalCount: { count: number }[];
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
 * Resultado de la lectura de la Cartera: la página (con el último recordatorio y la racha de cada renglón, spec-40 y
 * spec-42), su total, los conteos (el de Renovaciones aparte), lo pendiente de los atrasados y los comprobantes por
 * revisar (spec-37).
 */
export type PortfolioPageLean = {
  items: PortfolioReminderRowLean[];
  total: number;
  tabCounts: PortfolioTabCountRow[];
  renewalCount: number;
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

/** Plantilla del piloto que manda "Recordatorio" de 2 días antes al día de pago (spec-27). */
export type PilotoReminderTemplate = (typeof PILOTO_REMINDER_TEMPLATES_BY_DAYS_LEFT)[number];

/**
 * Qué hace "Recordatorio" hoy (spec-27, spec-50, §9a): nada si hoy no es día hábil, aún no toca (faltan más de 2), la
 * plantilla del piloto (de −2 al día de pago) o el aviso genérico de atraso (1 día o más).
 */
export type PortfolioReminderPlan =
  | { kind: "DIA_INHABIL" }
  | { kind: "NOT_YET" }
  | { kind: "PILOTO"; template: PilotoReminderTemplate }
  | { kind: "GENERIC"; reminderKind: PaymentReminderKind };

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

/**
 * Entrada de `reminderKindFor` y `portfolioReminderPlanFor`: los días hábiles respecto del pago (negativo = faltan,
 * 0 = vence hoy, positivo = atraso; spec-50, `reminderBusinessDayOffset`).
 */
export type ReminderKindInput = {
  lateDays: number;
};

/** Entrada de `reminderBusinessDayOffset` y `reminderPlanForDay`: el día del pago y hoy, en México. */
export type ReminderDayOffsetInput = {
  dueDay: CalendarDay;
  today: CalendarDay;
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
 * Lo que hará "Recordatorio" para el panel (spec-27, spec-50): hoy no es día hábil o aún no toca (botón deshabilitado),
 * la plantilla del piloto (y si lleva el beneficio) o el aviso genérico de atraso con su nombre en Meta y los datos que
 * manda (de `PAYMENT_REMINDER_REQUIRED_FIELDS`, la misma tabla del envío), para que el panel diga solo esos.
 */
export type PortfolioReminderDto =
  | { kind: "DIA_INHABIL" }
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

/**
 * Un renglón de la Cartera para el panel (spec-18): el crédito, su pago, su estado calculado (con `settled` si ya se
 * liquidó, spec-42), lo de sus acciones, su avance y su racha (spec-42).
 */
export type PortfolioRowDto = {
  numeroCredito: string;
  creditName: string;
  /** El número de cliente de su crédito, junto al nombre (spec-56 E1c); `null` si todavía no tiene. */
  clientNumber: ClientNumber | null;
  waId: string | null;
  tab: PortfolioRowTab;
  /** El avance del crédito (spec-42): `null` si el CSV no trajo "Pagos totales" y "Pagos realizados". */
  progress: CreditPaymentProgress | null;
  /** La racha del perfil del piloto (spec-42): `null` si no hay exactamente un perfil con su número y su teléfono. */
  streak: number | null;
  /** El nivel del perfil del piloto (spec-55 E3a): `null` en el mismo caso que la racha. */
  level: number | null;
  /** Nombre y recompensa del nivel, del catálogo: `null` si el nivel no está en él; sin recompensa, `""`. */
  levelName: string | null;
  levelReward: string | null;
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
  /** "Con acuerdo" y el beneficio del recordatorio de 2 días (spec-50 E2). */
  reminderPrefs: ReminderPrefsDto;
  /** El último recordatorio mandado desde la Cartera y su estado de entrega (spec-40); `null` si no tiene. */
  lastReminder: PortfolioLastReminderDto | null;
};

/**
 * Respuesta de `GET /api/portfolio`: la pestaña, su página, los conteos de las 4 (Renovaciones se cruza con las de
 * fecha, spec-42), lo pendiente de los atrasados y los comprobantes por revisar (spec-37: los de la Cartera y los de
 * "Sin crédito ligado"; no dependen de la búsqueda).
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
 * Códigos de error de la Cartera (400 datos inválidos, falta elegir el beneficio o teléfono inválido; 404 sin cartera o
 * sin crédito activo; 409 el pago cambió, sin teléfono, aún no toca el recordatorio, faltan los datos del piloto, no
 * hay monto por cobrar, el teléfono ya es de otro crédito o el crédito ya está liquidado, spec-42).
 */
export type PortfolioErrorCode =
  | InvalidDataCode
  | "CARTERA_NO_ENCONTRADA"
  | "PAGO_YA_CAMBIO"
  | "SIN_TELEFONO"
  | "RECORDATORIO_AUN_NO"
  | "SIN_DATOS_PILOTO"
  | "SIN_MONTO_POR_COBRAR"
  | "CREDITO_NO_ENCONTRADO"
  | "TELEFONO_INVALIDO"
  | "TELEFONO_EN_USO"
  | "CREDITO_LIQUIDADO"
  | "DIA_PASADO"
  | "DIA_INHABIL"
  | "RECORDATORIO_YA_ENVIADO"
  | "RECORDATORIO_SALIENDO";

/** Entrada del constructor de `PortfolioError`. */
export type PortfolioErrorInput = {
  portfolioCode: PortfolioErrorCode;
};
