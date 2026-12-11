// Ciudades de cobertura (spec-10): alta dentro de un estado y cambios desde el panel, con el tope de 9 ciudades
// activas por estado y el registro de cambios. No cambian de estado (el PATCH no acepta `stateId`). Lo común vive en
// coverageArea.service; aquí solo lo del modelo de ciudades.
import { areaChangeRecords } from "../mappers/coverageChangeSummary.mapper.js";
import { CoverageCity } from "../models/CoverageCity.js";
import type {
  ActiveSlotInput,
  AreaWriteByIdInput,
  CoverageAreaPatchInput,
  CoverageCityCreateInput,
  CoverageCityLean,
  CoverageIdInput
} from "../types/coverage.types.js";
import { applyCappedAreaPatch, createCoverageEntity, findByIdOrThrow, toAreaWriteFilter, toNameSet } from "./coverageArea.service.js";
import { recordCoverageChanges } from "./coverageChange.service.js";
import { activeCitiesCounterKey } from "./coverageCounter.service.js";
import { findCoverageStateOrThrow } from "./coverageState.service.js";

/** Contador y error del tope de ciudades activas de un estado. */
function citiesSlot(input: CoverageIdInput): ActiveSlotInput {
  return { key: activeCitiesCounterKey({ id: input.id }), capError: "TOPE_CIUDADES_ACTIVAS" };
}

/** La ciudad guardada; id inválido o inexistente → 404 "No encontramos esa ciudad." */
export function findCoverageCityOrThrow(input: CoverageIdInput): Promise<CoverageCityLean> {
  return findByIdOrThrow({
    id: input.id,
    find: () => CoverageCity.findById(input.id).lean<CoverageCityLean>(),
    notFoundError: "CIUDAD_NO_ENCONTRADA"
  });
}

/**
 * Alta de una ciudad activa en su estado (404 si el estado no existe; se permite aunque esté inactivo, WD): cuenta
 * para el tope de su estado; nombre repetido en ese estado → 409; se registra.
 */
export async function createCoverageCity(input: CoverageCityCreateInput): Promise<CoverageCityLean> {
  const state = await findCoverageStateOrThrow({ id: input.stateId });
  return createCoverageEntity({
    actor: input.actor,
    entity: "CITY",
    slot: citiesSlot({ id: state._id.toString() }),
    duplicateError: "CIUDAD_REPETIDA",
    create: () => CoverageCity.create({ stateId: state._id, ...toNameSet({ name: input.name }), active: true })
  });
}

/** Escribe una ciudad: solo si su `active` es el indicado (activar/desactivar condicional). */
function writeCity(input: AreaWriteByIdInput): Promise<CoverageCityLean | null> {
  return CoverageCity.findOneAndUpdate(toAreaWriteFilter(input), { $set: input.set }, { returnDocument: "after" }).lean<CoverageCityLean>();
}

/** Cambio de una ciudad (nombre y/o activo) y su registro. */
export async function updateCoverageCity(input: CoverageAreaPatchInput): Promise<CoverageCityLean> {
  const previous = await findCoverageCityOrThrow({ id: input.id });
  const { updated, activeChanged } = await applyCappedAreaPatch({
    previous,
    patch: input.patch,
    slot: citiesSlot({ id: previous.stateId.toString() }),
    write: (write) => writeCity({ id: input.id, ...write }),
    duplicateError: "CIUDAD_REPETIDA",
    notFoundError: "CIUDAD_NO_ENCONTRADA"
  });
  await recordCoverageChanges({ records: areaChangeRecords({ actor: input.actor, entity: "CITY", previous, updated, activeChanged }) });
  return updated;
}
