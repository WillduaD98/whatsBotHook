// Tope de 9 estados activos y 9 ciudades activas por estado, atómico (spec-10, decisión 1 de WD, opción A): antes de
// activar se reserva un lugar con un `$inc` condicional de Mongo; al desactivar (o si la escritura falla) se devuelve.
// Sirve con varias instancias del servidor. Deuda chica: si el proceso cae entre reservar y escribir, el contador
// queda 1 arriba (se corrige recontando con `countDocuments`).
import { CoverageError } from "../errors/CoverageErrores.js";
import { CoverageCounter } from "../models/CoverageCounter.js";
import { ACTIVE_CITIES_COUNTER_PREFIX } from "../shared/coverage.constants.js";
import { MAX_ACTIVE_COVERAGE_CITIES_PER_STATE, MAX_ACTIVE_COVERAGE_STATES } from "../shared/limits.constants.js";
import type {
  ActiveSlotInput,
  CounterKeyInput,
  CoverageCounterKey,
  CoverageCounterLean,
  CoverageIdInput
} from "../types/coverage.types.js";

/** Llave del contador de ciudades activas de un estado. */
export function activeCitiesCounterKey(input: CoverageIdInput): CoverageCounterKey {
  return `${ACTIVE_CITIES_COUNTER_PREFIX}${input.id}` as const;
}

/** Tope del contador: 9 estados, o 9 ciudades por estado. */
function counterMax(input: CounterKeyInput): number {
  return input.key.startsWith(ACTIVE_CITIES_COUNTER_PREFIX) ? MAX_ACTIVE_COVERAGE_CITIES_PER_STATE : MAX_ACTIVE_COVERAGE_STATES;
}

/**
 * Reserva un lugar: crea el contador en 0 si no existe y suma 1 solo si está por debajo del tope (una sola operación
 * atómica). Lleno → `CoverageError` 409 con su texto y no se escribe nada.
 */
export async function reserveActiveSlot(input: ActiveSlotInput): Promise<void> {
  const { key, capError } = input;
  await CoverageCounter.updateOne({ _id: key }, { $setOnInsert: { activeCount: 0 } }, { upsert: true });
  const reserved = await CoverageCounter.findOneAndUpdate(
    { _id: key, activeCount: { $lt: counterMax({ key }) } },
    { $inc: { activeCount: 1 } },
    { returnDocument: "after" }
  ).lean<CoverageCounterLean>();
  if (!reserved) throw new CoverageError({ coverageCode: capError });
}

/** Devuelve un lugar (al desactivar, o si la escritura que lo reservó no se hizo). */
export async function releaseActiveSlot(input: CounterKeyInput): Promise<void> {
  await CoverageCounter.updateOne({ _id: input.key }, { $inc: { activeCount: -1 } });
}
