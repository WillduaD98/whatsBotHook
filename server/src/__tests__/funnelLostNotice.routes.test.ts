// "Mover a…" → Perdido por "No cumplió condiciones" con el aviso por WhatsApp (spec-44), por HTTP con el router real.
// Frontera falsa: setup/funnel.setup.ts y setup/funnelRoutes.setup.ts (modelos, Meta con `sendText`); controller,
// services y mappers corren reales. Esperados desde el spec ("Qué se agrega", "Reglas: Tests", precisión 2 y las
// decisiones de WD que escribió el Arquitecto):
// - solo NO_CUMPLE_CONDICIONES avisa, y solo con `notify: true`; sin él → SKIPPED; cualquier otro motivo → notice null;
// - el aviso SIEMPRE es texto libre (sin plantilla, WD); la ventana de 24 h solo decide el `reason` (WINDOW_CLOSED);
// - se guarda como mensaje saliente con los efectos de un texto del panel; Meta rechaza → 200 + NOT_SENT/META_REJECTED
//   con su código y título y el mensaje "failed"; sin respuesta → 200 + NOT_SENT/SEND_FAILED, nada guardado, log sin PII;
// - primero se mueve: si el movimiento pierde (409, doble clic) no sale nada; la solicitud se cierra con el motivo.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { funnelBoardDb } from './helpers/funnelBoardDbMocks.js';
import { funnelDb } from './helpers/funnelDbMocks.js';
import { LEAD_ID, LEAD_WAID, leadAt } from './helpers/funnelFixtures.js';
import { bearerFor, funnelRequest } from './helpers/funnelRoutesHarness.js';
import type { LastMessageAtInput, LostMoveInput, LostMoveResult } from './helpers/funnelTest.types.js';
import { parseJson } from './helpers/json.js';
import { loggedLinesAt } from './helpers/loggedLines.js';
import { metaRejectionWithBody, metaTimeout } from './helpers/metaRejection.js';

const NOT_ELIGIBLE_TEXT =
  'Gracias por tu interés en Tanda Ya! 🙏 Revisamos tu solicitud y por el momento no podemos ofrecerte un crédito. ' +
  'Si más adelante cambia la situación de tu negocio, escríbenos y con gusto la revisamos de nuevo.';
const NOW = new Date('2026-12-10T18:00:00.000Z');
const MOVE_PATH = `/funnel/${LEAD_ID}/move`;
const NOT_ELIGIBLE_MOVE = { from: 'SOLICITUD_COMPLETA', to: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES' };
const MOVED_UPDATE = { acknowledged: true, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 };
const LOST_UPDATE = { acknowledged: true, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 };

/** La tarjeta en Solicitud completa y, después de moverla, en Perdido por "No cumplió condiciones". */
function givenMovableLead(): void {
  const after = leadAt({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' });
  funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'SOLICITUD_COMPLETA' })).mockResolvedValueOnce(after);
  funnelDb.leadUpdateOne.mockResolvedValue(MOVED_UPDATE);
}

/** Su último mensaje fue en esa fecha (o nunca escribió, con `null`). */
function givenLastMessageAt(input: LastMessageAtInput): void {
  const window = input.at ? { waId: LEAD_WAID, lastUserInteractionAt: input.at } : null;
  // Solo la lectura de la ventana (proyecta lastUserInteractionAt); las demás lecturas de la ficha siguen sin conversación.
  funnelBoardDb.conversation.findOne.mockImplementation((_filter: object, projection?: object) => ({
    lean: () => Promise.resolve(projection && 'lastUserInteractionAt' in projection ? window : null)
  }));
}

/** Lo que respondió la ruta: status y el aviso. */
async function moveWith(input: LostMoveInput): Promise<LostMoveResult> {
  const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: input.json });
  return { status: result.status, notice: parseJson(result.text).notice };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  funnelBoardDb.sendText.mockResolvedValue('wamid.AVISO');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('qué movimiento avisa', () => {
  it('No cumplió condiciones sin notify ("Mover sin avisar") → SKIPPED, sin llamar a Meta ni guardar', async () => {
    givenMovableLead();
    expect(await moveWith({ json: NOT_ELIGIBLE_MOVE })).toStrictEqual({ status: 200, notice: { status: 'SKIPPED', reason: null, metaCode: null, metaTitle: null } });
    expect([funnelBoardDb.sendText.mock.calls, funnelBoardDb.messageCreate.mock.calls]).toStrictEqual([[], []]);
  });

  it('notify false → igual que "Mover sin avisar"', async () => {
    givenMovableLead();
    expect(await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: false } })).toStrictEqual({ status: 200, notice: { status: 'SKIPPED', reason: null, metaCode: null, metaTitle: null } });
    expect(funnelBoardDb.sendText).not.toHaveBeenCalled();
  });

  it('Rechazado en Buró → notice null y nada sale (WD: "los de rechazados por buró, no")', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'EN_ANALISIS' }))
      .mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'RECHAZADO_BURO', stageBeforeLost: 'EN_ANALISIS' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED_UPDATE);
    expect(await moveWith({ json: { from: 'EN_ANALISIS', to: 'PERDIDO', lostReason: 'RECHAZADO_BURO' } })).toStrictEqual({ status: 200, notice: null });
    expect([funnelBoardDb.sendText.mock.calls, funnelBoardDb.prospectUpdateOne.mock.calls]).toStrictEqual([[], []]);
  });

  it('Rechazado en Buró con notify → 400, sin mover ni mandar', async () => {
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { from: 'EN_ANALISIS', to: 'PERDIDO', lostReason: 'RECHAZADO_BURO', notify: true } });
    expect([result.status, funnelDb.leadUpdateOne.mock.calls, funnelBoardDb.sendText.mock.calls]).toStrictEqual([400, [], []]);
  });
});

describe('Avisarle por WhatsApp', () => {
  it('ventana abierta (escribió hace menos de 24 h) → texto libre con el texto aprobado; SENT sin reason', async () => {
    givenMovableLead();
    givenLastMessageAt({ at: new Date('2026-12-10T10:00:00.000Z') });
    expect(await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } })).toStrictEqual({ status: 200, notice: { status: 'SENT', reason: null, metaCode: null, metaTitle: null } });
    expect(funnelBoardDb.sendText.mock.calls).toStrictEqual([[{ to: LEAD_WAID, text: NOT_ELIGIBLE_TEXT }]]);
  });

  it('se guarda como mensaje saliente con el id de Meta y los efectos de un texto del panel (respuesta y actividad del equipo)', async () => {
    givenMovableLead();
    givenLastMessageAt({ at: new Date('2026-12-10T10:00:00.000Z') });
    await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } });
    expect(funnelBoardDb.messageCreate.mock.calls).toStrictEqual([[{
      waId: LEAD_WAID, direction: 'outgoing', status: 'sent', messageId: 'wamid.AVISO', type: 'text', metadata: null, text: NOT_ELIGIBLE_TEXT
    }]]);
    expect(funnelBoardDb.conversation.updateOne.mock.calls).toEqual(expect.arrayContaining([
      [{ waId: LEAD_WAID, attention: { $type: 'object' } }, { $set: { 'attention.lastPanelReplyAt': NOW } }],
      [{ waId: LEAD_WAID }, { $set: { lastTeamMessageAt: NOW } }]
    ]));
  });

  it.each([
    { label: 'exactamente 24 h desde su último mensaje', at: new Date('2026-12-09T18:00:00.000Z') },
    { label: 'más de 24 h', at: new Date('2026-12-01T18:00:00.000Z') },
    { label: 'nunca escribió', at: null }
  ])('ventana cerrada ($label) → SÍ se manda el texto (WD, sin plantilla); SENT con reason WINDOW_CLOSED', async ({ at }) => {
    givenMovableLead();
    givenLastMessageAt({ at });
    expect(await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } })).toStrictEqual({ status: 200, notice: { status: 'SENT', reason: 'WINDOW_CLOSED', metaCode: null, metaTitle: null } });
    expect(funnelBoardDb.sendText.mock.calls).toStrictEqual([[{ to: LEAD_WAID, text: NOT_ELIGIBLE_TEXT }]]);
    expect(funnelBoardDb.messageCreate).toHaveBeenCalledTimes(1);
  });

  it('Meta lo rechaza (131047, ventana cerrada) → 200, NOT_SENT/META_REJECTED con código y título; el mensaje queda "failed"', async () => {
    givenMovableLead();
    funnelBoardDb.sendText.mockRejectedValue(metaRejectionWithBody({
      data: { error: { code: 131047, message: 'Re-engagement message', error_user_title: 'Mensaje de reactivación', error_data: { details: 'More than 24 hours have passed' } } }
    }));
    expect(await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } })).toStrictEqual({
      status: 200, notice: { status: 'NOT_SENT', reason: 'META_REJECTED', metaCode: 131047, metaTitle: 'Mensaje de reactivación' }
    });
    expect(funnelBoardDb.messageCreate.mock.calls).toStrictEqual([[expect.objectContaining({
      waId: LEAD_WAID, direction: 'outgoing', status: 'failed', text: NOT_ELIGIBLE_TEXT,
      deliveryError: { code: 131047, title: 'Mensaje de reactivación', details: 'More than 24 hours have passed' }
    })]]);
  });

  it('Meta no responde (timeout) → 200, NOT_SENT/SEND_FAILED sin códigos; nada guardado; el warn sin teléfono ni texto', async () => {
    givenMovableLead();
    funnelBoardDb.sendText.mockRejectedValue(metaTimeout());
    expect(await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } })).toStrictEqual({
      status: 200, notice: { status: 'NOT_SENT', reason: 'SEND_FAILED', metaCode: null, metaTitle: null }
    });
    expect(funnelBoardDb.messageCreate).not.toHaveBeenCalled();
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toHaveLength(1);
    expect(JSON.stringify(warns)).not.toMatch(/5512345678|Revisamos tu solicitud/);
  });

  it('Meta rechaza pero falla guardar el "failed" (BD) → 500: es falla nuestra, no un "no se pudo enviar"', async () => {
    givenMovableLead();
    funnelBoardDb.sendText.mockRejectedValue(metaRejectionWithBody({ data: { error: { code: 131047, message: 'Re-engagement message' } } }));
    funnelBoardDb.messageCreate.mockRejectedValueOnce(new Error('Mongo caído'));
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { ...NOT_ELIGIBLE_MOVE, notify: true } });
    expect(result.status).toBe(500);
  });

  it('lead sin solicitud (el cierre no encuentra Prospect) → solo el aviso: SENT', async () => {
    givenMovableLead();
    funnelBoardDb.prospectUpdateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });
    givenLastMessageAt({ at: new Date('2026-12-10T10:00:00.000Z') });
    expect(await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } })).toStrictEqual({ status: 200, notice: { status: 'SENT', reason: null, metaCode: null, metaTitle: null } });
    expect(funnelBoardDb.sendText).toHaveBeenCalledTimes(1);
  });
});

describe('el movimiento va primero', () => {
  it('la tarjeta ya no está en la etapa que vio el panel → 409, sin cerrar la solicitud ni mandar', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'EN_ANALISIS' }));
    const result = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { ...NOT_ELIGIBLE_MOVE, notify: true } });
    expect([result.status, funnelBoardDb.prospectUpdateOne.mock.calls, funnelBoardDb.sendText.mock.calls]).toStrictEqual([409, [], []]);
  });

  it('dos usuarios a la vez: el segundo pierde la escritura condicional → 409 y UN solo aviso', async () => {
    const before = leadAt({ stage: 'SOLICITUD_COMPLETA' });
    funnelDb.leadByIdLean.mockResolvedValueOnce(before)
      .mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' }))
      .mockResolvedValueOnce(before);
    funnelDb.leadUpdateOne.mockResolvedValueOnce(MOVED_UPDATE).mockResolvedValueOnce(LOST_UPDATE);
    const first = await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } });
    const authorization = bearerFor({ username: 'otro-usuario' });
    const second = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { ...NOT_ELIGIBLE_MOVE, notify: true }, authorization });
    expect([first.status, second.status, funnelBoardDb.sendText.mock.calls.length]).toStrictEqual([200, 409, 1]);
  });

  it('spec-48 (cambio declarado, M4.1): doble clic del mismo usuario → el segundo se corta antes con 429; un solo aviso', async () => {
    givenMovableLead();
    const first = await moveWith({ json: { ...NOT_ELIGIBLE_MOVE, notify: true } });
    const second = await funnelRequest({ method: 'POST', path: MOVE_PATH, json: { ...NOT_ELIGIBLE_MOVE, notify: true } });
    expect([first.status, second.status, JSON.parse(second.text)]).toStrictEqual([200, 429, { message: 'Vas muy rápido. Espera 10 segundos y vuelve a intentar.', code: 'DEMASIADOS_INTENTOS', retryAfterSeconds: 10 }]);
    expect(funnelBoardDb.sendText).toHaveBeenCalledTimes(1);
  });

  it('la solicitud se cierra con el motivo: escritura condicional (solo si se puede cerrar), guarda cómo iba y limpia el tope de 24 h', async () => {
    givenMovableLead();
    await moveWith({ json: NOT_ELIGIBLE_MOVE });
    expect(funnelBoardDb.prospectUpdateOne.mock.calls).toStrictEqual([[
      {
        waId: LEAD_WAID,
        $or: [{ outcome: { $in: ['EN_CURSO', 'POR_CONFIRMAR'] } }, { outcome: 'CITA_CONFIRMADA', visitDate: { $gte: '2026-12-10' } }]
      },
      [{ $set: { outcomeBeforeLost: '$outcome', outcome: 'NO_CUMPLE_CONDICIONES', closedReplyAt: null } }],
      { updatePipeline: true }
    ]]);
  });
});

describe('R1 · sacarlo de Perdido por No cumplió condiciones', () => {
  it('a otra etapa → su solicitud vuelve a como iba y el tope de 24 h se borra; notice null', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA' }))
      .mockResolvedValueOnce(leadAt({ stage: 'SOLICITUD_COMPLETA' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED_UPDATE);
    expect(await moveWith({ json: { from: 'PERDIDO', to: 'SOLICITUD_COMPLETA' } })).toStrictEqual({ status: 200, notice: null });
    expect(funnelBoardDb.prospectUpdateOne.mock.calls).toStrictEqual([[
      { waId: LEAD_WAID, outcome: 'NO_CUMPLE_CONDICIONES', outcomeBeforeLost: { $ne: null } },
      [{ $set: { outcome: '$outcomeBeforeLost', outcomeBeforeLost: null, closedReplyAt: null } }],
      { updatePipeline: true }
    ]]);
  });

  it('sacar de Perdido a uno con otro motivo → no toca la solicitud', async () => {
    funnelDb.leadByIdLean.mockResolvedValueOnce(leadAt({ stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CALIFICANDO' }))
      .mockResolvedValueOnce(leadAt({ stage: 'CALIFICANDO' }));
    funnelDb.leadUpdateOne.mockResolvedValue(MOVED_UPDATE);
    await moveWith({ json: { from: 'PERDIDO', to: 'CALIFICANDO' } });
    expect(funnelBoardDb.prospectUpdateOne).not.toHaveBeenCalled();
  });
});
