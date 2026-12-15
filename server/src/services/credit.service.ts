// Acceso a datos del catálogo de créditos (`Credit`): búsqueda de un crédito activo (también solo si es del WhatsApp
// que escribe, spec-48), carga masiva desde el CSV (con su pago que toca, spec-18), listado paginado del panel, el
// crédito de varios teléfonos a la vez (spec-16), si un teléfono tiene crédito (spec-43) y el número de cliente de
// varios créditos a la vez (spec-56 E1c).
import { classifyCreditRows, toCreditContactsByWaId, toCreditSearchFilter } from "../mappers/credit.mapper.js";
import { Credit } from "../models/Credit.js";
import type { BulkWriteSummary } from "../types/bulkWrite.types.js";
import type {
  CreditClientNumberLean,
  CreditClientNumbersInput,
  CreditContact,
  CreditContactRow,
  CreditContactsInput,
  CreditLean,
  CreditListInput,
  CreditListResult,
  CreditForPhoneInput,
  CreditRowsClassification,
  FindCreditByNumberInput,
  CreditCatalogLoadResult,
  UpsertCreditsInput
} from "../types/credit.types.js";
import type { ClientNumber, CreditNumber } from "../types/creditNumber.types.js";
import { runBulkWrite, toLoadSummary, toUpsertOperation } from "../utils/bulkWrite.js";
import type { WaId, WaIdInput } from "../types/whatsapp.types.js";
import { normalizeCreditNumber, normalizeTo, waIdVariants } from "../utils/normalize.js";
import { buildCreditNamePipeline } from "./creditNamePipeline.js";
import { writeCsvPayments } from "./creditPayment.service.js";

/** Crédito activo por su número (se compara solo en dígitos). `null` si el número no trae dígitos o no existe. */
export async function findCreditByNumber(input: FindCreditByNumberInput): Promise<CreditLean | null> {
  const numeroCredito = normalizeCreditNumber({ text: input.numeroCredito });
  if (!numeroCredito) return null;
  return Credit.findOne({ numeroCredito, activo: true }).lean<CreditLean>();
}

/**
 * Crédito activo por su número solo si está registrado al mismo WhatsApp que escribe (spec-48; el 52 y el 521 cuentan
 * igual, `waIdVariants`). `null` si el número no existe o es de otro teléfono: el llamador no distingue los dos casos.
 */
export async function findCreditForPhone(input: CreditForPhoneInput): Promise<CreditLean | null> {
  const numeroCredito = normalizeCreditNumber({ text: input.numeroCredito });
  if (!numeroCredito) return null;
  const waId = { $in: waIdVariants({ waId: input.waId }) };
  return Credit.findOne({ numeroCredito, activo: true, waId }).lean<CreditLean>();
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
 * Carga el catálogo: crea o actualiza cada crédito por su número y, si la fila trae fecha y monto, su pago que toca
 * (spec-18, "el CSV manda") con su avance (spec-42). Las filas inválidas y las que BD rechaza no detienen la carga; se
 * reportan en `errores` con su índice en `input.rows`. También cuenta los créditos que conservaron su pago (spec-41) o
 * su avance (spec-42).
 */
export async function upsertCredits(input: UpsertCreditsInput): Promise<CreditCatalogLoadResult> {
  const classification = classifyCreditRows(input);
  const written = classification.fields.length > 0 ? await writeCredits(classification) : undefined;
  const payments =
    classification.payments.length > 0
      ? await writeCsvPayments({ payments: classification.payments })
      : { errores: [], keptCoveredPayments: 0, keptProgress: 0 };
  const summary = toLoadSummary({ received: input.rows.length, rejected: [...classification.errores, ...payments.errores], written });
  return { ...summary, keptCoveredPayments: payments.keptCoveredPayments, keptProgress: payments.keptProgress };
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

/**
 * Tiene algún crédito en el catálogo con ese teléfono, en cualquiera de sus formas (52 o 521): la misma señal de
 * cliente que protege a un teléfono de la purga de prospectos, para uno solo (spec-43).
 */
export async function existsCreditForWaId(input: WaIdInput): Promise<boolean> {
  const found = await Credit.exists({ waId: { $in: waIdVariants(input) } });
  return found !== null;
}

/**
 * El crédito para mostrar (nombre y número) de cada teléfono de una lista, en UNA sola consulta (spec-16). Los
 * teléfonos se normalizan antes ("521…" → "52…"); sin teléfonos no se consulta. Para buscar uno: `creditContactOf`.
 */
export async function readCreditNamesByWaId(input: CreditContactsInput): Promise<ReadonlyMap<WaId, CreditContact>> {
  const waIds = [...new Set(input.waIds.map((waId) => normalizeTo({ waId })))];
  if (waIds.length === 0) return new Map();
  const rows = await Credit.aggregate<CreditContactRow>(buildCreditNamePipeline({ waIds }));
  return toCreditContactsByWaId({ rows });
}

/**
 * El número de cliente de cada crédito activo de una lista (spec-56 E1c; `null` si no tiene), en UNA sola consulta;
 * sin números no se consulta. Lo usa la lista de comprobantes para su crédito ligado.
 */
export async function readClientNumbersByCreditNumber(
  input: CreditClientNumbersInput
): Promise<ReadonlyMap<CreditNumber, ClientNumber | null>> {
  if (input.numerosCredito.length === 0) return new Map();
  const credits = await Credit.find(
    { numeroCredito: { $in: [...input.numerosCredito] }, activo: true },
    { _id: 0, numeroCredito: 1, numeroCliente: 1 }
  ).lean<CreditClientNumberLean[]>();
  return new Map(credits.map((credit) => [credit.numeroCredito, credit.numeroCliente ?? null]));
}
