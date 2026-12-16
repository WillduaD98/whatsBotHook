// Endpoints REST del catálogo de créditos del panel: carga por CSV (Credit + piloto ClienteCredito, respetando los
// teléfonos corregidos a mano, spec-41), vista previa del formato nuevo (spec-56) y listado paginado con búsqueda por número de crédito. Handlers delgados (§7):
// leen `req`, delegan y responden. No traducen errores (§9): las rutas van con `asyncHandler` y cualquier falla la
// responde el errorHandler como su 500 genérico, logueado sin datos del cliente (§22).
import type { Request, Response } from "express";
import { readNewFormatCsvFile } from "../mappers/clientNumber.mapper.js";
import { toCreditListDto, toCreditListInput } from "../mappers/credit.mapper.js";
import { adjustCsvSummary, readCreditsCsvFile } from "../mappers/creditsCsv.mapper.js";
import { readClientNumberConfirmations, toConfirmedRows } from "../mappers/sameClientConfirmation.mapper.js";
import { loadCreditsUpload } from "../services/clientNumberApply.service.js";
import { previewClientNumberCsv } from "../services/clientNumberPreview.service.js";
import { listCredits as findCreditPage } from "../services/credit.service.js";

/**
 * POST /api/credits/upload (multipart: file y, opcional, `confirmaciones`). Carga el catálogo de Credit y, en las
 * filas que traen columnas del piloto, también su ClienteCredito. Con "Número de cliente" (spec-56 E1b) primero cambia
 * de número los créditos que lo piden y asigna su número de cliente a las filas de "mismo cliente" que WD confirmó
 * (spec-60). 400 si falta el archivo, está vacío o le faltan encabezados obligatorios; el del formato anterior y el de
 * confirmaciones inválidas (`DATOS_INVALIDOS`) salen por el errorHandler.
 */
export async function uploadCredits(req: Request, res: Response) {
  const csv = readCreditsCsvFile({ file: req.file });
  if (!csv.ok) return res.status(400).json({ message: csv.message });
  const { prepared } = csv;
  const confirmed = toConfirmedRows({ prepared, confirmations: readClientNumberConfirmations({ body: req.body }) });
  return res.status(200).json(await loadCreditsUpload({ prepared, confirmed }));
}

/**
 * POST /api/credits/upload/preview (multipart: file), spec-56 E1a. Vista previa del CSV con el formato nuevo: cuántas
 * filas cambian de número, son nuevas, se actualizan, se rechazan (con su fila real y motivo) o esperan confirmar
 * "mismo cliente" (spec-60, con el nombre y el WhatsApp guardados y los del CSV). No escribe nada. 400
 * si falta el archivo, está vacío, le faltan encabezados o no trae "Número de cliente".
 */
export async function previewCreditsUpload(req: Request, res: Response) {
  const csv = readNewFormatCsvFile({ file: req.file });
  if (!csv.ok) return res.status(400).json({ message: csv.message });
  const { prepared } = csv;
  const preview = await previewClientNumberCsv({ prepared });
  const { originalRowIndexes, formatErrors } = prepared;
  return res.status(200).json(adjustCsvSummary({ summary: preview, originalRowIndexes, formatErrors }));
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
