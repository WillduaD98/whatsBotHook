// Ciudad y zona de cobertura de las tarjetas del embudo (mappers/funnelCoverage.mapper.ts, spec-32), sin BD.
// Esperados desde spec-32 (WD 2026-12-09: "puedes mejor que me diga la ciudad de la cobertura") y sus "Casos de borde"
// (Arquitecto, a pregunta de Tests y del Revisor):
// - cayó en una zona leída con su ciudad en el catálogo → esa ciudad y el nombre de la zona (puede no ser la que eligió);
// - la zona existe pero su ciudad ya no está en el catálogo → la ciudad elegida, conservando el nombre de la zona;
// - sin zona, o la zona ya no existe (no se leyó) → la ciudad elegida (cityNameOf; "Otro" → su texto) y zona null;
// - (a) sin ubicación → ciudad, zona y punto en null (la regla vive en toCoverageZonesByWaId); el punto, solo lat y lng.
// - una sola lectura de zonas: los ids sin repetir.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { circlePlacesOf, matchedCircleIdsOf, toCoverageDetailDto, toCoverageZonesByWaId } from '../mappers/funnelCoverage.mapper.js';
import type { FunnelProspectSummaryLean } from '../types/funnelBoard.types.js';
import type { CoverageZoneCase } from './helpers/funnelTest.types.js';

const LEON_ID = '64b7f0c2a1b2c3d4e5f61101';
const SILAO_ID = '64b7f0c2a1b2c3d4e5f61102';
const GONE_CITY_ID = '64b7f0c2a1b2c3d4e5f61199';
const CENTRO_ID = '64b7f0c2a1b2c3d4e5f62001';
const NORTE_ID = '64b7f0c2a1b2c3d4e5f62002';
const DELETED_ZONE_ID = '64b7f0c2a1b2c3d4e5f62099';
const NAMES = { stateNames: new Map(), cityNames: new Map([[LEON_ID, 'León'], [SILAO_ID, 'Silao']]) };
const POINT = { lat: 20.944, lng: -101.428 };
/** Un prospecto que ya mandó su ubicación y espera su visita (lo mínimo que lee la tarjeta). */
const AWAITING: FunnelProspectSummaryLean = { waId: '525511111111', step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR' };
/** Zonas leídas: Centro (Silao) y Norte, cuya ciudad ya no está en el catálogo. */
const CIRCLES = [
  { _id: new Types.ObjectId(CENTRO_ID), name: 'Col. Centro', cityId: new Types.ObjectId(SILAO_ID) },
  { _id: new Types.ObjectId(NORTE_ID), name: 'Zona Norte', cityId: new Types.ObjectId(GONE_CITY_ID) }
];

describe('matchedCircleIdsOf y circlePlacesOf · qué zonas y ciudades leer', () => {
  it('los ids de zona en texto, sin repetir y sin los que no cayeron en una', () => {
    const prospects: FunnelProspectSummaryLean[] = [
      { ...AWAITING, matchedCircleId: new Types.ObjectId(CENTRO_ID) },
      { ...AWAITING, waId: '525522222222', matchedCircleId: new Types.ObjectId(CENTRO_ID) },
      { ...AWAITING, waId: '525533333333', matchedCircleId: null },
      { ...AWAITING, waId: '525544444444' },
      { ...AWAITING, waId: '525555555555', matchedCircleId: new Types.ObjectId(NORTE_ID) }
    ];
    expect(matchedCircleIdsOf({ prospects })).toStrictEqual([CENTRO_ID, NORTE_ID]);
  });

  it('la ciudad de cada zona como lugar del catálogo', () => {
    expect(circlePlacesOf({ circles: CIRCLES })).toStrictEqual([{ cityId: new Types.ObjectId(SILAO_ID) }, { cityId: new Types.ObjectId(GONE_CITY_ID) }]);
  });
});

describe('toCoverageZonesByWaId · ciudad y zona por teléfono', () => {
  it.each<CoverageZoneCase>([
    {
      label: 'eligió León pero cayó en una zona de Silao → Silao y la zona',
      prospect: { ...AWAITING, cityId: new Types.ObjectId(LEON_ID), matchedCircleId: new Types.ObjectId(CENTRO_ID), location: POINT },
      zone: { cityName: 'Silao', zoneName: 'Col. Centro' }
    },
    {
      label: 'la ciudad de la zona ya no está en el catálogo → la que eligió, con el nombre de la zona',
      prospect: { ...AWAITING, cityId: new Types.ObjectId(LEON_ID), matchedCircleId: new Types.ObjectId(NORTE_ID), location: POINT },
      zone: { cityName: 'León', zoneName: 'Zona Norte' }
    },
    {
      label: 'la zona ya no existe (no se leyó) → la que eligió, sin zona',
      prospect: { ...AWAITING, cityId: new Types.ObjectId(LEON_ID), matchedCircleId: new Types.ObjectId(DELETED_ZONE_ID), location: POINT },
      zone: { cityName: 'León', zoneName: null }
    },
    {
      label: '(a) eligió León y cayó en una zona, pero no hay ubicación → ciudad y zona null',
      prospect: { ...AWAITING, cityId: new Types.ObjectId(LEON_ID), matchedCircleId: new Types.ObjectId(CENTRO_ID) },
      zone: { cityName: null, zoneName: null }
    },
    {
      label: '(a) eligió León, sin zona ni ubicación → ciudad y zona null',
      prospect: { ...AWAITING, cityId: new Types.ObjectId(LEON_ID) },
      zone: { cityName: null, zoneName: null }
    },
    {
      label: 'no cayó en una zona y eligió "Otro" → su texto, sin zona',
      prospect: { ...AWAITING, otherCityText: 'Houston', location: POINT },
      zone: { cityName: 'Houston', zoneName: null }
    }
  ])('$label', ({ prospect, zone }) => {
    expect([...toCoverageZonesByWaId({ prospects: [prospect], circles: CIRCLES, names: NAMES })]).toStrictEqual([['525511111111', zone]]);
  });
});

describe('toCoverageDetailDto · la línea de cobertura de la tarjeta', () => {
  it('con ubicación → su ciudad, su zona y el punto (solo lat y lng)', () => {
    const locationFromDb = { ...POINT, extra: 'no-sale' };
    const prospect: FunnelProspectSummaryLean = { ...AWAITING, location: locationFromDb };
    expect(toCoverageDetailDto({ prospect, coverage: { cityName: 'Silao', zoneName: 'Col. Centro' } })).toStrictEqual({
      coverageCityName: 'Silao', coverageZoneName: 'Col. Centro', businessLocation: { lat: 20.944, lng: -101.428 }
    });
  });

  // (a) Decisión del Arquitecto (opción i): la regla vive en toCoverageZonesByWaId; aquí la entrada es la que esa
  // función produce sin ubicación ({ cityName: null, zoneName: null }), no una que la app nunca arma (§13).
  it('(a) sin ubicación → la cobertura que arma la app sale en null, sin punto', () => {
    const prospect: FunnelProspectSummaryLean = { ...AWAITING, cityId: new Types.ObjectId(LEON_ID) };
    const [[, coverage = null] = []] = [...toCoverageZonesByWaId({ prospects: [prospect], circles: CIRCLES, names: NAMES })];
    expect(toCoverageDetailDto({ prospect, coverage })).toStrictEqual({ coverageCityName: null, coverageZoneName: null, businessLocation: null });
  });

  it('sin datos de cobertura → los 3 en null', () => {
    expect(toCoverageDetailDto({ prospect: AWAITING, coverage: null })).toStrictEqual({
      coverageCityName: null, coverageZoneName: null, businessLocation: null
    });
  });
});
