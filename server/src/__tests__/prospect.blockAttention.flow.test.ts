// Detección de morosos con el desbloqueo manual (spec-35 ronda 3, WD 2026-12-10), por la entrada real del flujo de
// prospectos. Misma frontera falsa que prospect.block.flow.test.ts. Esperados desde el spec (puntos 7-9 y "Bordes de
// la ronda 3"):
// - desbloqueado a mano + pagos atrasados + solicitud nueva → no se bloquea: el bot sigue normal (T1 y T2), sin
//   mensaje neutro, sin cascada ni movimiento en el embudo; queda UN registro ATTENTION (CLIENTE_MOROSO, AUTO, BOT);
// - como mucho uno cada 24 h, también con dos mensajes juntos;
// - nunca bloqueado + atrasado → se bloquea, como hoy (prospect.block.flow.test.ts);
// - el log no lleva el teléfono (§22).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { contactBlockDb, givenContactBlock, storedContactBlock } from './helpers/contactBlockStore.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { loggedInfoLines } from './helpers/loggedLines.js';
import { T1_WELCOME, T2_HAS_BUSINESS } from './helpers/prospectExpectedMessages.js';
import { prospectMocks } from './helpers/prospectFlowMocks.js';
import { enterFlow, givenNow, givenWriteReturns, sentInOrder } from './helpers/prospectFlowHarness.js';
import { AT_HAS_BUSINESS, PROSPECT_WAID } from './helpers/prospectSeeds.js';

/** El teléfono del prospecto en el formato interno (52 + 10 dígitos), como lo guarda el bloqueo. */
const SAVED_WAID = '524771234567';
const NOW_ISO = '2026-12-10T13:00:00.000Z';
const NOW = new Date(NOW_ISO);
const ATTENTION = { waId: SAVED_WAID, action: 'ATTENTION', reason: 'CLIENTE_MOROSO', source: 'AUTO', note: null, actor: { kind: 'BOT' }, at: NOW };

beforeEach(() => {
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('desbloqueado a mano y con pagos atrasados · el desbloqueo manual gana', () => {
  it('solicitud nueva → no se bloquea: el bot sigue normal, sin neutro ni cascada; un registro ATTENTION y la marca', async () => {
    givenNow({ iso: NOW_ISO });
    prospectMocks.hasLatePayment.mockResolvedValue(true);
    givenContactBlock({ waId: SAVED_WAID, active: false, reason: 'CLIENTE_MOROSO', source: 'AUTO' });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
    expect([storedContactBlock({ waId: SAVED_WAID })?.active, storedContactBlock({ waId: SAVED_WAID })?.lastAttentionAt]).toStrictEqual([false, NOW]);
    expect(contactBlockDb.changes.map(({ _id, ...change }) => change)).toStrictEqual([ATTENTION]);
    expect([funnelDb.historyCreate.mock.calls, prospectMocks.metaEventUpdateMany.mock.calls, prospectMocks.conversationUpdateOne.mock.calls]).toStrictEqual([[], [], []]);
    const blockLines = loggedInfoLines().filter((line) => line.module === 'contact-block');
    expect(blockLines.map(({ reason, source }) => ({ reason, source }))).toStrictEqual([{ reason: 'CLIENTE_MOROSO', source: 'AUTO' }]);
    expect(JSON.stringify(loggedInfoLines())).not.toContain('4771234567');
  });

  it('dos mensajes juntos → un solo registro ATTENTION y ningún neutro', async () => {
    givenNow({ iso: NOW_ISO });
    prospectMocks.hasLatePayment.mockResolvedValue(true);
    givenContactBlock({ waId: SAVED_WAID, active: false });
    // Cada mensaje hace su propio upsert de la solicitud y Mongo le devuelve el documento a cada uno.
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await Promise.all([enterFlow(), enterFlow()]);
    expect(contactBlockDb.changes.map(({ action }) => action)).toStrictEqual(['ATTENTION']);
    expect(sentInOrder().filter((message) => message.kind === 'text' && message.text.startsWith('Por el momento'))).toStrictEqual([]);
  });

  it.each([
    { label: 'marcado hace 24 h menos 1 ms', last: '2026-12-09T13:00:00.001Z', expected: [] },
    { label: 'marcado hace 24 h exactas', last: '2026-12-09T13:00:00.000Z', expected: [ATTENTION] }
  ])('otra solicitud nueva, $label → registros nuevos: $expected.length', async ({ last, expected }) => {
    givenNow({ iso: NOW_ISO });
    prospectMocks.hasLatePayment.mockResolvedValue(true);
    givenContactBlock({ waId: SAVED_WAID, active: false, lastAttentionAt: new Date(last) });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect([sentInOrder(), contactBlockDb.changes.map(({ _id, ...change }) => change)]).toStrictEqual([[T1_WELCOME, T2_HAS_BUSINESS], expected]);
  });

  it('desbloqueado sin pagos atrasados → normal y sin marca', async () => {
    givenContactBlock({ waId: SAVED_WAID, active: false });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect([sentInOrder(), contactBlockDb.changes, storedContactBlock({ waId: SAVED_WAID })?.lastAttentionAt]).toStrictEqual([[T1_WELCOME, T2_HAS_BUSINESS], [], null]);
    expect(prospectMocks.hasLatePayment.mock.calls.map(([input]) => input.waId)).toStrictEqual([PROSPECT_WAID]);
  });
});
