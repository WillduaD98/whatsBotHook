// "Por confirmar" dentro del embudo (spec-36): la marca de cada tarjeta y el contador "N por confirmar" de la
// respuesta del tablero (GET /api/funnel?tab=…). Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts;
// router, service, pipelines y mappers corren reales. Esperados desde el spec ("Decisiones del Arquitecto" 2 y 3,
// "Contador: forma y qué cuenta"):
// - `pendingConfirmation: { lastUserInteractionAt: ISO | null } | null`: no es null solo si su solicitud está
//   POR_CONFIRMAR y la tarjeta no está en Perdido; lleva la fecha de su último mensaje (con la ventana abierta o ya
//   cerrada: el panel calcula lo que queda) o null si no hay;
// - `pendingConfirmationCount` en la raíz: las tarjetas de la pestaña que llevarían la marca, sin el tope por columna;
//   Perdidos siempre 0; otra pestaña no cuenta.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { funnelBoardDb, givenAttentionTab } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { MarksOfInput, ProspectOfInput } from './helpers/funnelTest.types.js';

const PROSPECT_STAGES = ['NUEVO', 'CALIFICANDO', 'SOLICITUD_COMPLETA', 'CITA_AGENDADA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO'];
const OPEN_WINDOW_AT = new Date('2026-12-09T10:00:00.000Z');
const CLOSED_WINDOW_AT = new Date('2026-12-01T10:00:00.000Z');
const WAIDS = { open: LEAD_WAID, closed: '525511110002', noMessage: '525511110003', inProgress: '525511110004', confirmed: '525511110005' };

/** El paso en que la app deja la solicitud con cada estado: a medias, esperando su visita, o ya con la cita confirmada. */
const STEP_BY_OUTCOME: Readonly<Record<string, string>> = { EN_CURSO: 'TERM', POR_CONFIRMAR: 'AWAITING_VISIT', CITA_CONFIRMADA: 'DONE' };

/** Lo que el tablero lee del prospecto de cada tarjeta (con su `outcome`, spec-36). */
function prospectOf(input: ProspectOfInput) {
  return { waId: input.waId, step: STEP_BY_OUTCOME[input.outcome], outcome: input.outcome };
}

/** Las tarjetas que la respuesta trae en esa columna: teléfono y marca. */
function marksOf(input: MarksOfInput) {
  const column = JSON.parse(input.text).columns.find((candidate: { key: string }) => candidate.key === input.key);
  return column.items.map((card: object) => [Reflect.get(card, 'waId'), Reflect.get(card, 'pendingConfirmation')]);
}

describe('la marca "Por confirmar" de cada tarjeta', () => {
  it('POR_CONFIRMAR con ventana abierta, cerrada o sin mensaje → la marca con su fecha (o null); EN_CURSO y CITA_CONFIRMADA → sin marca', async () => {
    const leads = Object.values(WAIDS).map((waId) => ({ ...leadAt({ stage: 'SOLICITUD_COMPLETA' }), _id: new Types.ObjectId(), waId }));
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'SOLICITUD_COMPLETA', count: leads.length, leads }]);
    funnelBoardDb.prospectNamesLean.mockResolvedValue([
      prospectOf({ waId: WAIDS.open, outcome: 'POR_CONFIRMAR' }),
      prospectOf({ waId: WAIDS.closed, outcome: 'POR_CONFIRMAR' }),
      prospectOf({ waId: WAIDS.noMessage, outcome: 'POR_CONFIRMAR' }),
      prospectOf({ waId: WAIDS.inProgress, outcome: 'EN_CURSO' }),
      prospectOf({ waId: WAIDS.confirmed, outcome: 'CITA_CONFIRMADA' })
    ]);
    funnelBoardDb.conversation.refsLean.mockResolvedValue([
      { _id: new Types.ObjectId(), waId: WAIDS.open, lastUserInteractionAt: OPEN_WINDOW_AT },
      { _id: new Types.ObjectId(), waId: WAIDS.closed, lastUserInteractionAt: CLOSED_WINDOW_AT },
      { _id: new Types.ObjectId(), waId: WAIDS.inProgress, lastUserInteractionAt: OPEN_WINDOW_AT }
    ]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    expect(marksOf({ text: result.text, key: 'SOLICITUD_COMPLETA' })).toStrictEqual([
      [WAIDS.open, { lastUserInteractionAt: '2026-12-09T10:00:00.000Z' }],
      [WAIDS.closed, { lastUserInteractionAt: '2026-12-01T10:00:00.000Z' }],
      [WAIDS.noMessage, { lastUserInteractionAt: null }],
      [WAIDS.inProgress, null],
      [WAIDS.confirmed, null]
    ]);
  });

  it('en Perdido con la solicitud POR_CONFIRMAR → sin marca; el contador de Perdidos es 0 y no se consulta', async () => {
    const lost = leadAt({ stage: 'PERDIDO', lostReason: 'NO_CONTESTA', stageBeforeLost: 'SOLICITUD_COMPLETA' });
    funnelDb.leadAggregate.mockResolvedValue([{ _id: 'NO_CONTESTA', count: 1, leads: [lost] }]);
    funnelBoardDb.prospectNamesLean.mockResolvedValue([prospectOf({ waId: LEAD_WAID, outcome: 'POR_CONFIRMAR' })]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=perdidos' });
    expect(marksOf({ text: result.text, key: 'NO_CONTESTA' })).toStrictEqual([[LEAD_WAID, null]]);
    expect(JSON.parse(result.text).pendingConfirmationCount).toBe(0);
    expect([funnelDb.leadAwaitingCountAggregate.mock.calls, funnelBoardDb.prospectCountDocuments.mock.calls]).toStrictEqual([[], []]);
  });
});

describe('el contador "N por confirmar" de cada pestaña', () => {
  it('Prospectos: cuenta en las 7 etapas de la pestaña (no Perdido), las POR_CONFIRMAR, sin tope: 250 → 250', async () => {
    funnelDb.leadAwaitingCountAggregate.mockResolvedValue([{ count: 250 }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    expect(JSON.parse(result.text).pendingConfirmationCount).toBe(250);
    const [pipeline] = funnelDb.leadAwaitingCountAggregate.mock.calls[0] ?? [];
    expect(pipeline?.[0]).toStrictEqual({ $match: { stage: { $in: PROSPECT_STAGES } } });
    expect(JSON.stringify(pipeline)).toContain('"from":"prospects"');
    expect(JSON.stringify(pipeline)).toContain('"POR_CONFIRMAR"');
    expect(JSON.stringify(pipeline)).not.toMatch(/\$limit|\$slice/);
  });

  it('Prospectos sin ninguna por confirmar → 0', async () => {
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=prospectos' });
    expect(JSON.parse(result.text).pendingConfirmationCount).toBe(0);
  });

  it('Clientes: Crédito colocado y los clientes cargados por confirmar, cada uno una vez (2 + 3 → 5)', async () => {
    funnelDb.leadAwaitingCountAggregate.mockResolvedValue([{ count: 2 }]);
    funnelBoardDb.loadedAwaitingCountAggregate.mockResolvedValue([{ count: 3 }]);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=clientes' });
    expect(JSON.parse(result.text).pendingConfirmationCount).toBe(5);
    expect(funnelDb.leadAwaitingCountAggregate.mock.calls[0]?.[0][0]).toStrictEqual({ $match: { stage: { $in: ['CREDITO_COLOCADO'] } } });
  });

  it('Atención personalizada: de todas sus conversaciones, las POR_CONFIRMAR sin las de quien está en Perdido', async () => {
    const waIds = ['525511110010', '525511110011', '525511110012'];
    givenAttentionTab({ waIds, withPending: [] });
    funnelDb.leadsLean.mockResolvedValue([
      { ...leadAt({ stage: 'CALIFICANDO' }), _id: new Types.ObjectId(), waId: '525511110010' },
      { ...leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CALIFICANDO' }), _id: new Types.ObjectId(), waId: '525511110011' }
    ]);
    funnelBoardDb.prospectCountDocuments.mockResolvedValue(2);
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=asesor' });
    expect(JSON.parse(result.text).pendingConfirmationCount).toBe(2);
    expect(funnelBoardDb.prospectCountDocuments.mock.calls).toStrictEqual([[{ waId: { $in: waIds, $nin: ['525511110011'] }, outcome: 'POR_CONFIRMAR' }]]);
  });

  it('Atención personalizada sin conversaciones → 0 sin consultar', async () => {
    const result = await funnelRequest({ method: 'GET', path: '/funnel?tab=asesor' });
    expect([JSON.parse(result.text).pendingConfirmationCount, funnelBoardDb.prospectCountDocuments.mock.calls]).toStrictEqual([0, []]);
  });
});
