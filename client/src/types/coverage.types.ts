// Types de la pantalla "Cobertura" del panel (spec-10): lo que manda el servidor (derivado de sus schemas), las
// llamadas, la zona que se está dibujando y las props de cada pieza. Solo types (§25).
import type { ReactNode } from 'react';
import type { z } from 'zod';
import type {
  coverageChangeListSchema,
  coverageCircleDtoSchema,
  coverageCityDtoSchema,
  coverageKindSchema,
  coverageStateDtoSchema,
  coverageTreeSchema
} from '../schemas/coverage.schema';
import type { ApiAccessInput, ApiOutcome } from './api.types';

/** Tipo de zona: con cobertura, revisar por un asesor o sin cobertura. */
export type CoverageKind = z.output<typeof coverageKindSchema>;

/** Árbol de `GET /api/coverage`: estados → ciudades → zonas. */
export type CoverageTreeDto = z.output<typeof coverageTreeSchema>;

/** Un estado del árbol, con sus ciudades. */
export type CoverageStateNode = CoverageTreeDto[number];

/** Una ciudad del árbol, con sus zonas. */
export type CoverageCityNode = CoverageStateNode['cities'][number];

/** Un estado como lo manda el servidor al darlo de alta o cambiarlo. */
export type CoverageStateDto = z.output<typeof coverageStateDtoSchema>;

/** Una ciudad como la manda el servidor al darla de alta o cambiarla. */
export type CoverageCityDto = z.output<typeof coverageCityDtoSchema>;

/** Una zona (círculo) como la manda el servidor. */
export type CoverageCircleDto = z.output<typeof coverageCircleDtoSchema>;

/** Registro de cambios que manda `GET /api/coverage/changes`. */
export type CoverageChangeListDto = z.output<typeof coverageChangeListSchema>;

/** Punto del mapa en grados decimales. */
export type GeoPoint = CoverageCircleDto['center'];

/** Datos de una zona que se mandan al servidor: el centro y el radio los pone el equipo en el mapa (WD, decisión 3). */
export type CoverageCircleBody = Pick<CoverageCircleDto, 'name' | 'kind' | 'center' | 'radiusMeters'> & {
  googlePlaceId?: string;
};

/** Cambio de un estado o una ciudad: nombre y/o activo. */
export type CoverageAreaPatch = {
  name?: string;
  active?: boolean;
};

/** Cambio de una zona: cualquiera de sus datos y/o activo. */
export type CoverageCirclePatch = Partial<CoverageCircleBody> & {
  active?: boolean;
};

/** Entrada de las llamadas de la cobertura: con qué sesión. */
export type CoverageRequestInput = Pick<ApiAccessInput, 'authToken'>;

/** Entrada de `createCoverageState`: el nombre. */
export type CoverageStateCreateRequestInput = CoverageRequestInput & { name: string };

/** Entrada de `createCoverageCity`: el estado y el nombre. */
export type CoverageCityCreateRequestInput = CoverageStateCreateRequestInput & { stateId: string };

/** Entrada de `updateCoverageState`/`updateCoverageCity`: cuál y qué cambia. */
export type CoverageAreaUpdateRequestInput = CoverageRequestInput & { id: string; patch: CoverageAreaPatch };

/** Entrada de `createCoverageCircle`: la ciudad y la zona. */
export type CoverageCircleCreateRequestInput = CoverageRequestInput & { cityId: string; circle: CoverageCircleBody };

/** Entrada de `updateCoverageCircle`: cuál y qué cambia. */
export type CoverageCircleUpdateRequestInput = CoverageRequestInput & { id: string; patch: CoverageCirclePatch };

/** Entrada de `sendCoverageWrite`: la sesión, el método, la ruta y el body. */
export type CoverageWriteInput = CoverageRequestInput & {
  method: 'POST' | 'PATCH';
  path: string;
  body: CoverageAreaPatch | CoverageCirclePatch;
};

/** Entrada de `kindStyle`/`kindLabel`: el tipo de zona. */
export type CoverageKindInput = { kind: CoverageKind };

/** Colores de una zona en el mapa según su tipo. */
export type CoverageKindStyle = { color: string; label: string };

/** Lo que entrega `useCoverageTree`: el árbol, si carga, su error y cómo volver a pedirlo. */
export type CoverageTreeState = {
  tree: CoverageTreeDto;
  loading: boolean;
  error: string | null;
  reload: () => void;
};

/** Lo que entrega `useCoverageChanges`: el registro, su error y cómo volver a pedirlo. */
export type CoverageChangesState = {
  changes: CoverageChangeListDto;
  error: string | null;
  reload: () => void;
};

/** Lo que responde el servidor a una escritura de la cobertura: el estado, la ciudad o la zona como quedó. */
export type CoverageWriteResult = CoverageStateDto | CoverageCityDto | CoverageCircleDto;

/** Una escritura de la cobertura lista para mandar. */
export type CoverageWriteRequest = () => Promise<ApiOutcome<CoverageWriteResult>>;

/** Entrada de `run` de `useCoverageAction`: la escritura y qué hacer si salió bien. */
export type CoverageActionRunInput = {
  request: CoverageWriteRequest;
  onSaved?: () => void;
};

/** Entrada de `useCoverageAction`: la sesión y qué recargar después de cada escritura buena. */
export type CoverageActionInput = ApiAccessInput & {
  onDone: () => void;
};

/** Lo que entrega `useCoverageAction`: si escribe, el error del servidor (texto de WD) y cómo escribir. */
export type CoverageActionState = {
  busy: boolean;
  error: string | null;
  run: (input: CoverageActionRunInput) => void;
};

/** Zona que se está dibujando o editando en el mapa (sin `id` si es nueva). */
export type CircleDraft = {
  id?: string;
  name: string;
  kind: CoverageKind;
  center: GeoPoint | null;
  radiusMeters: number;
  googlePlaceId?: string;
  active?: boolean;
};

/** Entrada de `update` de `useCircleDraft`: los datos de la zona en edición que cambiaron. */
export type CircleDraftChangesInput = Partial<CircleDraft>;

/** Props de la zona en edición dentro del mapa (arrastrable y con radio ajustable). */
export type DraftCircleProps = Pick<CoverageMapProps, 'draft'>;

/** Entrada de `toCircleBody`: la zona en edición. */
export type CircleDraftBodyInput = {
  draft: CircleDraft;
};

/** Entrada de `edit` de `useCircleDraft`: la zona guardada que se va a editar. */
export type CircleEditInput = {
  circle: CoverageCircleDto;
};

/** Entrada de `useCircleDraft`: la sesión, la ciudad y cómo escribir. */
export type CircleDraftInput = CoverageRequestInput & {
  cityId: string;
  action: CoverageActionState;
};

/** Lo que entrega `useCircleDraft`: la zona en edición y cómo cambiarla o guardarla. */
export type CircleDraftState = {
  draft: CircleDraft | null;
  startNew: () => void;
  edit: (input: CircleEditInput) => void;
  update: (input: CircleDraftChangesInput) => void;
  cancel: () => void;
  save: () => void;
  toggleActive: () => void;
};

/** Props de la pantalla y de sus secciones que llaman al servidor. */
export type CoverageSectionProps = ApiAccessInput & {
  action: CoverageActionState;
};

/** Props de la sección de estados y ciudades. */
export type CoverageAreasSectionProps = CoverageSectionProps & {
  tree: CoverageTreeDto;
  selectedCityId: string | null;
  onSelectCity: (input: { cityId: string }) => void;
};

/** Props de un estado con sus ciudades. */
export type CoverageStateCardProps = Omit<CoverageAreasSectionProps, 'tree'> & {
  state: CoverageStateNode;
};

/** Props de una fila de estado o ciudad: nombre, activo, renombrar y activar/desactivar. */
export type CoverageAreaRowProps = {
  name: string;
  active: boolean;
  busy: boolean;
  onRename: (input: { name: string }) => void;
  onToggle: () => void;
  children?: ReactNode;
};

/** Props del formulario para dar de alta un estado o una ciudad. */
export type CoverageAddNameFormProps = {
  placeholder: string;
  busy: boolean;
  onAdd: (input: { name: string }) => void;
};

/** Props de la sección del mapa de una ciudad. */
export type CoverageMapSectionProps = CoverageSectionProps & {
  city: CoverageCityNode;
  apiKey: string | null;
};

/** Props del mapa con las zonas y la zona en edición. */
export type CoverageMapProps = {
  city: CoverageCityNode;
  draft: CircleDraftState;
};

/** Props del editor de la zona en edición. */
export type CircleEditorProps = {
  draft: CircleDraftState;
  busy: boolean;
};

/** Props del buscador de colonias (solo mueve el mapa; guarda el `place_id` en la zona en edición). */
export type PlaceSearchProps = {
  draft: CircleDraftState;
};

/** Props de la sección "Cambios". */
export type CoverageChangesSectionProps = {
  changes: CoverageChangesState;
};
