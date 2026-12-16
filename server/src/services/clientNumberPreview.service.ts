// Vista previa del CSV con el formato nuevo (spec-56 E1a): lee de BD los créditos y las carteras que tocan los números
// del archivo y decide cada fila con la misma regla pura que usa la aplicación; de las filas de "mismo cliente" lee
// además el nombre y el WhatsApp guardados para la pista (spec-60). No escribe nada. Sin números ni datos personales en
// los logs (§22).
import { classifyClientNumberRows, toClientNumberPreview, toExistingNumbers } from "../mappers/clientNumber.mapper.js";
import { Credit } from "../models/Credit.js";
import { CreditPayment } from "../models/CreditPayment.js";
import { toSameClientCandidates } from "../mappers/sameClientConfirmation.mapper.js";
import type {
  ClientNumberPreview,
  ClientNumberPreviewInput,
  CreditsUploadInput,
  ExistingCreditNumbersLean,
  ExistingNumbers,
  ExistingPaymentNumbersLean,
  StoredCreditContactLean
} from "../types/clientNumber.types.js";
import type { CreditNumber } from "../types/creditNumber.types.js";
import type { CreditsCsvLoadInput } from "../types/creditsCsv.types.js";
import { normalizeCreditNumber } from "../utils/normalize.js";
import { readSettledCreditNumbers } from "./clientNumberTranslation.service.js";

/**
 * Lo guardado que importa para decidir: los créditos cuyo número de crédito es alguno de los números del archivo
 * (de cliente o de crédito), los que ya usan como número de cliente alguno de sus números de crédito, y las carteras
 * con alguno de esos números (una cartera sin su crédito también ocupa el número, spec-56 E1b R2). La usan la vista
 * previa y la aplicación (E1b), que recalcula contra la BD del momento. Las dos lecturas van en paralelo; después, si
 * hay créditos activos con número de cliente, cuáles ya están liquidados (para saber si son vigentes, spec-55 E3b).
 */
export async function readExistingNumbers(input: CreditsCsvLoadInput): Promise<ExistingNumbers> {
  const clientNumbers = input.rows.map((row) => normalizeCreditNumber({ text: row.numeroCliente ?? "" }));
  const creditNumbers = input.rows.map((row) => normalizeCreditNumber({ text: row.numeroCredito ?? "" }));
  const numbers = [...new Set([...clientNumbers, ...creditNumbers])].filter(Boolean);
  const [credits, payments] = await Promise.all([
    Credit.find(
      { $or: [{ numeroCredito: { $in: numbers } }, { numeroCliente: { $in: numbers } }] },
      { _id: 0, numeroCredito: 1, numeroCliente: 1, activo: 1 }
    ).lean<ExistingCreditNumbersLean[]>(),
    CreditPayment.find({ numeroCredito: { $in: numbers } }, { _id: 0, numeroCredito: 1 }).lean<ExistingPaymentNumbersLean[]>()
  ]);
  const activeWithClient = credits.filter((credit) => credit.activo && credit.numeroCliente).map((credit) => credit.numeroCredito);
  const settledNumbers = activeWithClient.length > 0 ? await readSettledCreditNumbers({ numbers: activeWithClient }) : new Set<CreditNumber>();
  return toExistingNumbers({ credits, payments, settledNumbers });
}

/**
 * El nombre y el WhatsApp guardados de los créditos de las filas "Para confirmar" (spec-60): solo esos, y solo para la
 * vista previa (C7). Sin filas así no lee nada.
 */
async function readStoredContacts(input: ClientNumberPreviewInput): Promise<StoredCreditContactLean[]> {
  const numbers = input.decisions.flatMap((decision) => (decision.kind === "CONFIRM" ? [decision.creditNumber] : []));
  if (numbers.length === 0) return [];
  return Credit.find({ numeroCredito: { $in: numbers } }, { _id: 0, numeroCredito: 1, nombre: 1, waId: 1 }).lean<
    StoredCreditContactLean[]
  >();
}

/**
 * Qué pasaría con cada fila si se aplicara ahora: cuántas cambian de número, son nuevas, se actualizan, se rechazan o
 * esperan la confirmación de "mismo cliente", y esas filas con su pista (spec-60, con su fila real del CSV).
 */
export async function previewClientNumberCsv(input: CreditsUploadInput): Promise<ClientNumberPreview> {
  const { prepared } = input;
  const existing = await readExistingNumbers({ rows: prepared.rows });
  const decisions = classifyClientNumberRows({ rows: prepared.rows, existing });
  const stored = await readStoredContacts({ decisions });
  return { ...toClientNumberPreview({ decisions }), filasPorConfirmar: toSameClientCandidates({ prepared, decisions, stored }) };
}
