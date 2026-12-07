// Acceso a datos del perfil de crédito del cliente (piloto de renovación): búsqueda por waId (sola o con su crédito
// del catálogo) y carga de las columnas del piloto desde el CSV de créditos.
import { classifyPilotRows } from "../mappers/clienteCreditoCsv.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import type { BulkWriteSummary } from "../shared/bulkWrite.types.js";
import type {
  ClienteCreditoInput,
  ClienteCreditoLean,
  ClienteCreditoLoadSummary,
  ClienteCreditoLookupInput,
  ClienteWithCredit,
  PilotRowsClassification,
  PilotRowsInput
} from "../types/clienteCredito.types.js";
import { runBulkWrite, toLoadSummary, toUpsertOperation } from "../utils/bulkWrite.js";
import { normalizeTo } from "../utils/normalize.js";
import { findCreditByNumber } from "./credit.service.js";

/** Perfil activo del cliente; normaliza el waId para que "521…" y "52…" encuentren el mismo documento. */
export async function findClienteCreditoByWaId(input: ClienteCreditoLookupInput): Promise<ClienteCreditoLean | null> {
  return ClienteCredito.findOne({ waId: normalizeTo(input.waId.trim()), activo: true }).lean<ClienteCreditoLean>();
}

/**
 * Perfil del piloto + su Credit (nombre, CLABE, referencia). `credit` es `null` si no hay perfil o si su número de
 * crédito no existe en Créditos; quien llama decide qué hacer en cada caso.
 */
export async function findClienteWithCredit(input: ClienteCreditoLookupInput): Promise<ClienteWithCredit> {
  const cliente = await findClienteCreditoByWaId(input);
  const credit = cliente ? await findCreditByNumber({ numeroCredito: cliente.numeroCredito }) : null;
  return { cliente, credit };
}

/** Upsert por waId: crea el perfil o actualiza solo los campos que vinieron en el CSV. */
function toProfileUpsert(input: ClienteCreditoInput) {
  const { waId, ...fields } = input;
  return toUpsertOperation({ filter: { waId }, fields });
}

/** Escribe los perfiles válidos de una vez. */
async function writeProfiles(input: PilotRowsClassification): Promise<BulkWriteSummary> {
  const operations = input.profiles.map((profile) => toProfileUpsert(profile));
  return runBulkWrite({
    write: () => ClienteCredito.bulkWrite(operations, { ordered: false }),
    rowIndexByOperation: input.rowIndexByOperation
  });
}

/**
 * Carga las columnas del piloto del CSV de créditos; las filas sin datos del piloto se ignoran. Las filas inválidas
 * y las que BD rechaza no detienen la carga: se reportan en `errores` con su fila.
 */
export async function loadClientesCreditoFromCsv(input: PilotRowsInput): Promise<ClienteCreditoLoadSummary> {
  const classification = classifyPilotRows(input);
  const written = classification.profiles.length > 0 ? await writeProfiles(classification) : undefined;
  return toLoadSummary({ received: classification.received, rejected: classification.errores, written });
}
