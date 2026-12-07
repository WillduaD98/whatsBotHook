// Acceso a datos del catálogo de créditos (`Credit`): búsqueda de un crédito activo, carga masiva desde el CSV y
// listado paginado del panel.
import { classifyCreditRows, toCreditSearchFilter } from "../mappers/credit.mapper.js";
import { Credit } from "../models/Credit.js";
import type { BulkWriteSummary } from "../shared/bulkWrite.types.js";
import type {
  CreditLean,
  CreditListInput,
  CreditListResult,
  CreditRowsClassification,
  FindCreditByNumberInput,
  UpsertCreditsInput,
  UpsertCreditsResult
} from "../types/credit.types.js";
import { runBulkWrite, toLoadSummary, toUpsertOperation } from "../utils/bulkWrite.js";
import { normalizeCreditNumber } from "../utils/normalize.js";

/** Crédito activo por su número (se compara solo en dígitos). `null` si el número no trae dígitos o no existe. */
export async function findCreditByNumber(input: FindCreditByNumberInput): Promise<CreditLean | null> {
  const numeroCredito = normalizeCreditNumber({ text: input.numeroCredito });
  if (!numeroCredito) return null;
  return Credit.findOne({ numeroCredito, activo: true }).lean<CreditLean>();
}

/** Escribe las filas válidas de una vez: crea o actualiza cada crédito por su número. */
async function writeCredits(input: CreditRowsClassification): Promise<BulkWriteSummary> {
  const operations = input.fields.map((fields) => toUpsertOperation({ filter: { numeroCredito: fields.numeroCredito }, fields }));
  return runBulkWrite({
    write: () => Credit.bulkWrite(operations, { ordered: false }),
    rowIndexByOperation: input.rowIndexByOperation
  });
}

/**
 * Carga el catálogo: crea o actualiza cada crédito por su número. Las filas inválidas y las que BD rechaza no
 * detienen la carga; se reportan en `errores` con su índice en `input.rows`.
 */
export async function upsertCredits(input: UpsertCreditsInput): Promise<UpsertCreditsResult> {
  const classification = classifyCreditRows(input);
  const written = classification.fields.length > 0 ? await writeCredits(classification) : undefined;
  return toLoadSummary({ received: input.rows.length, rejected: classification.errores, written });
}

/** Página de créditos (más recientes primero) y el total de coincidencias; ambos con el mismo filtro. */
export async function listCredits(input: CreditListInput): Promise<CreditListResult> {
  const filter = toCreditSearchFilter({ text: input.search });
  const [items, total] = await Promise.all([
    Credit.find(filter)
      .sort({ createdAt: -1 })
      .skip((input.page - 1) * input.pageSize)
      .limit(input.pageSize)
      .lean<CreditLean[]>(),
    Credit.countDocuments(filter)
  ]);
  return { items, total, page: input.page, pageSize: input.pageSize };
}
