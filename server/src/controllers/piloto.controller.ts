// Endpoints del panel para el piloto de renovación: plantillas, citas y los cambios de estado (spec-55 E3a, con la
// captura del crédito nuevo, E3b) y de fecha (spec-55 E3c) de una cita, y la cotización de esa captura (spec-55 E3b). Los errores (incluidos los PilotoError) los traduce el errorHandler central.
import type { NextFunction, Request, Response } from "express";
import { rescheduleRenewalAppointmentAndNotify } from "../flows/renewalAppointmentReschedule.flow.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toMessageDto } from "../mappers/messageDto.mapper.js";
import { toSendPilotoTemplateInput } from "../mappers/pilotoRequest.mapper.js";
import { toRenewalQuoteRequest } from "../mappers/renewalCapture.mapper.js";
import {
  toAppointmentDateChange,
  toAppointmentStatusChange,
  toAppointmentStatusFilter
} from "../mappers/renovacionCita.mapper.js";
import { changeAppointmentStatus } from "../services/renewalAppointmentStatus.service.js";
import { quoteRenewal } from "../services/renewalCapture.service.js";
import { sendPilotoTemplateFromPanel } from "../services/renewalHook.service.js";
import { findRenewalAppointmentsForPanel } from "../services/renovacionCita.service.js";

/**
 * POST /api/chats/:waId/piloto-template   body: { plantilla, monto?, fecha?, beneficio? }. Manda la plantilla del
 * piloto y responde el mensaje guardado como MessageDto (spec-08 D10). El gancho pasa por su bitácora (spec-55 E2).
 */
export const sendPilotoTemplate = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const input = toSendPilotoTemplateInput({ waId: req.params.waId, body: req.body ?? {} });
    const savedMessage = await sendPilotoTemplateFromPanel(input);
    return res.status(200).json(toMessageDto({ message: savedMessage }));
  } catch (err) {
    return next(err);
  }
};

/**
 * GET /api/piloto/citas?status=pendiente_confirmacion|pendiente_fecha (vacío = todas) → { items: DTO de cita, total }.
 * El `status` se lee con Zod; uno inválido → 400 (PilotoError).
 */
export const listRenewalAppointments = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const status = toAppointmentStatusFilter({ value: req.query.status });
    const items = await findRenewalAppointmentsForPanel({ status });
    return res.status(200).json({ items, total: items.length });
  } catch (err) {
    return next(err);
  }
};

/**
 * PATCH /api/piloto/citas/:id/status   body: { status } → la cita con su estado nuevo (DTO de cita). Llega al
 * errorHandler por `asyncHandler`: 400 si el id o el estado no son válidos, 404 si la cita no existe, 409 si no se
 * puede marcar "Renovado" (spec-55 E3a).
 */
export async function changeAppointmentStatusHandler(req: Request, res: Response) {
  const change = toAppointmentStatusChange({ params: req.params, body: req.body });
  return res.status(200).json(await changeAppointmentStatus(change));
}

/**
 * GET /api/piloto/citas/:id/renewal-quote?amount&termWeeks&disbursementDay → { weeklyPayment, firstPaymentDay }: la
 * cuota y el primer pago del crédito nuevo con la tasa de la cita (spec-55 E3b), los mismos que guardará la captura.
 * Llega al errorHandler por `asyncHandler`: 400 datos inválidos o desembolso en fin de semana, 404 la cita no existe.
 */
export async function renewalQuoteHandler(req: Request, res: Response) {
  const request = toRenewalQuoteRequest({ params: req.params, query: req.query });
  return res.status(200).json(await quoteRenewal(request));
}

/**
 * PATCH /api/piloto/citas/:id/date   body: { day: "YYYY-MM-DD" } (estricto) → cambia el día de la cita y le manda el
 * aviso con el día nuevo (spec-55 E3c). Responde la cita (DTO de cita) y `notice` (cómo le fue al aviso). Llega al
 * errorHandler por `asyncHandler`: 400 datos o día inválido, 404 la cita no existe, 409 cerrada o cambiada en medio.
 */
export async function rescheduleAppointmentHandler(req: Request, res: Response) {
  const request = toAppointmentDateChange({ params: req.params, body: req.body });
  const actor = panelActorOf({ authUser: req.authUser });
  const { appointment, notice } = await rescheduleRenewalAppointmentAndNotify({ ...request, actor, now: new Date() });
  return res.status(200).json({ ...appointment, notice });
}
