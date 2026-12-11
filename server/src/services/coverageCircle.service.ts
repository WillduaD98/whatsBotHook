// Zonas (círculos) de cobertura (spec-10): alta dentro de una ciudad y cambios desde el panel (mover, agrandar, cambiar
// tipo, activar/desactivar), con el registro de cambios. Sin tope. No cambian de ciudad (el PATCH no acepta `cityId`).
// Lo común (404, alta) vive en coverageArea.service.
import { CoverageError } from "../errors/CoverageErrores.js";
import { circleChangeRecords } from "../mappers/coverageChangeSummary.mapper.js";
import { CoverageCircle } from "../models/CoverageCircle.js";
import type {
  CoverageCircleCreateInput,
  CoverageCircleLean,
  CoverageCirclePatchInput,
  CoverageIdInput
} from "../types/coverage.types.js";
import { withoutUndefined } from "../utils/definedFields.js";
import { createCoverageEntity, findByIdOrThrow, toNameSet, translateDuplicate } from "./coverageArea.service.js";
import { recordCoverageChanges } from "./coverageChange.service.js";
import { findCoverageCityOrThrow } from "./coverageCity.service.js";

/** La zona guardada; id inválido o inexistente → 404 "No encontramos esa zona." */
function findCoverageCircleOrThrow(input: CoverageIdInput): Promise<CoverageCircleLean> {
  return findByIdOrThrow({
    id: input.id,
    find: () => CoverageCircle.findById(input.id).lean<CoverageCircleLean>(),
    notFoundError: "ZONA_NO_ENCONTRADA"
  });
}

/**
 * Alta de una zona activa en su ciudad (404 si la ciudad no existe; se permite aunque esté inactiva, WD). El nombre
 * repetido en esa ciudad → 409. Se registra.
 */
export async function createCoverageCircle(input: CoverageCircleCreateInput): Promise<CoverageCircleLean> {
  const city = await findCoverageCityOrThrow({ id: input.cityId });
  const { name, ...fields } = input.fields;
  return createCoverageEntity({
    actor: input.actor,
    entity: "CIRCLE",
    duplicateError: "ZONA_REPETIDA",
    create: () => CoverageCircle.create(withoutUndefined({ fields: { cityId: city._id, ...fields, ...toNameSet({ name }), active: true } }))
  });
}

/** Cambio de una zona (cualquiera de sus campos y/o activo) y su registro; nombre repetido en la ciudad → 409. */
export async function updateCoverageCircle(input: CoverageCirclePatchInput): Promise<CoverageCircleLean> {
  const previous = await findCoverageCircleOrThrow({ id: input.id });
  const { name, ...fields } = input.patch;
  let updated: CoverageCircleLean | null;
  try {
    updated = await CoverageCircle.findOneAndUpdate(
      { _id: input.id },
      { $set: { ...fields, ...toNameSet({ name }) } },
      { returnDocument: "after" }
    ).lean<CoverageCircleLean>();
  } catch (error) {
    throw translateDuplicate({ error, duplicateError: "ZONA_REPETIDA" });
  }
  if (!updated) throw new CoverageError({ coverageCode: "ZONA_NO_ENCONTRADA" });
  await recordCoverageChanges({ records: circleChangeRecords({ actor: input.actor, previous, updated }) });
  return updated;
}
