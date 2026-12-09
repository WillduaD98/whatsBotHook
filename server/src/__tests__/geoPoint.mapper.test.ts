// Tests puros de mappers/geoPoint.mapper.ts (spec-28, ronda 2: la copia del punto se unió en una sola función). Regla
// que cuidan: al panel solo salen `lat` y `lng` del subdocumento de Mongo (§18/§23, minimización), en un objeto nuevo;
// un punto que no está sale `null` (la ficha "Sin dato" y el DTO del mensaje que no es ubicación). Sin mocks.
import { describe, expect, it } from 'vitest';
import { copyGeoPoint, toGeoPointOrNull } from '../mappers/geoPoint.mapper.js';

/** Un punto como lo lee Mongo, con un campo de más que nunca debe salir al panel. */
const POINT_FROM_DB = { lat: 21.125, lng: -101.686, extra: 'no-sale' };

describe('copyGeoPoint', () => {
  it('copia solo lat y lng aunque el objeto traiga más campos', () => {
    expect(copyGeoPoint({ point: POINT_FROM_DB })).toStrictEqual({ lat: 21.125, lng: -101.686 });
  });

  it('devuelve un objeto nuevo, no la misma referencia', () => {
    const point = { lat: 21.125, lng: -101.686 };
    expect(copyGeoPoint({ point })).not.toBe(point);
  });
});

describe('toGeoPointOrNull', () => {
  it('con punto → solo lat y lng, en un objeto nuevo', () => {
    const copy = toGeoPointOrNull({ point: POINT_FROM_DB });
    expect(copy).toStrictEqual({ lat: 21.125, lng: -101.686 });
    expect(copy).not.toBe(POINT_FROM_DB);
  });

  it.each([
    { label: 'null', point: null },
    { label: 'undefined', point: undefined }
  ])('punto $label → null', ({ point }) => {
    expect(toGeoPointOrNull({ point })).toBeNull();
  });
});
