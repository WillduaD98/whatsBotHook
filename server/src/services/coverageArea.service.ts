// Lo que comparten estados, ciudades y zonas (spec-10): búsqueda por id con 404, alta con su registro, nombre
// normalizado, nombre repetido → 409 y activar/desactivar CONDICIONAL con el contador del tope (correctitud del
// contador, Revisor): solo quien de verdad cambió el documento mueve el contador y registra el cambio; si no
// coincide, se devuelve la reserva.
import { isValidObjectId } from "mongoose";
import { CoverageError } from "../errors/CoverageErrores.js";
import { createdSummary } from "../mappers/coverageChangeSummary.mapper.js";
import type {
  AreaConditionalWriteInput,
  AreaWriteByIdInput,
  AreaWriteFilter,
  CappedAreaPatchInput,
  CappedAreaPatchOutcome,
  CoverageAreaLean,
  CoverageEntityCreateInput,
  CoverageFindByIdInput,
  CoverageNameInput,
  CoverageNameSet,
  DuplicateTranslationInput
} from "../types/coverage.types.js";
import { isDuplicateKeyError } from "../utils/mongoErrors.js";
import { stripAccents } from "../utils/normalize.js";
import { recordCoverageChanges } from "./coverageChange.service.js";
import { releaseActiveSlot, reserveActiveSlot } from "./coverageCounter.service.js";

/** Nombre y su llave normalizada (sin acentos, minúsculas, sin espacios a los lados) si el nombre cambia. */
export function toNameSet(input: CoverageNameInput): CoverageNameSet {
  const { name } = input;
  return name === undefined ? {} : { name, nameKey: stripAccents({ text: name }) };
}

/** Error de nombre repetido (índice único) → su `CoverageError` 409; cualquier otro error se relanza tal cual (§9). */
export function translateDuplicate(input: DuplicateTranslationInput): unknown {
  return isDuplicateKeyError({ error: input.error }) ? new CoverageError({ coverageCode: input.duplicateError }) : input.error;
}

/** El documento por id; un id con forma inválida o inexistente → 404 con su texto, sin tocar la BD si la forma no sirve. */
export async function findByIdOrThrow<TLean>(input: CoverageFindByIdInput<TLean>): Promise<TLean> {
  const found = isValidObjectId(input.id) ? await input.find() : null;
  if (!found) throw new CoverageError({ coverageCode: input.notFoundError });
  return found;
}

/** Filtro de la escritura: por id y, si es condicional, por el `active` que debe tener (activar/desactivar). */
export function toAreaWriteFilter(input: AreaWriteByIdInput): AreaWriteFilter {
  return input.onlyIfActive === undefined ? { _id: input.id } : { _id: input.id, active: input.onlyIfActive };
}

/**
 * Alta de un estado, una ciudad o una zona: reserva su lugar si cuenta para el tope (409 si está lleno), lo crea (409
 * si el nombre se repite; entonces se devuelve el lugar) y registra el alta.
 */
export async function createCoverageEntity<TLean extends CoverageAreaLean>(input: CoverageEntityCreateInput<TLean>): Promise<TLean> {
  const { slot } = input;
  if (slot) await reserveActiveSlot(slot);
  let created: TLean;
  try {
    created = await input.create();
  } catch (error) {
    if (slot) await releaseActiveSlot(slot);
    throw translateDuplicate({ error, duplicateError: input.duplicateError });
  }
  const summary = createdSummary({ entity: input.entity, name: created.name });
  await recordCoverageChanges({ records: [{ actor: input.actor, action: "CREATE", entity: input.entity, entityId: created._id, summary }] });
  return created;
}

/** Escritura que puede chocar con el nombre repetido; devuelve `null` si el filtro no encontró el documento. */
async function writeOrThrow<TLean extends CoverageAreaLean>(input: AreaConditionalWriteInput<TLean>): Promise<TLean | null> {
  try {
    const set = { ...toNameSet({ name: input.patch.name }), ...(input.active !== undefined ? { active: input.active } : {}) };
    return await input.write({ onlyIfActive: input.onlyIfActive, set });
  } catch (error) {
    throw translateDuplicate({ error, duplicateError: input.duplicateError });
  }
}

/** Escritura sin condición de `active` (solo el nombre, o nada): no cambia el activo; no encontrado → 404. */
async function plainWrite<TLean extends CoverageAreaLean>(input: CappedAreaPatchInput<TLean>): Promise<CappedAreaPatchOutcome<TLean>> {
  const updated = await writeOrThrow({ ...input, onlyIfActive: undefined });
  if (!updated) throw new CoverageError({ coverageCode: input.notFoundError });
  return { updated, activeChanged: false };
}

/** Activar: reserva un lugar, activa solo si estaba inactivo; si otro lo activó primero, devuelve el lugar. */
async function activate<TLean extends CoverageAreaLean>(input: CappedAreaPatchInput<TLean>): Promise<CappedAreaPatchOutcome<TLean>> {
  await reserveActiveSlot(input.slot);
  let activated: TLean | null;
  try {
    activated = await writeOrThrow({ ...input, onlyIfActive: false, active: true });
  } catch (error) {
    await releaseActiveSlot(input.slot);
    throw error;
  }
  if (activated) return { updated: activated, activeChanged: true };
  await releaseActiveSlot(input.slot);
  return plainWrite(input);
}

/** Desactivar: solo si estaba activo; solo entonces devuelve el lugar (dos desactivaciones no restan dos veces). */
async function deactivate<TLean extends CoverageAreaLean>(input: CappedAreaPatchInput<TLean>): Promise<CappedAreaPatchOutcome<TLean>> {
  const deactivated = await writeOrThrow({ ...input, onlyIfActive: true, active: false });
  if (!deactivated) return plainWrite(input);
  await releaseActiveSlot(input.slot);
  return { updated: deactivated, activeChanged: true };
}

/**
 * Aplica el cambio de un estado o una ciudad: nombre y/o activo. Activar cuenta para el tope (409 si está lleno);
 * desactivar devuelve el lugar; pedir el valor que ya tiene no mueve el contador ni se registra.
 */
export async function applyCappedAreaPatch<TLean extends CoverageAreaLean>(
  input: CappedAreaPatchInput<TLean>
): Promise<CappedAreaPatchOutcome<TLean>> {
  const { previous, patch } = input;
  if (patch.active === true && !previous.active) return activate(input);
  if (patch.active === false && previous.active) return deactivate(input);
  return plainWrite(input);
}
