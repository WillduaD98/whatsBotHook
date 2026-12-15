// Endpoints REST del catálogo de niveles en el panel 🔥 Piloto (spec-55 E1): listar, agregar, editar, subir la imagen
// y borrar. Handlers delgados (§7): leen `req` con su mapper (Zod), delegan y responden el DTO. Los `PilotoError`
// (400/404/409) y cualquier falla llegan al errorHandler por `asyncHandler`.
import type { Request, Response } from "express";
import {
  toLoyaltyLevelCreateBody,
  toLoyaltyLevelNumber,
  toLoyaltyLevelUpdateBody
} from "../mappers/loyaltyLevel.mapper.js";
import { toUploadedImage } from "../mappers/pilotoRequest.mapper.js";
import {
  createLoyaltyLevel,
  deleteLoyaltyLevel,
  listLoyaltyLevels,
  saveLoyaltyLevelImage,
  updateLoyaltyLevel
} from "../services/loyaltyLevel.service.js";

/** GET /api/piloto/niveles → { items: niveles del más bajo al más alto, cada uno con su imagen o `null` }. */
export async function listLoyaltyLevelsHandler(_req: Request, res: Response) {
  return res.status(200).json({ items: await listLoyaltyLevels() });
}

/** POST /api/piloto/niveles   body: { number, name, reward } → 201 con el nivel; si ya existe → 409. */
export async function createLoyaltyLevelHandler(req: Request, res: Response) {
  const body = toLoyaltyLevelCreateBody({ body: req.body });
  return res.status(201).json(await createLoyaltyLevel(body));
}

/** PATCH /api/piloto/niveles/:number   body: { name, reward } → el nivel; si no existe → 404. */
export async function updateLoyaltyLevelHandler(req: Request, res: Response) {
  const number = toLoyaltyLevelNumber({ params: req.params });
  const body = toLoyaltyLevelUpdateBody({ body: req.body });
  return res.status(200).json(await updateLoyaltyLevel({ number, ...body }));
}

/**
 * POST /api/piloto/niveles/:number/imagen (multipart: imagen) → el nivel con su imagen nueva. El middleware ya revisó
 * formato, tamaño y contenido real; aquí solo se exige que venga el archivo con un formato aceptado (si no → 400).
 */
export async function uploadLoyaltyLevelImageHandler(req: Request, res: Response) {
  const number = toLoyaltyLevelNumber({ params: req.params });
  const image = toUploadedImage({ file: req.file });
  return res.status(200).json(await saveLoyaltyLevelImage({ number, ...image }));
}

/** DELETE /api/piloto/niveles/:number → 204; si algún cliente lo tiene → 409; si no existe → 404. */
export async function deleteLoyaltyLevelHandler(req: Request, res: Response) {
  const number = toLoyaltyLevelNumber({ params: req.params });
  await deleteLoyaltyLevel({ number });
  return res.status(204).end();
}
