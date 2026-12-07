// Frases cortas del registro de cambios de la cobertura (spec-10, WD decisión 3): qué se hizo, en español y sin datos
// personales. Arma los registros a partir de cómo estaba y cómo quedó lo que se cambió. Puro, sin BD.
import type {
  AreaChangeRecordsInput,
  CircleChangeRecordsInput,
  CoverageChangeNameInput,
  CoverageChangeRecordInput,
  CoverageEntity,
  CoverageEntityWords
} from "../types/coverage.types.js";

/** Cómo se nombra cada entidad en las frases ("del estado", "de la ciudad", "de la zona"). */
const ENTITY_WORDS: Readonly<Record<CoverageEntity, CoverageEntityWords>> = {
  STATE: { of: "del estado", noun: "el estado" },
  CITY: { of: "de la ciudad", noun: "la ciudad" },
  CIRCLE: { of: "de la zona", noun: "la zona" }
};

/** 'Alta del estado "Guanajuato"'. */
export function createdSummary(input: CoverageChangeNameInput): string {
  return `Alta ${ENTITY_WORDS[input.entity].of} "${input.name}"`;
}

/** 'Activó la ciudad "León"'. */
function activatedSummary(input: CoverageChangeNameInput): string {
  return `Activó ${ENTITY_WORDS[input.entity].noun} "${input.name}"`;
}

/** 'Desactivó la ciudad "León"'. */
function deactivatedSummary(input: CoverageChangeNameInput): string {
  return `Desactivó ${ENTITY_WORDS[input.entity].noun} "${input.name}"`;
}

/** Registro de activar/desactivar solo si esta petición cambió `active`; si no, ninguno. */
function activeChangeRecords(input: AreaChangeRecordsInput): CoverageChangeRecordInput[] {
  const { actor, entity, updated } = input;
  if (!input.activeChanged) return [];
  const nameInput = { entity, name: updated.name };
  return [{
    actor,
    action: updated.active ? "ACTIVATE" : "DEACTIVATE",
    entity,
    entityId: updated._id,
    summary: updated.active ? activatedSummary(nameInput) : deactivatedSummary(nameInput)
  }];
}

/** Registros de un cambio de estado o ciudad: el de nombre ('Cambio de nombre del estado: "A" → "B"') y el de activo. */
export function areaChangeRecords(input: AreaChangeRecordsInput): CoverageChangeRecordInput[] {
  const { actor, entity, previous, updated } = input;
  const renamed: CoverageChangeRecordInput[] =
    previous.name === updated.name
      ? []
      : [{ actor, action: "UPDATE", entity, entityId: updated._id, summary: `Cambio de nombre ${ENTITY_WORDS[entity].of}: "${previous.name}" → "${updated.name}"` }];
  return [...renamed, ...activeChangeRecords(input)];
}

/** Qué cambió de una zona, en partes ("radio 800 → 1200 m", "tipo CON_COBERTURA → SIN_COBERTURA"…). */
function circleChangeParts(input: CircleChangeRecordsInput): string[] {
  const { previous, updated } = input;
  const moved = previous.center.lat !== updated.center.lat || previous.center.lng !== updated.center.lng;
  return [
    previous.name !== updated.name ? `nombre "${previous.name}" → "${updated.name}"` : "",
    previous.kind !== updated.kind ? `tipo ${previous.kind} → ${updated.kind}` : "",
    previous.radiusMeters !== updated.radiusMeters ? `radio ${previous.radiusMeters} → ${updated.radiusMeters} m` : "",
    moved ? "centro movido" : "",
    previous.googlePlaceId !== updated.googlePlaceId ? "lugar de Google cambiado" : ""
  ].filter((part) => part !== "");
}

/** Registros de un cambio de zona: 'Cambio de la zona "Centro": radio 800 → 1200 m' y el de activo. */
export function circleChangeRecords(input: CircleChangeRecordsInput): CoverageChangeRecordInput[] {
  const { actor, updated } = input;
  const parts = circleChangeParts(input);
  const changed: CoverageChangeRecordInput[] =
    parts.length === 0
      ? []
      : [{ actor, action: "UPDATE", entity: "CIRCLE", entityId: updated._id, summary: `Cambio de la zona "${updated.name}": ${parts.join("; ")}` }];
  const activeChanged = input.previous.active !== updated.active;
  return [...changed, ...activeChangeRecords({ actor, entity: "CIRCLE", previous: input.previous, updated, activeChanged })];
}
