// "¿Esta ubicación cae en cobertura?" (spec-10): funciones puras sobre los círculos configurados desde el panel, con la
// distancia de haversine propia (sin librería: es una fórmula, reporte del especialista). El bot de prospectos
// (spec-11) usa `matchCoverage` para saber además qué círculo decidió y en qué ciudades cae la ubicación.
import { COVERAGE_KINDS_BY_PRIORITY } from "../shared/coverage.constants.js";
import type {
  CircleContainsInput,
  ContainingCircle,
  CoverageCircleInput,
  CoverageClassifyInput,
  CoverageKind,
  CoverageKindRankInput,
  CoverageMatch,
  CoverageMatchInput,
  DegreesInput,
  GeoDistanceInput,
  StrongerMatchInput
} from "../types/coverage.types.js";

/** Radio medio de la Tierra en metros (constante física de haversine, no un límite). */
const EARTH_MEAN_RADIUS_METERS = 6_371_008.8;

/** Grados → radianes. */
function toRadians(input: DegreesInput): number {
  return (input.degrees * Math.PI) / 180;
}

/** Distancia en metros entre dos puntos sobre la Tierra (fórmula de haversine). */
function distanceMeters(input: GeoDistanceInput): number {
  const { from, to } = input;
  const deltaLat = toRadians({ degrees: to.lat - from.lat });
  const deltaLng = toRadians({ degrees: to.lng - from.lng });
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians({ degrees: from.lat })) * Math.cos(toRadians({ degrees: to.lat })) * Math.sin(deltaLng / 2) ** 2;
  return 2 * EARTH_MEAN_RADIUS_METERS * Math.asin(Math.sqrt(a));
}

/** El círculo con la distancia de la ubicación a su centro. */
function toContainingCircle<TCircle extends CoverageCircleInput>(input: CircleContainsInput<TCircle>): ContainingCircle<TCircle> {
  return { circle: input.circle, distanceMeters: distanceMeters({ from: input.circle.center, to: input.location }) };
}

/** Lugar del tipo en la prioridad: 0 es el que gana (SIN_COBERTURA). */
function kindRank(input: CoverageKindRankInput): number {
  return COVERAGE_KINDS_BY_PRIORITY.indexOf(input.kind);
}

/** El candidato gana al actual: tipo de mayor prioridad y, si empatan, el de centro más cercano (spec-11). */
function isStrongerMatch<TCircle extends CoverageCircleInput>(input: StrongerMatchInput<TCircle>): boolean {
  const { candidate, current } = input;
  const candidateRank = kindRank({ kind: candidate.circle.kind });
  const currentRank = kindRank({ kind: current.circle.kind });
  if (candidateRank !== currentRank) return candidateRank < currentRank;
  return candidate.distanceMeters < current.distanceMeters;
}

/**
 * Revisa la ubicación contra los círculos activos. Cuenta si la distancia al centro es igual o menor al radio (la
 * orilla cuenta, WD spec-10). Si cae en varios, decide SIN_COBERTURA > REVISAR_ASESOR > CON_COBERTURA y, con el mismo
 * tipo, el de centro más cercano. Fuera de todos (o sin círculos) → SIN_COBERTURA sin círculo. Los inactivos no cuentan.
 */
export function matchCoverage<TCircle extends CoverageCircleInput>(input: CoverageMatchInput<TCircle>): CoverageMatch<TCircle> {
  const containing = input.circles
    .filter((circle) => circle.active)
    .map((circle) => toContainingCircle({ circle, location: input.location }))
    .filter((entry) => entry.distanceMeters <= entry.circle.radiusMeters);
  const strongest = containing.reduce<ContainingCircle<TCircle> | null>(
    (current, candidate) => (current === null || isStrongerMatch({ candidate, current }) ? candidate : current),
    null
  );
  return {
    kind: strongest?.circle.kind ?? "SIN_COBERTURA",
    matched: strongest?.circle ?? null,
    containing: containing.map((entry) => entry.circle)
  };
}

/**
 * Clasifica la ubicación contra los círculos activos: si cae en varios gana SIN_COBERTURA > REVISAR_ASESOR >
 * CON_COBERTURA; fuera de todos (o sin círculos) → SIN_COBERTURA. Los inactivos no cuentan.
 */
export function classifyCoverage(input: CoverageClassifyInput): CoverageKind {
  return matchCoverage(input).kind;
}
