// Endpoints REST de la pantalla Cartera (spec-18 B1): la pestaña con sus conteos, "Pago físico", "Actualizar monto",
// "Recordatorio", la corrección del teléfono (spec-41) y "Con acuerdo" y el beneficio (spec-50 E2). Handlers delgados
// (§7): leen `req` con su mapper (Zod), toman el actor del token, delegan y responden el DTO. Los `PortfolioError`
// (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toCreditPhoneBody } from "../mappers/creditPhone.mapper.js";
import {
  toAmountUpdateBody,
  portfolioLookupOf,
  toPhysicalPaymentBody,
  toPortfolioCreditNumber,
  toPortfolioPageDto,
  toPortfolioQuery,
  toPortfolioReminderBody,
  toPortfolioRowDto
} from "../mappers/portfolio.mapper.js";
import { toReminderAgreementBody, toReminderBenefitBody } from "../mappers/reminderPrefs.mapper.js";
import {
  readPortfolioPage,
  readPortfolioRow,
  recordAmountChange,
  recordPhysicalPayment,
  sendPortfolioReminder
} from "../services/portfolio.service.js";
import { changeCreditPhone } from "../services/creditPhone.service.js";
import { setReminderAgreement, setReminderBenefit } from "../services/reminderPrefs.service.js";
import type { PortfolioRowResponseInput } from "../types/portfolio.types.js";

/**
 * GET /api/portfolio?tab=today|late|current&page&pageSize&q&withProofs=true → la pestaña, sus conteos, lo pendiente
 * de los atrasados y los comprobantes por revisar (spec-37; `withProofs` deja solo los clientes que tienen).
 */
export async function getPortfolioHandler(req: Request, res: Response) {
  const query = toPortfolioQuery({ query: req.query });
  const lookup = portfolioLookupOf({ now: new Date() });
  const page = await readPortfolioPage({ ...query, ...lookup });
  return res.status(200).json(toPortfolioPageDto({ query, page, today: lookup.today }));
}

/** El renglón del crédito como quedó tras una acción. */
async function respondRow(input: PortfolioRowResponseInput) {
  const lookup = portfolioLookupOf({ now: new Date() });
  const read = await readPortfolioRow({ numeroCredito: input.numeroCredito, ...lookup });
  return input.res.status(200).json(toPortfolioRowDto({ ...read, today: lookup.today }));
}

/** POST /api/portfolio/:numeroCredito/physical-payment   body: { dueDay, paidOn, amount } → el renglón. */
export async function physicalPaymentHandler(req: Request, res: Response) {
  const numeroCredito = toPortfolioCreditNumber({ params: req.params });
  const body = toPhysicalPaymentBody({ body: req.body });
  await recordPhysicalPayment({ numeroCredito, ...body, username: panelActorOf({ authUser: req.authUser }) });
  return respondRow({ res, numeroCredito });
}

/** PATCH /api/portfolio/:numeroCredito/amount   body: { dueDay, amount } → el renglón. */
export async function amountUpdateHandler(req: Request, res: Response) {
  const numeroCredito = toPortfolioCreditNumber({ params: req.params });
  const body = toAmountUpdateBody({ body: req.body });
  await recordAmountChange({ numeroCredito, ...body, username: panelActorOf({ authUser: req.authUser }) });
  return respondRow({ res, numeroCredito });
}

/** POST /api/portfolio/:numeroCredito/reminder   body: { dueDay } → 204 (la plantilla la elige el servidor). */
export async function portfolioReminderHandler(req: Request, res: Response) {
  const numeroCredito = toPortfolioCreditNumber({ params: req.params });
  const body = toPortfolioReminderBody({ body: req.body });
  await sendPortfolioReminder({ numeroCredito, ...body, now: new Date() });
  return res.status(204).end();
}

/**
 * PUT /api/portfolio/:numeroCredito/agreement   body: { on } → el renglón con "Con acuerdo" activo o quitado
 * (spec-50 E2). Quién lo activó sale del token.
 */
export async function reminderAgreementHandler(req: Request, res: Response) {
  const numeroCredito = toPortfolioCreditNumber({ params: req.params });
  const body = toReminderAgreementBody({ body: req.body });
  await setReminderAgreement({ numeroCredito, ...body, by: panelActorOf({ authUser: req.authUser }), now: new Date() });
  return respondRow({ res, numeroCredito });
}

/** PUT /api/portfolio/:numeroCredito/reminder-benefit   body: { benefit } → el renglón con el beneficio guardado. */
export async function reminderBenefitHandler(req: Request, res: Response) {
  const numeroCredito = toPortfolioCreditNumber({ params: req.params });
  const body = toReminderBenefitBody({ body: req.body });
  await setReminderBenefit({ numeroCredito, ...body });
  return respondRow({ res, numeroCredito });
}

/**
 * PATCH /api/portfolio/:numeroCredito/phone   body: { waId } → el renglón con el teléfono nuevo (spec-41). 400 si no es
 * un teléfono mexicano, 404 sin crédito activo, 409 si es de otro crédito activo. Quién lo cambió sale del token.
 */
export async function creditPhoneHandler(req: Request, res: Response) {
  const numeroCredito = toPortfolioCreditNumber({ params: req.params });
  const body = toCreditPhoneBody({ body: req.body });
  await changeCreditPhone({ numeroCredito, ...body, username: panelActorOf({ authUser: req.authUser }), now: new Date() });
  return respondRow({ res, numeroCredito });
}
