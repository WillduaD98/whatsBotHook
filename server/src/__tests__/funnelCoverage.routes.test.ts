// Ciudad y zona de cobertura con el punto del negocio en la tarjeta del embudo (spec-32), por HTTP: GET /api/funnel y
// la ficha GET /api/funnel/:id. Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts (spec-32 suma
// CoverageCircle); router de /api, requireAuth, services, mappers y errorHandler corren reales. Esperados desde spec-32
// (WD 2026-12-09: "puedes mejor que me diga la ciudad de la cobertura" y "en todas las columnas donde hoy sale esa
// línea") y sus "Casos de borde" (Arquitecto): la ciudad de la zona donde cayó (aunque eligiera otra), la elegida si la
// zona ya no existe, los 3 en null sin ubicación, y UNA sola lectura de zonas por tablero (por _id, sin filtrar activas).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt, leadOf } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { FunnelProspectSummaryLean } from '../types/funnelBoard.types.js';
import type { BoardCoverageSummary, BoardResponseFixture, ColumnsOfInput, ProspectInZoneInput } from './helpers/funnelTest.types.js';

const LEON_ID = '64b7f0c2a1b2c3d4e5f61101';
const SILAO_ID = '64b7f0c2a1b2c3d4e5f61102';
const CENTRO_ID = '64b7f0c2a1b2c3d4e5f62001';
const DELETED_ZONE_ID = '64b7f0c2a1b2c3d4e5f62099';
const POINT = { lat: 20.944, lng: -101.428 };
const NO_COVERAGE = { coverageCityName: null, coverageZoneName: null, businessLocation: null };
/** La zona Centro de Silao, como la lee la consulta de zonas (nombre y ciudad). */
const CENTRO = { _id: new Types.ObjectId(CENTRO_ID), name: 'Col. Centro', cityId: new Types.ObjectId(SILAO_ID) };

/** Eligió León, mandó su ubicación y cayó en esa zona (lo que lee el resumen de la tarjeta). */
function prospectInZone(input: ProspectInZoneInput): FunnelProspectSummaryLean {
  const { waId, matchedCircleId } = input;
  return { waId, step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR', cityId: new Types.ObjectId(LEON_ID), matchedCircleId: new Types.ObjectId(matchedCircleId), location: POINT };
}

/** Las tarjetas de la respuesta como [teléfono, su línea de cobertura], en el orden de las columnas. */
function coverageOf(input: ColumnsOfInput): BoardCoverageSummary[] {
  const body: BoardResponseFixture = JSON.parse(input.text);
  return body.columns.flatMap((column) => column.items.map((item): BoardCoverageSummary => [
    item.waId,
    { coverageCityName: item.prospect.coverageCityName, coverageZoneName: item.prospect.coverageZoneName, businessLocation: item.prospect.businessLocation }
  ]));
}

describe('GET /api/funnel?tab=prospectos · ciudad, zona y punto en la tarjeta (spec-32)', () => {
  it('ciudad de la zona donde cayó, la elegida si la zona ya no existe, null sin ubicación; una sola lectura de zonas y de ciudades', async () => {
    // En dos columnas distintas: la línea sale en todas, no solo en las de spec-30.
    funnelDb.leadAggregate.mockResolvedValue([
      { _id: 'SOLICITUD_COMPLETA', count: 2, leads: [leadOf({ waId: '525511111111', stage: 'SOLICITUD_COMPLETA' }), leadOf({ waId: '525522222222', stage: 'SOLICITUD_COMPLETA' })] },
      { _id: 'CALIFICANDO', count: 2, leads: [leadOf({ waId: '525533333333', stage: 'CALIFICANDO' }), leadOf({ waId: '525544444444', stage: 'CALIFICANDO' })] }
    ]);
    funnelBoardDb.prospectNamesLean.mockResolvedValue([
      prospectInZone({ waId: '525511111111', matchedCircleId: CENTRO_ID }),
      prospectInZone({ waId: '525522222222', matchedCircleId: CENTRO_ID }),
      prospectInZone({ waId: '525533333333', matchedCircleId: DELETED_ZONE_ID }),
      // Eligió León pero todavía no manda su ubicación (caso (a)).
      { waId: '525544444444', step: 'LOCATION', cityId: new Types.ObjectId(LEON_ID) }
    ]);
    // La zona borrada no regresa de la consulta.
    funnelBoardDb.circlesLean.mockResolvedValue([CENTRO]);
    funnelBoardDb.cityNamesLean.mockResolvedValue([{ _id: new Types.ObjectId(LEON_ID), name: 'León' }, { _id: new Types.ObjectId(SILAO_ID), name: 'Silao' }]);

    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });

    expect(coverageOf({ text: result.text })).toStrictEqual([
      // Las columnas salen en el orden del tablero: CALIFICANDO antes que SOLICITUD_COMPLETA.
      ['525533333333', { coverageCityName: 'León', coverageZoneName: null, businessLocation: { lat: 20.944, lng: -101.428 } }],
      ['525544444444', NO_COVERAGE],
      ['525511111111', { coverageCityName: 'Silao', coverageZoneName: 'Col. Centro', businessLocation: { lat: 20.944, lng: -101.428 } }],
      ['525522222222', { coverageCityName: 'Silao', coverageZoneName: 'Col. Centro', businessLocation: { lat: 20.944, lng: -101.428 } }]
    ]);
    expect(funnelBoardDb.circleFind.mock.calls).toStrictEqual([[{ _id: { $in: [CENTRO_ID, DELETED_ZONE_ID] } }, { name: 1, cityId: 1 }]]);
    expect(funnelBoardDb.cityFind).toHaveBeenCalledTimes(1);
  });

  it('ninguna tarjeta cayó en una zona → no lee zonas', async () => {
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'CALIFICANDO', count: 1, leads: [leadAt({ stage: 'CALIFICANDO' })] }]);
    funnelBoardDb.prospectNamesLean.mockResolvedValue([{ waId: LEAD_WAID, step: 'LOCATION', cityId: new Types.ObjectId(LEON_ID) }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    expect(coverageOf({ text: result.text })).toStrictEqual([[LEAD_WAID, NO_COVERAGE]]);
    expect(funnelBoardDb.circleFind).not.toHaveBeenCalled();
  });
});

describe('GET /api/funnel/:id · la tarjeta de la ficha también trae su cobertura (spec-32)', () => {
  it('cayó en la zona Centro de Silao → ciudad, zona y punto en card.prospect', async () => {
    funnelDb.leadByIdLean.mockResolvedValue(leadAt({ stage: 'CITA_AGENDADA' }));
    funnelBoardDb.prospectNamesLean.mockResolvedValue([prospectInZone({ waId: LEAD_WAID, matchedCircleId: CENTRO_ID })]);
    funnelBoardDb.circlesLean.mockResolvedValue([CENTRO]);
    funnelBoardDb.cityNamesLean.mockResolvedValue([{ _id: new Types.ObjectId(SILAO_ID), name: 'Silao' }]);
    const body = JSON.parse((await funnelRequest({ method: 'GET', path: `/funnel/${LEAD_ID}` })).text);
    expect(body.card.prospect).toMatchObject({ coverageCityName: 'Silao', coverageZoneName: 'Col. Centro', businessLocation: { lat: 20.944, lng: -101.428 } });
  });
});
