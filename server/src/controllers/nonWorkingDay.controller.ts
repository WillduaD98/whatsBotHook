// Endpoints REST de "Días inhábiles" de la Cartera (spec-50 E1): la lista del año, agregar un día y quitarlo. Handlers
// delgados (§7): leen `req` con su mapper (Zod), toman el actor del token, delegan y responden la lista del año. Los
// `PortfolioError` (400) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { toNonWorkingDay, toNonWorkingDaysYear } from "../mappers/nonWorkingDay.mapper.js";
import { changeNonWorkingDay, readNonWorkingDays } from "../services/nonWorkingDay.service.js";
import { todayInMexico, yearOfDayInMexico } from "../utils/fecha.js";

/** GET /api/portfolio/non-working-days?year=YYYY → los días inhábiles del año (sin `year`, el de hoy). */
export async function getNonWorkingDaysHandler(req: Request, res: Response) {
  const now = new Date();
  const currentYear = yearOfDayInMexico({ day: todayInMexico({ now }) });
  const year = toNonWorkingDaysYear({ query: req.query, currentYear });
  return res.status(200).json(await readNonWorkingDays({ year, now }));
}

/** POST /api/portfolio/non-working-days   body: { day } → la lista del año del día, ya con el día agregado. */
export async function addNonWorkingDayHandler(req: Request, res: Response) {
  const day = toNonWorkingDay({ value: req.body });
  const by = panelActorOf({ authUser: req.authUser });
  return res.status(200).json(await changeNonWorkingDay({ action: "ADD", day, by, now: new Date() }));
}

/** DELETE /api/portfolio/non-working-days/:day → la lista del año del día, ya sin él. */
export async function removeNonWorkingDayHandler(req: Request, res: Response) {
  const day = toNonWorkingDay({ value: req.params });
  const by = panelActorOf({ authUser: req.authUser });
  return res.status(200).json(await changeNonWorkingDay({ action: "REMOVE", day, by, now: new Date() }));
}
