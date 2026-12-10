// Endpoints REST del catálogo de créditos del panel: carga por CSV (Credit + piloto ClienteCredito, respetando los
// teléfonos corregidos a mano, spec-41) y listado paginado con búsqueda por número de crédito. Handlers delgados (§7):
// leen `req`, delegan y responden. No traducen errores (§9): las rutas van con `asyncHandler` y cualquier falla la
// responde el errorHandler como su 500 genérico, logueado sin datos del cliente (§22).
import type { Request, Response } from "express";
import { toCreditListDto, toCreditListInput } from "../mappers/credit.mapper.js";
import { readCreditsCsv, toCreditsCsvUploadSummary } from "../mappers/creditsCsv.mapper.js";
import { listCredits as findCreditPage } from "../services/credit.service.js";
import { loadCreditsCsv } from "../services/creditsCsvLoad.service.js";

/**
 * POST /api/credits/upload (multipart: file). Carga el catálogo de Credit y, en las filas que traen columnas del
 * piloto, también su ClienteCredito. 400 si falta el archivo, está vacío o le faltan encabezados obligatorios.
 */
export async function uploadCredits(req: Request, res: Response) {
  const file = req.file;
  if (!file || !Buffer.isBuffer(file.buffer)) return res.status(400).json({ message: "file is required" });
  const csv = readCreditsCsv({ text: file.buffer.toString("utf8") });
  if (!csv.ok) return res.status(400).json({ message: csv.message });
  const loaded = await loadCreditsCsv({ rows: csv.prepared.rows });
  return res.status(200).json(toCreditsCsvUploadSummary({ ...loaded, prepared: csv.prepared }));
}

/**
 * GET /api/credits?page=1&pageSize=20&numeroCredito=123 (o `q=`). Listado paginado (más recientes primero) con
 * búsqueda por número de crédito; responde el DTO (`id`, sin campos internos).
 */
export async function listCredits(req: Request, res: Response) {
  const input = toCreditListInput({
    page: req.query.page,
    pageSize: req.query.pageSize,
    search: req.query.numeroCredito ?? req.query.q
  });
  return res.status(200).json(toCreditListDto(await findCreditPage(input)));
}
