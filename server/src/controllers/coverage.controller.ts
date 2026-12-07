// Endpoints REST de la cobertura configurable del panel (spec-10): árbol, altas y cambios de estado, ciudad y zona, y
// el registro de cambios. Handlers delgados (§7): leen `req` con su mapper (Zod), delegan al service y responden el
// DTO. Los `CoverageError` (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import { toCoverageChangeDto, toCoverageCircleDto, toCoverageCityDto, toCoverageStateDto, toCoverageTreeDto } from "../mappers/coverageDto.mapper.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import {
  toCoverageAreaCreateBody,
  toCoverageAreaPatchBody,
  toCoverageCircleCreateBody,
  toCoverageCirclePatchBody
} from "../mappers/coverageRequest.mapper.js";
import { listCoverageChanges } from "../services/coverageChange.service.js";
import { createCoverageCircle, updateCoverageCircle } from "../services/coverageCircle.service.js";
import { createCoverageCity, updateCoverageCity } from "../services/coverageCity.service.js";
import { createCoverageState, updateCoverageState } from "../services/coverageState.service.js";
import { listCoverage } from "../services/coverageTree.service.js";

/** GET /api/coverage: estados → ciudades → zonas, activos e inactivos. */
export async function getCoverageHandler(_req: Request, res: Response) {
  return res.status(200).json(toCoverageTreeDto(await listCoverage()));
}

/** POST /api/coverage/states   body: { name } → 201. */
export async function createCoverageStateHandler(req: Request, res: Response) {
  const body = toCoverageAreaCreateBody({ body: req.body });
  const state = await createCoverageState({ ...body, actor: panelActorOf({ authUser: req.authUser }) });
  return res.status(201).json(toCoverageStateDto({ state }));
}

/** PATCH /api/coverage/states/:id   body: { name?, active? }. */
export async function updateCoverageStateHandler(req: Request, res: Response) {
  const patch = toCoverageAreaPatchBody({ body: req.body });
  const state = await updateCoverageState({ id: req.params.id ?? "", patch, actor: panelActorOf({ authUser: req.authUser }) });
  return res.status(200).json(toCoverageStateDto({ state }));
}

/** POST /api/coverage/states/:stateId/cities   body: { name } → 201. */
export async function createCoverageCityHandler(req: Request, res: Response) {
  const body = toCoverageAreaCreateBody({ body: req.body });
  const city = await createCoverageCity({ ...body, stateId: req.params.stateId ?? "", actor: panelActorOf({ authUser: req.authUser }) });
  return res.status(201).json(toCoverageCityDto({ city }));
}

/** PATCH /api/coverage/cities/:id   body: { name?, active? }. */
export async function updateCoverageCityHandler(req: Request, res: Response) {
  const patch = toCoverageAreaPatchBody({ body: req.body });
  const city = await updateCoverageCity({ id: req.params.id ?? "", patch, actor: panelActorOf({ authUser: req.authUser }) });
  return res.status(200).json(toCoverageCityDto({ city }));
}

/** POST /api/coverage/cities/:cityId/circles   body: { name, kind, center, radiusMeters, googlePlaceId? } → 201. */
export async function createCoverageCircleHandler(req: Request, res: Response) {
  const fields = toCoverageCircleCreateBody({ body: req.body });
  const circle = await createCoverageCircle({ cityId: req.params.cityId ?? "", fields, actor: panelActorOf({ authUser: req.authUser }) });
  return res.status(201).json(toCoverageCircleDto({ circle }));
}

/** PATCH /api/coverage/circles/:id   body: cualquiera de los campos de la zona y/o active. */
export async function updateCoverageCircleHandler(req: Request, res: Response) {
  const patch = toCoverageCirclePatchBody({ body: req.body });
  const circle = await updateCoverageCircle({ id: req.params.id ?? "", patch, actor: panelActorOf({ authUser: req.authUser }) });
  return res.status(200).json(toCoverageCircleDto({ circle }));
}

/** GET /api/coverage/changes: los últimos 200 cambios, del más nuevo al más viejo. */
export async function listCoverageChangesHandler(_req: Request, res: Response) {
  const changes = await listCoverageChanges();
  return res.status(200).json(changes.map((change) => toCoverageChangeDto({ change })));
}
