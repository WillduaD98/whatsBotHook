// Endpoints REST del catálogo de créditos del panel: carga por CSV (Credit + piloto ClienteCredito) y listado
// paginado con búsqueda por número de crédito. Handlers delgados (§7): leen `req`, delegan y responden.
import type { Request, Response } from 'express';
import { toCreditListDto, toCreditListInput } from '../mappers/credit.mapper.js';
import { readCreditsCsv, toCreditsCsvUploadSummary } from '../mappers/creditsCsv.mapper.js';
import { loadClientesCreditoFromCsv } from '../services/clienteCredito.service.js';
import { listCredits as findCreditPage, upsertCredits } from '../services/credit.service.js';
import { createLogger } from '../utils/logger.js';
import { toSafeErrorFields } from '../utils/safeError.js';

const log = createLogger('credits');

/**
 * POST /api/credits/upload (multipart: file). Carga el catálogo de Credit y, en las filas que traen columnas del
 * piloto, también su ClienteCredito. 400 si falta el archivo, está vacío o le faltan encabezados obligatorios.
 */
export const uploadCredits = async (req: Request, res: Response) => {
    try {
        const file = req.file;
        if (!file || !Buffer.isBuffer(file.buffer)) {
            return res.status(400).json({ message: 'file is required' });
        }

        const csv = readCreditsCsv({ text: file.buffer.toString('utf8') });
        if (!csv.ok) {
            return res.status(400).json({ message: csv.message });
        }

        // Escriben en colecciones distintas y no dependen una de la otra.
        const { rows } = csv.prepared;
        const [credits, piloto] = await Promise.all([upsertCredits({ rows }), loadClientesCreditoFromCsv({ rows })]);
        return res.status(200).json(toCreditsCsvUploadSummary({ prepared: csv.prepared, credits, piloto }));
    } catch (error) {
        log.error('Error uploading credits CSV', { error: toSafeErrorFields(error) });
        return res.status(500).json({ message: 'Error uploading credits CSV' });
    }
};

/**
 * GET /api/credits?page=1&pageSize=20&numeroCredito=123 (o `q=`). Listado paginado (más recientes primero) con
 * búsqueda por número de crédito; responde el DTO (`id`, sin campos internos).
 */
export const listCredits = async (req: Request, res: Response) => {
    try {
        const input = toCreditListInput({
            page: req.query.page,
            pageSize: req.query.pageSize,
            search: req.query.numeroCredito ?? req.query.q
        });
        const page = await findCreditPage(input);
        return res.status(200).json(toCreditListDto(page));
    } catch (error) {
        log.error('Error listing credits', { error: toSafeErrorFields(error) });
        return res.status(500).json({ message: 'Error listing credits' });
    }
};
