// Fixtures del bot de prospectos (spec-11): la cobertura ACTIVA tal como la devuelve `loadActiveCoverage`
// (`find({ active: true })`, cada lista ordenada por `nameKey`), con las ubicaciones de prueba de spec-10 (centro en
// León, 21.125, -101.686, puntos a distancias medidas con haversine y margen de ±1 m). Lo inactivo nunca llega en la
// lista: por eso un estado, una ciudad o una zona "inactivos" aquí se representan por su AUSENCIA de la lista, y una
// ciudad activa cuyo estado está inactivo (spec-10 lo permite) apunta a un estado que no viene. Ids ficticios.
import { Types } from 'mongoose';
import type { ActiveCoverage, CoverageCircleLean, CoverageCityLean, CoverageStateLean, GeoPoint } from '../../types/coverage.types.js';

/** Id del estado Aguascalientes (activo, sin ciudades activas: no se ofrece). */
export const AGS_ID = '64b7f0c2a1b2c3d4e5f62001';
/** Id del estado Guanajuato (activo, con ciudades). */
export const GTO_ID = '64b7f0c2a1b2c3d4e5f62002';
/** Id del estado Veracruz (activo, nombre de más de 24 caracteres). */
export const VER_ID = '64b7f0c2a1b2c3d4e5f62003';
/** Id del estado Querétaro: INACTIVO (no viene en la lista); su ciudad Celaya sí está activa. */
export const QRO_ID = '64b7f0c2a1b2c3d4e5f62009';
/** Id de la ciudad León (Guanajuato). */
export const LEON_ID = '64b7f0c2a1b2c3d4e5f62101';
/** Id de la ciudad Silao (Guanajuato). */
export const SILAO_ID = '64b7f0c2a1b2c3d4e5f62102';
/** Id de la ciudad Xalapa (Veracruz). */
export const XALAPA_ID = '64b7f0c2a1b2c3d4e5f62103';
/** Id de la ciudad Celaya: activa, pero de un estado inactivo (Querétaro, ficticio). */
export const CELAYA_ID = '64b7f0c2a1b2c3d4e5f62104';
/** Id de la ciudad Irapuato: INACTIVA (no viene en la lista); su zona sí está activa. */
export const IRAPUATO_ID = '64b7f0c2a1b2c3d4e5f62105';
/** Id de la zona "Centro" de León (con cobertura, 1 km). */
export const LEON_CENTRO_ID = '64b7f0c2a1b2c3d4e5f62201';
/** Id de la zona "Norte" de León (con cobertura, 100 m, centro a 1 001 m al norte). */
export const LEON_NORTE_ID = '64b7f0c2a1b2c3d4e5f62202';
/** Id de la zona "Aeropuerto" de Silao (revisar con asesor, 100 m, centro a 999 m al norte). */
export const SILAO_REVISAR_ID = '64b7f0c2a1b2c3d4e5f62203';
/** Id de la zona de Celaya (sin cobertura; no cuenta: su estado está inactivo). */
export const CELAYA_SIN_ID = '64b7f0c2a1b2c3d4e5f62204';
/** Id de la zona de Irapuato (sin cobertura; no cuenta: su ciudad está inactiva). */
export const IRAPUATO_SIN_ID = '64b7f0c2a1b2c3d4e5f62205';

const TIMES = { createdAt: new Date('2026-12-01T10:00:00.000Z'), updatedAt: new Date('2026-12-02T11:00:00.000Z') };

/** Centro de León (spec-10). */
export const LEON_POINT: GeoPoint = { lat: 21.125, lng: -101.686 };
/** 999 m al norte del centro de León. */
export const NORTH_999_M: GeoPoint = { lat: 21.1339842, lng: -101.686 };
/** 1 001 m al norte del centro de León. */
export const NORTH_1001_M: GeoPoint = { lat: 21.1340022, lng: -101.686 };
/** 30 001 m al norte del centro de León (fuera de todas las zonas de prueba). */
export const NORTH_30001_M: GeoPoint = { lat: 21.3948055, lng: -101.686 };

/** Aguascalientes: activo, pero sin ninguna ciudad activa. */
export const AGS_LEAN: CoverageStateLean = { _id: new Types.ObjectId(AGS_ID), name: 'Aguascalientes', nameKey: 'aguascalientes', active: true, ...TIMES };
/** Guanajuato, activo. */
export const GTO_LEAN: CoverageStateLean = { _id: new Types.ObjectId(GTO_ID), name: 'Guanajuato', nameKey: 'guanajuato', active: true, ...TIMES };
/** Veracruz, activo; su nombre (31 caracteres) pasa el tope de 24 del título de una opción de lista. */
export const VER_LEAN: CoverageStateLean = {
  _id: new Types.ObjectId(VER_ID), name: 'Veracruz de Ignacio de la Llave', nameKey: 'veracruz de ignacio de la llave', active: true, ...TIMES
};

/** León, activa (Guanajuato). */
export const LEON_LEAN: CoverageCityLean = {
  _id: new Types.ObjectId(LEON_ID), stateId: new Types.ObjectId(GTO_ID), name: 'León', nameKey: 'leon', active: true, ...TIMES
};
/** Silao, activa (Guanajuato). */
export const SILAO_LEAN: CoverageCityLean = {
  _id: new Types.ObjectId(SILAO_ID), stateId: new Types.ObjectId(GTO_ID), name: 'Silao', nameKey: 'silao', active: true, ...TIMES
};
/** Xalapa, activa (Veracruz). */
export const XALAPA_LEAN: CoverageCityLean = {
  _id: new Types.ObjectId(XALAPA_ID), stateId: new Types.ObjectId(VER_ID), name: 'Xalapa', nameKey: 'xalapa', active: true, ...TIMES
};
/** Celaya, activa, de un estado inactivo (Querétaro no viene en la lista). */
export const CELAYA_LEAN: CoverageCityLean = {
  _id: new Types.ObjectId(CELAYA_ID), stateId: new Types.ObjectId(QRO_ID), name: 'Celaya', nameKey: 'celaya', active: true, ...TIMES
};

/** "Centro" de León: con cobertura, 1 km alrededor del centro de León. */
export const LEON_CENTRO_LEAN: CoverageCircleLean = {
  _id: new Types.ObjectId(LEON_CENTRO_ID),
  cityId: new Types.ObjectId(LEON_ID),
  name: 'Centro',
  nameKey: 'centro',
  kind: 'CON_COBERTURA',
  center: LEON_POINT,
  radiusMeters: 1000,
  active: true,
  ...TIMES
};
/** "Norte" de León: con cobertura, 100 m alrededor del punto a 1 001 m (contiene el punto a 999 m: está a ~2 m). */
export const LEON_NORTE_LEAN: CoverageCircleLean = {
  _id: new Types.ObjectId(LEON_NORTE_ID),
  cityId: new Types.ObjectId(LEON_ID),
  name: 'Norte',
  nameKey: 'norte',
  kind: 'CON_COBERTURA',
  center: NORTH_1001_M,
  radiusMeters: 100,
  active: true,
  ...TIMES
};
/** "Aeropuerto" de Silao: revisar con asesor, 100 m alrededor del punto a 999 m. */
export const SILAO_REVISAR_LEAN: CoverageCircleLean = {
  _id: new Types.ObjectId(SILAO_REVISAR_ID),
  cityId: new Types.ObjectId(SILAO_ID),
  name: 'Aeropuerto',
  nameKey: 'aeropuerto',
  kind: 'REVISAR_ASESOR',
  center: NORTH_999_M,
  radiusMeters: 100,
  active: true,
  ...TIMES
};
/** Zona de Celaya: hueco sin cobertura de 1 km en el centro de León; no cuenta (su estado está inactivo). */
export const CELAYA_SIN_LEAN: CoverageCircleLean = {
  _id: new Types.ObjectId(CELAYA_SIN_ID),
  cityId: new Types.ObjectId(CELAYA_ID),
  name: 'Hueco Celaya',
  nameKey: 'hueco celaya',
  kind: 'SIN_COBERTURA',
  center: LEON_POINT,
  radiusMeters: 1000,
  active: true,
  ...TIMES
};
/** Zona de Irapuato: hueco sin cobertura de 1 km en el centro de León; no cuenta (su ciudad está inactiva). */
export const IRAPUATO_SIN_LEAN: CoverageCircleLean = {
  _id: new Types.ObjectId(IRAPUATO_SIN_ID),
  cityId: new Types.ObjectId(IRAPUATO_ID),
  name: 'Hueco Irapuato',
  nameKey: 'hueco irapuato',
  kind: 'SIN_COBERTURA',
  center: LEON_POINT,
  radiusMeters: 1000,
  active: true,
  ...TIMES
};

/**
 * Cobertura activa completa de prueba, en orden de `nameKey` como la devuelve la BD: Aguascalientes sin ciudades,
 * Guanajuato con León y Silao, Veracruz con Xalapa, y Celaya huérfana (estado inactivo).
 */
export const ACTIVE_COVERAGE: ActiveCoverage = {
  states: [AGS_LEAN, GTO_LEAN, VER_LEAN],
  cities: [CELAYA_LEAN, LEON_LEAN, SILAO_LEAN, XALAPA_LEAN],
  circles: [LEON_CENTRO_LEAN, LEON_NORTE_LEAN, SILAO_REVISAR_LEAN, CELAYA_SIN_LEAN, IRAPUATO_SIN_LEAN]
};

/** El panel no tiene nada activo. */
export const EMPTY_COVERAGE: ActiveCoverage = { states: [], cities: [], circles: [] };
