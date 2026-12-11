// Estados de cobertura (spec-10): alta y cambios desde el panel, con el tope de 9 activos y el registro de cambios.
// Lo común (404, alta, escritura condicional) vive en coverageArea.service; aquí solo lo del modelo de estados.
import { areaChangeRecords } from "../mappers/coverageChangeSummary.mapper.js";
import { CoverageState } from "../models/CoverageState.js";
import { ACTIVE_STATES_COUNTER_KEY } from "../shared/coverage.constants.js";
import type {
  ActiveSlotInput,
  AreaWriteByIdInput,
  CoverageAreaPatchInput,
  CoverageIdInput,
  CoverageStateCreateInput,
  CoverageStateLean
} from "../types/coverage.types.js";
import { applyCappedAreaPatch, createCoverageEntity, findByIdOrThrow, toAreaWriteFilter, toNameSet } from "./coverageArea.service.js";
import { recordCoverageChanges } from "./coverageChange.service.js";

/** Contador y error del tope de estados activos. */
const STATES_SLOT: ActiveSlotInput = { key: ACTIVE_STATES_COUNTER_KEY, capError: "TOPE_ESTADOS_ACTIVOS" };

/** El estado guardado; id inválido o inexistente → 404 "No encontramos ese estado." */
export function findCoverageStateOrThrow(input: CoverageIdInput): Promise<CoverageStateLean> {
  return findByIdOrThrow({
    id: input.id,
    find: () => CoverageState.findById(input.id).lean<CoverageStateLean>(),
    notFoundError: "ESTADO_NO_ENCONTRADO"
  });
}

/** Alta de un estado activo (cuenta para el tope; nombre repetido → 409) y su registro. */
export function createCoverageState(input: CoverageStateCreateInput): Promise<CoverageStateLean> {
  return createCoverageEntity({
    actor: input.actor,
    entity: "STATE",
    slot: STATES_SLOT,
    duplicateError: "ESTADO_REPETIDO",
    create: () => CoverageState.create({ ...toNameSet({ name: input.name }), active: true })
  });
}

/** Escribe un estado: solo si su `active` es el indicado (activar/desactivar condicional). */
function writeState(input: AreaWriteByIdInput): Promise<CoverageStateLean | null> {
  return CoverageState.findOneAndUpdate(toAreaWriteFilter(input), { $set: input.set }, { returnDocument: "after" }).lean<CoverageStateLean>();
}

/** Cambio de un estado (nombre y/o activo) y su registro. */
export async function updateCoverageState(input: CoverageAreaPatchInput): Promise<CoverageStateLean> {
  const previous = await findCoverageStateOrThrow({ id: input.id });
  const { updated, activeChanged } = await applyCappedAreaPatch({
    previous,
    patch: input.patch,
    slot: STATES_SLOT,
    write: (write) => writeState({ id: input.id, ...write }),
    duplicateError: "ESTADO_REPETIDO",
    notFoundError: "ESTADO_NO_ENCONTRADO"
  });
  await recordCoverageChanges({ records: areaChangeRecords({ actor: input.actor, entity: "STATE", previous, updated, activeChanged }) });
  return updated;
}
