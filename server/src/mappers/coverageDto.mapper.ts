// Cobertura guardada → lo que recibe el panel (spec-10, §3/§23): `id` en texto, fechas ISO, sin `_id`, `__v` ni
// `nameKey`; `googlePlaceId` solo si hay; el centro de la zona, solo `lat`/`lng` (geoPoint.mapper, spec-28). Puro, sin BD.
import type {
  CoverageChangeDto,
  CoverageChangeDtoInput,
  CoverageCircleDto,
  CoverageCircleDtoInput,
  CoverageCityDto,
  CoverageCityDtoInput,
  CoverageStateDto,
  CoverageStateDtoInput,
  CoverageStateTreeDto,
  CoverageTreeInput
} from "../types/coverage.types.js";
import { copyGeoPoint } from "./geoPoint.mapper.js";

/** Un estado como lo ve el panel. */
export function toCoverageStateDto(input: CoverageStateDtoInput): CoverageStateDto {
  const { state } = input;
  return {
    id: state._id.toString(),
    name: state.name,
    active: state.active,
    createdAt: state.createdAt.toISOString(),
    updatedAt: state.updatedAt.toISOString()
  };
}

/** Una ciudad como la ve el panel. */
export function toCoverageCityDto(input: CoverageCityDtoInput): CoverageCityDto {
  const { city } = input;
  return {
    id: city._id.toString(),
    stateId: city.stateId.toString(),
    name: city.name,
    active: city.active,
    createdAt: city.createdAt.toISOString(),
    updatedAt: city.updatedAt.toISOString()
  };
}

/** Una zona como la ve el panel. */
export function toCoverageCircleDto(input: CoverageCircleDtoInput): CoverageCircleDto {
  const { circle } = input;
  return {
    id: circle._id.toString(),
    cityId: circle.cityId.toString(),
    name: circle.name,
    kind: circle.kind,
    center: copyGeoPoint({ point: circle.center }),
    radiusMeters: circle.radiusMeters,
    ...(circle.googlePlaceId != null ? { googlePlaceId: circle.googlePlaceId } : {}),
    active: circle.active,
    createdAt: circle.createdAt.toISOString(),
    updatedAt: circle.updatedAt.toISOString()
  };
}

/** Un cambio del registro como lo ve el panel. */
export function toCoverageChangeDto(input: CoverageChangeDtoInput): CoverageChangeDto {
  const { change } = input;
  return {
    id: change._id.toString(),
    actor: change.actor,
    action: change.action,
    entity: change.entity,
    entityId: change.entityId.toString(),
    summary: change.summary,
    at: change.at.toISOString()
  };
}

/** Árbol de `GET /api/coverage`: cada estado con sus ciudades y cada ciudad con sus zonas, en el orden recibido. */
export function toCoverageTreeDto(input: CoverageTreeInput): CoverageStateTreeDto[] {
  const circles = input.circles.map((circle) => toCoverageCircleDto({ circle }));
  const cities = input.cities.map((city) => ({
    ...toCoverageCityDto({ city }),
    circles: circles.filter((circle) => circle.cityId === city._id.toString())
  }));
  return input.states.map((state) => ({
    ...toCoverageStateDto({ state }),
    cities: cities.filter((city) => city.stateId === state._id.toString())
  }));
}
