// Lectura de lo que manda el panel al administrar la cobertura (spec-10): el body se valida con Zod
// (`schemas/coverage.schema.ts`) y aquí quedan nuestras reglas: "al menos un campo" en los cambios y el rango del
// radio, con los textos de WD. Lo que no pasa lanza `CoverageError` (400). Puro, sin BD.
import type { z } from "zod";
import { CoverageError } from "../errors/CoverageErrores.js";
import {
  coverageAreaCreateBodySchema,
  coverageAreaPatchBodySchema,
  coverageCircleCreateBodySchema,
  coverageCirclePatchBodySchema
} from "../schemas/coverage.schema.js";
import { COVERAGE_MAX_RADIUS_METERS, COVERAGE_MIN_RADIUS_METERS } from "../shared/limits.constants.js";
import type {
  CoverageAreaCreateBody,
  CoverageAreaPatchBody,
  CoverageBodyInput,
  CoverageCircleCreateBody,
  CoverageCirclePatchBody,
  CoveragePatchFieldsInput,
  CoverageSchemaBodyInput,
  RadiusInput
} from "../types/coverage.types.js";

/** El body según su schema; si no lo cumple → 400 "Revisa los datos e intenta de nuevo." (sin detalles de Zod). */
function parseCoverageBody<TSchema extends z.ZodType>(input: CoverageSchemaBodyInput<TSchema>): z.output<TSchema> {
  const parsed = input.schema.safeParse(input.body);
  if (!parsed.success) throw new CoverageError({ coverageCode: "DATOS_INVALIDOS" });
  return parsed.data;
}

/** Si vino radio, debe estar entre 100 m y 30 km → si no, 400 con su texto. */
function assertRadiusInRange(input: RadiusInput): void {
  const { radiusMeters } = input;
  if (radiusMeters === undefined) return;
  if (radiusMeters < COVERAGE_MIN_RADIUS_METERS || radiusMeters > COVERAGE_MAX_RADIUS_METERS) {
    throw new CoverageError({ coverageCode: "RADIO_FUERA_DE_RANGO" });
  }
}

/** Un cambio sin ningún campo reconocido es forma inválida (400). */
function assertSomeField(input: CoveragePatchFieldsInput): void {
  const fields = Object.values(input.patch).filter((value) => value !== undefined);
  if (fields.length === 0) throw new CoverageError({ coverageCode: "DATOS_INVALIDOS" });
}

/** Alta de un estado o una ciudad: `{ name }`. */
export function toCoverageAreaCreateBody(input: CoverageBodyInput): CoverageAreaCreateBody {
  return parseCoverageBody({ schema: coverageAreaCreateBodySchema, body: input.body });
}

/** Cambio de un estado o una ciudad: `{ name?, active? }`, al menos uno (no se cambia de padre: `stateId` se ignora). */
export function toCoverageAreaPatchBody(input: CoverageBodyInput): CoverageAreaPatchBody {
  const patch = parseCoverageBody({ schema: coverageAreaPatchBodySchema, body: input.body });
  assertSomeField({ patch });
  return patch;
}

/** Alta de una zona: nombre, tipo, centro, radio (100 m–30 km) y `googlePlaceId` opcional. */
export function toCoverageCircleCreateBody(input: CoverageBodyInput): CoverageCircleCreateBody {
  const fields = parseCoverageBody({ schema: coverageCircleCreateBodySchema, body: input.body });
  assertRadiusInRange({ radiusMeters: fields.radiusMeters });
  return fields;
}

/** Cambio de una zona: cualquiera de sus campos y/o `active`, al menos uno (`cityId` se ignora: no cambia de ciudad). */
export function toCoverageCirclePatchBody(input: CoverageBodyInput): CoverageCirclePatchBody {
  const patch = parseCoverageBody({ schema: coverageCirclePatchBodySchema, body: input.body });
  assertSomeField({ patch });
  assertRadiusInRange({ radiusMeters: patch.radiusMeters });
  return patch;
}
