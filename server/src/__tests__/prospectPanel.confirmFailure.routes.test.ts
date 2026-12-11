// POST /api/prospects/:id/confirm cuando C2 no sale o falla lo que sigue (spec-12, "Decisiones de WD sobre los
// hallazgos del Revisor", punto 1, con la precisión aprobada por WD 2026-12-05 "Opcion A"):
// - C2 falla y la reversa funciona → 502 PROSPECT_NOTIFY_FAILED con el texto aprobado; la solicitud vuelve a
//   AWAITING_VISIT/POR_CONFIRMAR sin visitDate, confirmedBy ni confirmedAt, y la conversación NO se suelta.
// - La reversa es `updateOne` con filtro {_id, step: "DONE", outcome: "CITA_CONFIRMADA", confirmedAt}: solo deshace
//   su propia confirmación. Si no la encuentra (otra confirmación con otro confirmedAt) o falla → 500 genérico.
// - C2 sale y falla soltar la conversación → 500 genérico; la cita queda confirmada y no hay reversa.
// - Después de la reversa, un reintento sí confirma.
// - Ningún log lleva el teléfono ni el texto de C2 (§22).
// Frontera falsa: setup/panelProspect.setup.ts; ruta, auth, Zod, service, flow y errorHandler corren reales.
import { describe, expect, it, vi } from 'vitest';
import { panelProspectDb } from './helpers/panelProspectDbMocks.js';
import { C2_THURSDAY_10_DEC, confirmedAs, LAST_MESSAGE_ALMOST_24H, NOW_FRIDAY_NOON_MX, PROSPECT_ID } from './helpers/panelProspectFixtures.js';
import { confirmRequest, givenConfirmable, givenNow } from './helpers/panelProspectHarness.js';
import { AWAITING_VISIT, PROSPECT_WAID } from './helpers/prospectSeeds.js';

/** Respuesta 502 cuando C2 no salió y la confirmación ya se deshizo (texto aprobado por WD). */
const NOTIFY_FAILED_BODY = {
  message: 'No pudimos avisarle al cliente por WhatsApp. La solicitud sigue pendiente; intenta confirmar de nuevo.',
  code: 'PROSPECT_NOTIFY_FAILED'
};
/** Respuesta de cualquier falla nuestra que no es de dominio (errorHandler). */
const GENERIC_500_BODY = { message: 'Error interno del servidor' };
/** Filtro de la reversa: solo la confirmación que hizo esta petición (su confirmedAt). */
const REVERT_FILTER = {
  _id: AWAITING_VISIT._id,
  step: 'DONE',
  outcome: 'CITA_CONFIRMADA',
  confirmedAt: new Date(NOW_FRIDAY_NOON_MX)
};
/** Cambio de la reversa: de vuelta a pendiente, sin los datos de la confirmación. */
const REVERT_UPDATE = {
  $set: { step: 'AWAITING_VISIT', outcome: 'POR_CONFIRMAR' },
  $unset: { visitDate: 1, confirmedBy: 1, confirmedAt: 1 }
};

/** Una solicitud por confirmar dentro de la ventana, cuya escritura condicional gana. */
function givenConfirmationWins(): void {
  givenNow({ iso: NOW_FRIDAY_NOON_MX });
  givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: LAST_MESSAGE_ALMOST_24H });
  panelProspectDb.prospect.confirmedLean.mockResolvedValue(confirmedAs({ visitDate: '2026-12-10' }));
}

describe('POST /api/prospects/:id/confirm · C2 no sale', () => {
  it('la reversa funciona → 502 PROSPECT_NOTIFY_FAILED; vuelve a pendiente y la conversación no se suelta', async () => {
    givenConfirmationWins();
    panelProspectDb.sendText.mockRejectedValue(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(502);
    expect(JSON.parse(result.text)).toStrictEqual(NOTIFY_FAILED_BODY);
    expect(panelProspectDb.prospect.updateOne).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.prospect.updateOne).toHaveBeenCalledWith(REVERT_FILTER, REVERT_UPDATE);
    expect(panelProspectDb.conversation.updateOne).not.toHaveBeenCalled();
    expect(panelProspectDb.saveOutgoingMessage).not.toHaveBeenCalled();
  });

  it('el log del error no lleva el teléfono ni el texto de C2 (§22)', async () => {
    givenConfirmationWins();
    panelProspectDb.sendText.mockRejectedValue(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    const logged: string[] = [];
    vi.spyOn(process.stdout, 'write').mockImplementation((chunk: string | Uint8Array) => logged.push(String(chunk)) > 0);
    vi.spyOn(process.stderr, 'write').mockImplementation((chunk: string | Uint8Array) => logged.push(String(chunk)) > 0);

    await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(logged.some((line) => line.includes('C2 no salió al confirmar la visita'))).toBe(true);
    expect(logged.filter((line) => line.includes(PROSPECT_WAID) || line.includes(C2_THURSDAY_10_DEC))).toStrictEqual([]);
  });

  it('la reversa va después del intento de C2', async () => {
    givenConfirmationWins();
    panelProspectDb.sendText.mockRejectedValue(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    const [sendOrder = Number.POSITIVE_INFINITY] = panelProspectDb.sendText.mock.invocationCallOrder;
    const [revertOrder = Number.NEGATIVE_INFINITY] = panelProspectDb.prospect.updateOne.mock.invocationCallOrder;
    expect(revertOrder).toBeGreaterThan(sendOrder);
  });

  it('la reversa no encuentra su confirmación (otra con otro confirmedAt) → 500 genérico y no toca nada más', async () => {
    givenConfirmationWins();
    panelProspectDb.sendText.mockRejectedValue(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 0, modifiedCount: 0 });

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(500);
    expect(JSON.parse(result.text)).toStrictEqual(GENERIC_500_BODY);
    expect(panelProspectDb.prospect.updateOne).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.prospect.updateOne).toHaveBeenCalledWith(REVERT_FILTER, REVERT_UPDATE);
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.conversation.updateOne).not.toHaveBeenCalled();
  });

  it('la reversa misma falla → 500 genérico y la conversación no se suelta', async () => {
    givenConfirmationWins();
    panelProspectDb.sendText.mockRejectedValue(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockRejectedValue(new Error('Mongo no respondió'));

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(500);
    expect(JSON.parse(result.text)).toStrictEqual(GENERIC_500_BODY);
    expect(panelProspectDb.prospect.updateOne).toHaveBeenCalledWith(REVERT_FILTER, REVERT_UPDATE);
    expect(panelProspectDb.conversation.updateOne).not.toHaveBeenCalled();
  });

  it('después de la reversa, un reintento sí confirma: 200, C2 sale y se suelta la conversación una vez', async () => {
    givenConfirmationWins();
    // Su último mensaje fue hace 1 h: el reintento 10 s después sigue dentro de la ventana de 24 h.
    givenConfirmable({ prospect: AWAITING_VISIT, lastUserInteractionAt: new Date(Date.parse(NOW_FRIDAY_NOON_MX) - 60 * 60 * 1000) });
    panelProspectDb.sendText.mockRejectedValueOnce(new Error('Meta no respondió'));
    panelProspectDb.prospect.updateOne.mockResolvedValue({ acknowledged: true, matchedCount: 1, modifiedCount: 1 });
    const first = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });
    expect(first.status).toBe(502);

    // spec-48 (decisión del Arquitecto): el clic que falla sí gasta el doble clic; el reintento llega 10 s después.
    vi.setSystemTime(Date.now() + 10_000);
    const retry = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(retry.status).toBe(200);
    expect(panelProspectDb.prospect.findOneAndUpdate).toHaveBeenCalledTimes(2);
    expect(panelProspectDb.prospect.updateOne).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(2);
    expect(panelProspectDb.saveOutgoingMessage).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.saveOutgoingMessage).toHaveBeenCalledWith({ waId: PROSPECT_WAID, text: C2_THURSDAY_10_DEC, messageId: 'wamid.OUT-C2' });
    expect(panelProspectDb.conversation.updateOne).toHaveBeenCalledTimes(1);
  });
});

describe('POST /api/prospects/:id/confirm · C2 sale y falla soltar la conversación', () => {
  it('→ 500 genérico; la cita queda confirmada y no hay reversa', async () => {
    givenConfirmationWins();
    panelProspectDb.conversation.updateOne.mockRejectedValue(new Error('Mongo no respondió'));

    const result = await confirmRequest({ id: PROSPECT_ID, body: { visitDate: '2026-12-10' } });

    expect(result.status).toBe(500);
    expect(JSON.parse(result.text)).toStrictEqual(GENERIC_500_BODY);
    expect(panelProspectDb.sendText).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.saveOutgoingMessage).toHaveBeenCalledTimes(1);
    expect(panelProspectDb.prospect.updateOne).not.toHaveBeenCalled();
  });
});
