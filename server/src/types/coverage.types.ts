// Types de la cobertura configurable (spec-10): ubicaciones, círculos y la clasificación "¿cae en cobertura?", lo
// guardado en Mongo, lo que entra del panel y lo que sale (DTO), el contador del tope y el registro de cambios. Solo
// types (§2).
import type { InferSchemaType, Types } from "mongoose";
import type { AuthUser } from "./auth.types.js";
import type { z } from "zod";
import type { InvalidDataCode } from "./domainError.types.js";
import type { CoverageChangeSchema } from "../models/CoverageChange.js";
import type { CoverageCircleSchema } from "../models/CoverageCircle.js";
import type { CoverageCitySchema } from "../models/CoverageCity.js";
import type { CoverageCounterSchema } from "../models/CoverageCounter.js";
import type { CoverageStateSchema } from "../models/CoverageState.js";
import type {
  coverageAreaCreateBodySchema,
  coverageAreaPatchBodySchema,
  coverageCircleCreateBodySchema,
  coverageCirclePatchBodySchema
} from "../schemas/coverage.schema.js";
import type {
  ACTIVE_CITIES_COUNTER_PREFIX,
  ACTIVE_STATES_COUNTER_KEY,
  COVERAGE_CHANGE_ACTIONS,
  COVERAGE_ENTITIES,
  COVERAGE_KINDS_BY_PRIORITY
} from "../shared/coverage.constants.js";

/**
 * Tipo de un círculo y resultado de la clasificación: con cobertura, revisar por un asesor (sigue el flujo, nunca es
 * rechazo) o sin cobertura (huecos; y todo lo que cae fuera de los círculos).
 */
export type CoverageKind = (typeof COVERAGE_KINDS_BY_PRIORITY)[number];

/** Desenlaces de error de la cobertura que ve el equipo en el panel (texto y código HTTP en CoverageErrores). */
export type CoverageErrorCode =
  | InvalidDataCode
  | "RADIO_FUERA_DE_RANGO"
  | "ESTADO_NO_ENCONTRADO"
  | "CIUDAD_NO_ENCONTRADA"
  | "ZONA_NO_ENCONTRADA"
  | "ESTADO_REPETIDO"
  | "CIUDAD_REPETIDA"
  | "ZONA_REPETIDA"
  | "TOPE_ESTADOS_ACTIVOS"
  | "TOPE_CIUDADES_ACTIVAS";

/** Entrada de `CoverageError`: qué desenlace de error fue (de él salen el texto y el código HTTP). */
export type CoverageErrorInput = {
  coverageCode: CoverageErrorCode;
};

/** Punto en el mapa (grados decimales). */
export type GeoPoint = {
  lat: number;
  lng: number;
};

/** Entrada de `copyGeoPoint`: un punto leído de Mongo (subdocumento `GeoPointSchema`) que sí está (spec-28). */
export type GeoPointInput = {
  point: GeoPoint;
};

/**
 * Entrada de `toGeoPointOrNull`: un punto leído de Mongo (subdocumento `GeoPointSchema`) que puede no estar (spec-28:
 * la ubicación del negocio del prospecto o la de un mensaje).
 */
export type OptionalGeoPointInput = {
  point: GeoPoint | null | undefined;
};

/**
 * Lo que la clasificación necesita de un círculo: su tipo, centro, radio y si está activo de forma efectiva (círculo,
 * ciudad y estado activos; lo calcula el service).
 */
export type CoverageCircleInput = {
  kind: CoverageKind;
  center: GeoPoint;
  radiusMeters: number;
  active: boolean;
};

/**
 * Entrada de `matchCoverage`: la ubicación que se revisa y los círculos de cobertura, con los datos extra que quiera
 * quien llama (el bot pasa el círculo guardado para saber su id y su ciudad, spec-11).
 */
export type CoverageMatchInput<TCircle extends CoverageCircleInput> = {
  location: GeoPoint;
  circles: readonly TCircle[];
};

/** Entrada de `classifyCoverage`: la ubicación que se revisa y los círculos de cobertura. */
export type CoverageClassifyInput = CoverageMatchInput<CoverageCircleInput>;

/**
 * Resultado de `matchCoverage`: el tipo de zona, el círculo que lo decidió (`null` si la ubicación no cae en ninguno)
 * y todos los círculos activos que contienen la ubicación.
 */
export type CoverageMatch<TCircle extends CoverageCircleInput> = {
  kind: CoverageKind;
  matched: TCircle | null;
  containing: TCircle[];
};

/** Un círculo que contiene la ubicación, con la distancia de la ubicación a su centro (para desempatar). */
export type ContainingCircle<TCircle extends CoverageCircleInput> = {
  circle: TCircle;
  distanceMeters: number;
};

/** Entrada de `isStrongerMatch`: el círculo candidato y el mejor hasta ahora. */
export type StrongerMatchInput<TCircle extends CoverageCircleInput> = {
  candidate: ContainingCircle<TCircle>;
  current: ContainingCircle<TCircle>;
};

/** Entrada de `kindRank`: el tipo de zona. */
export type CoverageKindRankInput = {
  kind: CoverageKind;
};

/** Entrada de `toRadians`: un ángulo en grados. */
export type DegreesInput = {
  degrees: number;
};

/** Entrada de `distanceMeters`: los dos puntos. */
export type GeoDistanceInput = {
  from: GeoPoint;
  to: GeoPoint;
};

/** Entrada de `toContainingCircle`: el círculo y la ubicación. */
export type CircleContainsInput<TCircle extends CoverageCircleInput> = {
  circle: TCircle;
  location: GeoPoint;
};

// --- Persistencia (lean de Mongo) ---

/** Estado guardado. */
export type CoverageStateLean = InferSchemaType<typeof CoverageStateSchema> & { _id: Types.ObjectId };

/** Ciudad guardada. */
export type CoverageCityLean = InferSchemaType<typeof CoverageCitySchema> & { _id: Types.ObjectId };

/** Zona (círculo) guardada. */
export type CoverageCircleLean = InferSchemaType<typeof CoverageCircleSchema> & { _id: Types.ObjectId };

/** Cambio guardado en el registro. */
export type CoverageChangeLean = InferSchemaType<typeof CoverageChangeSchema> & { _id: Types.ObjectId };

/** Contador del tope guardado (`_id` = su llave, `activeCount` = cuántos activos hay). */
export type CoverageCounterLean = InferSchemaType<typeof CoverageCounterSchema>;

/** Lo que comparten un estado y una ciudad guardados: nombre y si está activo. */
export type CoverageAreaLean = Pick<CoverageStateLean, "_id" | "name" | "active">;

// --- Registro de cambios ---

/** Qué se hizo en un cambio (`CREATE`, `UPDATE`, `ACTIVATE`, `DEACTIVATE`). */
export type CoverageChangeAction = (typeof COVERAGE_CHANGE_ACTIONS)[number];

/** Sobre qué se hizo (`STATE`, `CITY`, `CIRCLE`). */
export type CoverageEntity = (typeof COVERAGE_ENTITIES)[number];

/** Quién hace un cambio de la cobertura: el usuario del panel, tomado del token (§23). */
export type CoverageActor = AuthUser["username"];

/**
 * Llave de un contador del tope: el de estados activos, o el de ciudades activas de un estado (`activeCities:<id>`).
 */
export type CoverageCounterKey =
  | typeof ACTIVE_STATES_COUNTER_KEY
  | `${typeof ACTIVE_CITIES_COUNTER_PREFIX}${string}`;

/** Entrada de `recordCoverageChange`: quién, qué, sobre qué y la frase corta (sin datos personales). */
export type CoverageChangeRecordInput = {
  actor: CoverageActor;
  action: CoverageChangeAction;
  entity: CoverageEntity;
  entityId: Types.ObjectId;
  summary: string;
};

/** Entrada de las frases de alta, activación y desactivación: sobre qué y con qué nombre. */
export type CoverageChangeNameInput = {
  entity: CoverageEntity;
  name: string;
};

/**
 * Entrada de `areaChangeRecords`: quién, sobre qué, cómo estaba, cómo quedó y si ESTA petición cambió el activo (en
 * una carrera, otro pudo activarlo o desactivarlo primero: entonces no se registra; correctitud del contador).
 */
export type AreaChangeRecordsInput = {
  actor: CoverageActor;
  entity: CoverageEntity;
  previous: CoverageAreaLean;
  updated: CoverageAreaLean;
  activeChanged: boolean;
};

/** Resultado de `applyCappedAreaPatch`: cómo quedó y si esta petición fue la que cambió el activo. */
export type CappedAreaPatchOutcome<TLean extends CoverageAreaLean> = {
  updated: TLean;
  activeChanged: boolean;
};

/** Entrada de `circleChangeRecords`: quién, cómo estaba la zona y cómo quedó. */
export type CircleChangeRecordsInput = {
  actor: CoverageActor;
  previous: CoverageCircleLean;
  updated: CoverageCircleLean;
};

// --- Lo que entra del panel (Zod) ---

/** Body del alta de un estado o una ciudad, ya validado. */
export type CoverageAreaCreateBody = z.output<typeof coverageAreaCreateBodySchema>;

/** Body del cambio de un estado o una ciudad, ya validado. */
export type CoverageAreaPatchBody = z.output<typeof coverageAreaPatchBodySchema>;

/** Body del alta de una zona, ya validado. */
export type CoverageCircleCreateBody = z.output<typeof coverageCircleCreateBodySchema>;

/** Body del cambio de una zona, ya validado. */
export type CoverageCirclePatchBody = z.output<typeof coverageCirclePatchBodySchema>;

/** Entrada de las lecturas del body: el body crudo. */
export type CoverageBodyInput = {
  body: unknown;
};

/** Entrada de `parseCoverageBody`: el schema que debe cumplir y el body crudo. */
export type CoverageSchemaBodyInput<TSchema extends z.ZodType> = CoverageBodyInput & {
  schema: TSchema;
};

/** Entrada de `assertRadiusInRange`: el radio que mandó el panel, si vino. */
export type RadiusInput = {
  radiusMeters: number | undefined;
};

// --- Services ---

/** Quién hace el cambio (usuario del token, §23). */
export type CoverageActorInput = {
  actor: CoverageActor;
};

/** Entrada de `recordCoverageChanges`: los cambios a guardar, en orden. */
export type CoverageChangeRecordsInput = {
  records: CoverageChangeRecordInput[];
};

/** Entrada de las comprobaciones de un cambio: los campos que trae, ya validados. */
export type CoveragePatchFieldsInput = {
  patch: CoverageAreaPatchBody | CoverageCirclePatchBody;
};

/**
 * Entrada de `createCoverageEntity`: cómo se crea, el error de nombre repetido, quién y sobre qué (para el registro)
 * y, si cuenta para el tope de 9 (estado o ciudad), su contador.
 */
export type CoverageEntityCreateInput<TLean extends CoverageAreaLean> = CoverageActorInput & {
  entity: CoverageEntity;
  create: () => Promise<TLean>;
  duplicateError: CoverageErrorCode;
  slot?: ActiveSlotInput;
};

/** Entrada de `findByIdOrThrow`: el id (se revisa su forma antes de ir a la BD), cómo buscarlo y el error 404. */
export type CoverageFindByIdInput<TLean> = CoverageIdInput & {
  find: () => Promise<TLean | null>;
  notFoundError: CoverageErrorCode;
};

/** Filtro de la escritura de un estado o una ciudad: por id y, si es condicional, por su `active` actual. */
export type AreaWriteFilter = { _id: string } | { _id: string; active: boolean };

/** Entrada de la escritura condicional de un estado o una ciudad: lo del cambio, más la condición y el activo. */
export type AreaConditionalWriteInput<TLean extends CoverageAreaLean> = CappedAreaPatchInput<TLean> & {
  onlyIfActive: boolean | undefined;
  active?: boolean;
};

/** Entrada de `writeState`/`writeCity`: cuál y qué escribir. */
export type AreaWriteByIdInput = CoverageIdInput & AreaWriteInput;

/** Cómo se nombra una entidad en las frases del registro ("del estado" / "el estado"). */
export type CoverageEntityWords = {
  of: string;
  noun: string;
};

/** Entrada de `counterMax`: la llave del contador. */
export type CounterKeyInput = Pick<ActiveSlotInput, "key">;

/** Entrada de `createCoverageState`: el nombre y quién. */
export type CoverageStateCreateInput = CoverageActorInput & CoverageAreaCreateBody;

/** Entrada de `createCoverageCity`: el estado, el nombre y quién. */
export type CoverageCityCreateInput = CoverageStateCreateInput & {
  stateId: string;
};

/** Entrada de `createCoverageCircle`: la ciudad, los datos de la zona y quién. */
export type CoverageCircleCreateInput = CoverageActorInput & {
  cityId: string;
  fields: CoverageCircleCreateBody;
};

/** Entrada de los cambios de un estado o una ciudad: cuál, qué cambia y quién. */
export type CoverageAreaPatchInput = CoverageActorInput & {
  id: string;
  patch: CoverageAreaPatchBody;
};

/** Entrada de `updateCoverageCircle`: cuál, qué cambia y quién. */
export type CoverageCirclePatchInput = CoverageActorInput & {
  id: string;
  patch: CoverageCirclePatchBody;
};

/** Entrada de las búsquedas por id (la forma del id se revisa antes de ir a la BD). */
export type CoverageIdInput = {
  id: string;
};

/** Entrada del contador del tope: qué contador y el error si ya está lleno. */
export type ActiveSlotInput = {
  key: CoverageCounterKey;
  capError: CoverageErrorCode;
};

/** Campos de nombre que se escriben al cambiar un estado, una ciudad o una zona. */
export type CoverageNameSet = {
  name?: string;
  nameKey?: string;
};

/** Escritura de un estado o una ciudad: solo si su `active` es el indicado (activar/desactivar condicional) y qué se pone. */
export type AreaWriteInput = {
  onlyIfActive: boolean | undefined;
  set: CoverageNameSet & { active?: boolean };
};

/** Cómo se escribe un estado o una ciudad (`findOneAndUpdate` del modelo que corresponde). */
export type AreaWriter<TLean extends CoverageAreaLean> = (input: AreaWriteInput) => Promise<TLean | null>;

/**
 * Entrada de `applyCappedAreaPatch`: cómo estaba, qué cambia, su contador, cómo escribir y los errores de repetido e
 * inexistente.
 */
export type CappedAreaPatchInput<TLean extends CoverageAreaLean> = {
  previous: TLean;
  patch: CoverageAreaPatchBody;
  slot: ActiveSlotInput;
  write: AreaWriter<TLean>;
  duplicateError: CoverageErrorCode;
  notFoundError: CoverageErrorCode;
};

/** Entrada de `translateDuplicate`: el error que lanzó la escritura y el error de dominio si es de nombre repetido. */
export type DuplicateTranslationInput = {
  error: unknown;
  duplicateError: CoverageErrorCode;
};

/** Entrada de `toNameSet`: el nombre que cambia, si vino. */
export type CoverageNameInput = {
  name: string | undefined;
};

/**
 * Entrada de `findCoverage`: qué estados, ciudades y zonas se leen (todos, o solo los activos) y en qué orden (por
 * nombre tal cual para el panel; por nombre normalizado para el bot).
 */
export type CoverageQueryInput = {
  filter: { active?: boolean };
  sort: { name: 1 } | { nameKey: 1 };
};

/**
 * Estados, ciudades y zonas activos (cada uno por sí mismo), ordenados por nombre normalizado: lo que lee el bot de
 * prospectos (`loadActiveCoverage`, spec-11).
 */
export type ActiveCoverage = CoverageTreeInput;

/** Entrada de `toCoverageTreeDto`: todo lo guardado. */
export type CoverageTreeInput = {
  states: CoverageStateLean[];
  cities: CoverageCityLean[];
  circles: CoverageCircleLean[];
};

// --- Lo que sale al panel (DTO, §3/§23) ---

/** Estado como lo ve el panel. */
export type CoverageStateDto = {
  id: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

/** Ciudad como la ve el panel. */
export type CoverageCityDto = CoverageStateDto & {
  stateId: string;
};

/** Zona (círculo) como la ve el panel; `googlePlaceId` no sale si no hay. */
export type CoverageCircleDto = CoverageStateDto & {
  cityId: string;
  kind: CoverageKind;
  center: GeoPoint;
  radiusMeters: number;
  googlePlaceId?: string;
};

/** Ciudad con sus zonas (árbol de `GET /api/coverage`). */
export type CoverageCityTreeDto = CoverageCityDto & {
  circles: CoverageCircleDto[];
};

/** Estado con sus ciudades (árbol de `GET /api/coverage`). */
export type CoverageStateTreeDto = CoverageStateDto & {
  cities: CoverageCityTreeDto[];
};

/** Un cambio del registro como lo ve el panel. */
export type CoverageChangeDto = {
  id: string;
  actor: CoverageActor;
  action: CoverageChangeAction;
  entity: CoverageEntity;
  entityId: string;
  summary: string;
  at: string;
};

/** Entrada de los mappers de DTO: el documento guardado. */
export type CoverageStateDtoInput = { state: CoverageStateLean };

/** Entrada de `toCoverageCityDto`. */
export type CoverageCityDtoInput = { city: CoverageCityLean };

/** Entrada de `toCoverageCircleDto`. */
export type CoverageCircleDtoInput = { circle: CoverageCircleLean };

/** Entrada de `toCoverageChangeDto`. */
export type CoverageChangeDtoInput = { change: CoverageChangeLean };
