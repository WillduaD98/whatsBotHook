// Acceso a datos del perfil de crédito del cliente (piloto de renovación): búsqueda por waId (sola o con su crédito
// del catálogo), si un waId está en el reporte (embudo, spec-14), si es cliente con crédito (spec-43) y carga de las
// columnas del piloto desde el CSV de créditos.
import { classifyPilotRows } from "../mappers/clienteCreditoCsv.mapper.js";
import { isClientConversation } from "../mappers/closedProspect.mapper.js";
import { ClienteCredito } from "../models/ClienteCredito.js";
import type { BulkWriteSummary } from "../types/bulkWrite.types.js";
import type { KnownClientInput } from "../types/closedProspect.types.js";
import type {
  ClienteCreditoInput,
  ClienteCreditoLean,
  ClienteCreditoLoadSummary,
  ClienteCreditoLookupInput,
  ClienteCreditoWaIdFilter,
  ClienteWithCredit,
  PilotRowsClassification,
  PilotRowsInput
} from "../types/clienteCredito.types.js";
import { runBulkWrite, toLoadSummary, toUpsertOperation } from "../utils/bulkWrite.js";
import { normalizeTo } from "../utils/normalize.js";
import { existsCreditForWaId, findCreditByNumber } from "./credit.service.js";

/** Filtro base por cliente: normaliza el waId para que "521…" y "52…" encuentren el mismo documento. */
function clienteWaIdFilter(input: ClienteCreditoLookupInput): ClienteCreditoWaIdFilter {
  return { waId: normalizeTo({ waId: input.waId.trim() }) };
}

/** Perfil activo del cliente (por su waId normalizado). */
export async function findClienteCreditoByWaId(input: ClienteCreditoLookupInput): Promise<ClienteCreditoLean | null> {
  return ClienteCredito.findOne({ ...clienteWaIdFilter(input), activo: true }).lean<ClienteCreditoLean>();
}

/**
 * Está en el reporte del Piloto, activo o no (spec-14: un cliente inactivo sigue siendo cliente y no entra al embudo,
 * WD 2026-12-07). Mismo filtro base que `findClienteCreditoByWaId`, sin el de `activo`.
 */
export async function existsClienteCredito(input: ClienteCreditoLookupInput): Promise<boolean> {
  const found = await ClienteCredito.exists(clienteWaIdFilter(input));
  return found !== null;
}

/**
 * Es cliente con crédito (spec-43): la conversación lo dice (verificado o a medio flujo de cliente o renovación), o su
 * teléfono está en el reporte del Piloto (la señal del embudo) o en el catálogo de créditos (la de la purga). Es la
 * única exclusión de cliente de la regla de prospectos cerrados: la usan la descarga de medios y E11b. Solo consulta
 * la BD si la conversación no basta.
 */
export async function isKnownClient(input: KnownClientInput): Promise<boolean> {
  const { waId, conversation } = input;
  if (isClientConversation(conversation)) return true;
  const [inPilot, withCredit] = await Promise.all([existsClienteCredito({ waId }), existsCreditForWaId({ waId })]);
  return inPilot || withCredit;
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
