// Endpoint REST de "Recordatorios no enviados" de la Cartera (spec-50 E3): los recordatorios automáticos que no
// salieron un día, con su motivo. Handler delgado (§7): lee el día con su mapper (Zod), delega y responde el DTO. Un
// `PortfolioError` (400) o cualquier falla llega al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { toNotSentDay, toNotSentListDto } from "../mappers/paymentReminderLog.mapper.js";
import { readNotSentReminders } from "../services/paymentReminderLog.service.js";
import { todayInMexico } from "../utils/fecha.js";

/** GET /api/portfolio/reminders/not-sent?day=YYYY-MM-DD → los no enviados de ese día (sin `day`, los de hoy). */
export async function getNotSentRemindersHandler(req: Request, res: Response) {
  const day = toNotSentDay({ query: req.query, today: todayInMexico({ now: new Date() }) });
  const rows = await readNotSentReminders({ day });
  return res.status(200).json(toNotSentListDto({ day, rows }));
}
