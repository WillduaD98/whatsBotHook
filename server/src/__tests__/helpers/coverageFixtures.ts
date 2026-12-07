// Fixtures de la cobertura configurable (spec-10): documentos como los devuelve `.lean()` y su DTO como lo ve el
// panel (spec-10 "Contrato técnico": `id` string, fechas ISO, sin `_id`, `__v` ni `nameKey`; el opcional ausente no
// se manda). Ids y fechas ficticios.
import { Types } from 'mongoose';

/** Id del estado Guanajuato. */
export const GTO_ID = '64b7f0c2a1b2c3d4e5f61001';
/** Id del estado Jalisco (inactivo). */
export const JAL_ID = '64b7f0c2a1b2c3d4e5f61002';
/** Id de la ciudad León (Guanajuato). */
export const LEON_ID = '64b7f0c2a1b2c3d4e5f61101';
/** Id de la ciudad Irapuato (Guanajuato, inactiva). */
export const IRAPUATO_ID = '64b7f0c2a1b2c3d4e5f61102';
/** Id de la zona "Centro" (León). */
export const CENTRO_ID = '64b7f0c2a1b2c3d4e5f61201';
/** Id de la zona "Las Joyas" (León, sin place_id de Google). */
export const JOYAS_ID = '64b7f0c2a1b2c3d4e5f61202';
/** Id con forma de ObjectId que no es de nada. */
export const UNKNOWN_ID = '64b7f0c2a1b2c3d4e5f619ff';

const CREATED_AT = new Date('2026-12-01T10:00:00.000Z');
const UPDATED_AT = new Date('2026-12-02T11:00:00.000Z');
const CREATED_ISO = '2026-12-01T10:00:00.000Z';
const UPDATED_ISO = '2026-12-02T11:00:00.000Z';
const TIMES = { createdAt: CREATED_AT, updatedAt: UPDATED_AT, __v: 0 };
const TIMES_ISO = { createdAt: CREATED_ISO, updatedAt: UPDATED_ISO };

/** Guanajuato activo, como lo guarda Mongo. */
export const GTO_LEAN = { _id: new Types.ObjectId(GTO_ID), name: 'Guanajuato', nameKey: 'guanajuato', active: true, ...TIMES };
/** Jalisco inactivo. */
export const JAL_LEAN = { _id: new Types.ObjectId(JAL_ID), name: 'Jalisco', nameKey: 'jalisco', active: false, ...TIMES };
/** León activa, en Guanajuato. */
export const LEON_LEAN = {
  _id: new Types.ObjectId(LEON_ID), stateId: new Types.ObjectId(GTO_ID), name: 'León', nameKey: 'leon', active: true, ...TIMES
};
/** Irapuato inactiva, en Guanajuato. */
export const IRAPUATO_LEAN = {
  _id: new Types.ObjectId(IRAPUATO_ID), stateId: new Types.ObjectId(GTO_ID), name: 'Irapuato', nameKey: 'irapuato', active: false, ...TIMES
};
/** Zona "Centro" de León: con cobertura, 1.2 km, con place_id. */
export const CENTRO_LEAN = {
  _id: new Types.ObjectId(CENTRO_ID),
  cityId: new Types.ObjectId(LEON_ID),
  name: 'Centro',
  nameKey: 'centro',
  kind: 'CON_COBERTURA',
  center: { lat: 21.1221, lng: -101.6827 },
  radiusMeters: 1200,
  googlePlaceId: 'ChIJ-centro-leon',
  active: true,
  ...TIMES
};
/** Zona "Las Joyas" de León: hueco sin cobertura, inactivo, sin place_id. */
export const JOYAS_LEAN = {
  _id: new Types.ObjectId(JOYAS_ID),
  cityId: new Types.ObjectId(LEON_ID),
  name: 'Las Joyas',
  nameKey: 'las joyas',
  kind: 'SIN_COBERTURA',
  center: { lat: 21.0801, lng: -101.7302 },
  radiusMeters: 800,
  active: false,
  ...TIMES
};

/** Guanajuato como lo ve el panel (sin sus ciudades: así responden el alta y la edición). */
export const GTO_DTO = { id: GTO_ID, name: 'Guanajuato', active: true, ...TIMES_ISO };
/** Jalisco como lo ve el panel. */
export const JAL_DTO = { id: JAL_ID, name: 'Jalisco', active: false, ...TIMES_ISO };
/** León como la ve el panel. */
export const LEON_DTO = { id: LEON_ID, stateId: GTO_ID, name: 'León', active: true, ...TIMES_ISO };
/** Irapuato como la ve el panel. */
export const IRAPUATO_DTO = { id: IRAPUATO_ID, stateId: GTO_ID, name: 'Irapuato', active: false, ...TIMES_ISO };
/** "Centro" como la ve el panel. */
export const CENTRO_DTO = {
  id: CENTRO_ID,
  cityId: LEON_ID,
  name: 'Centro',
  kind: 'CON_COBERTURA',
  center: { lat: 21.1221, lng: -101.6827 },
  radiusMeters: 1200,
  googlePlaceId: 'ChIJ-centro-leon',
  active: true,
  ...TIMES_ISO
};
/** "Las Joyas" como la ve el panel: sin `googlePlaceId` (el opcional ausente no se manda). */
export const JOYAS_DTO = {
  id: JOYAS_ID,
  cityId: LEON_ID,
  name: 'Las Joyas',
  kind: 'SIN_COBERTURA',
  center: { lat: 21.0801, lng: -101.7302 },
  radiusMeters: 800,
  active: false,
  ...TIMES_ISO
};

/**
 * Respuesta de cada error: `{ message, code }`, como responde el errorHandler central a todo DomainError. Textos
 * literales de WD (spec-10 "Decisiones de WD sobre bordes y textos"); códigos literales de errors/CoverageErrores.ts.
 */
export const COVERAGE_ERRORS = {
  invalid: { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' },
  radius: { message: 'El radio debe estar entre 100 metros y 30 km.', code: 'RADIO_FUERA_DE_RANGO' },
  stateNotFound: { message: 'No encontramos ese estado.', code: 'ESTADO_NO_ENCONTRADO' },
  cityNotFound: { message: 'No encontramos esa ciudad.', code: 'CIUDAD_NO_ENCONTRADA' },
  circleNotFound: { message: 'No encontramos esa zona.', code: 'ZONA_NO_ENCONTRADA' },
  stateRepeated: { message: 'Ya existe un estado con ese nombre.', code: 'ESTADO_REPETIDO' },
  cityRepeated: { message: 'Ya existe una ciudad con ese nombre.', code: 'CIUDAD_REPETIDA' },
  circleRepeated: { message: 'Ya existe una zona con ese nombre.', code: 'ZONA_REPETIDA' },
  statesFull: { message: 'Ya hay 9 estados activos; desactiva uno antes.', code: 'TOPE_ESTADOS_ACTIVOS' },
  citiesFull: { message: 'Ya hay 9 ciudades activas en este estado; desactiva una antes.', code: 'TOPE_CIUDADES_ACTIVAS' }
};

/** Error que lanza Mongo al violar un índice único (lo que choca con `nameKey`). */
export function duplicateKeyError(): Error {
  return Object.assign(new Error('E11000 duplicate key error collection: coverage index: nameKey_1'), { code: 11000 });
}
