// Línea base del worker de la cola del webhook (services/webhookWorker.service.ts) ANTES de spec-14 A1: hoy no tenía tests.
// Frontera falsa: setup/webhookWorker.setup.ts (la cola en BD y processIncomingMessage); el worker corre real.
// Reglas que se fijan:
// - spec-14 ("Proceso": para el usuario el bot responde igual): un mensaje con `referral` (anuncio de Clic a WhatsApp)
//   se procesa igual que uno sin él; el mensaje llega completo, con su `referral`, a processIncomingMessage.
// - Sin fuente escrita, se fijan tal como están hoy (comentarios del propio worker; se reportan al Arquitecto):
//   - reclama el pendiente más viejo del teléfono (status pending → processing, orden por _id) y los procesa en orden
//     hasta que no queda ninguno;
//   - lee del payload `msg` y `phoneNumberId` (solo si es texto); `messageId` null → undefined;
//   - éxito → done con processedAt; falla → un intento más: al llegar a maxAttempts queda failed con lastError, si no
//     vuelve a pending y el mismo ciclo lo reintenta;
//   - un payload sin `msg` es una falla ("payload sin msg") y no llega a processIncomingMessage.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { scheduleProcessing } from '../services/webhookWorker.service.js';
import { PHONE_NUMBER_ID, REFERRAL_TEXT_MSG, TEXT_MSG, WAID } from './helpers/webhookFixtures.js';
import type { ClaimedEventFixture, DrainEventsInput } from './helpers/webhookWorkerTest.types.js';
import { workerBoundary as boundary } from './helpers/webhookWorkerMocks.js';

const EVENT_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f64001');
/** spec-25: los métodos de console espiados en cada caso (ninguno se debe llamar en un reintento ni en un FAILED). */
let consoleSpies: MockInstance[] = [];
const SECOND_EVENT_ID = new Types.ObjectId('64b7f0c2a1b2c3d4e5f64002');

/** Evento pendiente recién reclamado: el mensaje de texto, sin intentos previos y con el máximo por defecto (3). */
const CLAIMED: ClaimedEventFixture = {
  _id: EVENT_ID,
  waId: WAID,
  messageId: 'wamid.IN-1',
  payload: { msg: TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID },
  attempts: 0,
  maxAttempts: 3
};

/** Agenda al teléfono y espera a que el worker vacíe su cola (la entrega uno por uno y luego ya no hay pendientes). */
async function drainEvents(input: DrainEventsInput): Promise<void> {
  for (const event of input.events) boundary.claimNext.mockResolvedValueOnce(event);
  boundary.claimNext.mockResolvedValue(null);
  scheduleProcessing(input.waId);
  await vi.waitFor(() => expect(boundary.claimNext).toHaveBeenCalledTimes(input.events.length + 1));
  // El ciclo libera el teléfono en su `finally`: se deja correr antes del siguiente caso.
  await new Promise((resolve) => setImmediate(resolve));
}

beforeEach(() => {
  for (const fake of Object.values(boundary)) fake.mockReset();
  boundary.updateOne.mockResolvedValue({ acknowledged: true });
  boundary.processIncomingMessage.mockResolvedValue(undefined);
  consoleSpies = (['log', 'info', 'warn', 'error'] as const).map((method) => vi.spyOn(console, method).mockImplementation(() => undefined));
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('webhookWorker · procesa la cola de un teléfono', () => {
  it('reclama el pendiente más viejo del teléfono, lo procesa con su mensaje y lo marca done', async () => {
    await drainEvents({ waId: WAID, events: [CLAIMED] });

    expect(boundary.claimNext).toHaveBeenCalledWith(
      { waId: WAID, status: 'pending' },
      { $set: { status: 'processing' } },
      { sort: { _id: 1 }, returnDocument: 'after' }
    );
    expect(boundary.processIncomingMessage.mock.calls).toStrictEqual([
      [{ waId: WAID, messageId: 'wamid.IN-1', msg: TEXT_MSG, inboundPhoneNumberId: PHONE_NUMBER_ID }]
    ]);
    expect(boundary.updateOne.mock.calls).toStrictEqual([[{ _id: EVENT_ID }, { $set: { status: 'done', processedAt: expect.any(Date) } }]]);
  });

  it('spec-14: un mensaje con referral (anuncio) se procesa igual, con el mensaje completo y su referral', async () => {
    await drainEvents({ waId: WAID, events: [{ ...CLAIMED, payload: { msg: REFERRAL_TEXT_MSG, phoneNumberId: PHONE_NUMBER_ID } }] });

    expect(boundary.processIncomingMessage.mock.calls).toStrictEqual([
      [{ waId: WAID, messageId: 'wamid.IN-1', msg: REFERRAL_TEXT_MSG, inboundPhoneNumberId: PHONE_NUMBER_ID }]
    ]);
    expect(boundary.updateOne.mock.calls).toStrictEqual([[{ _id: EVENT_ID }, { $set: { status: 'done', processedAt: expect.any(Date) } }]]);
  });

  it('dos pendientes → los procesa en el orden en que la cola los entrega', async () => {
    const second = { ...CLAIMED, _id: SECOND_EVENT_ID, messageId: 'wamid.IN-2' };
    await drainEvents({ waId: WAID, events: [CLAIMED, second] });

    expect(boundary.processIncomingMessage.mock.calls.map(([call]) => call.messageId)).toStrictEqual(['wamid.IN-1', 'wamid.IN-2']);
    expect(boundary.updateOne.mock.calls.map(([filter]) => filter)).toStrictEqual([{ _id: EVENT_ID }, { _id: SECOND_EVENT_ID }]);
  });

  it('messageId null → undefined; phoneNumberId que no es texto → undefined', async () => {
    await drainEvents({ waId: WAID, events: [{ ...CLAIMED, messageId: null, payload: { msg: TEXT_MSG, phoneNumberId: 100200300400500 } }] });

    expect(boundary.processIncomingMessage.mock.calls).toStrictEqual([
      [{ waId: WAID, messageId: undefined, msg: TEXT_MSG, inboundPhoneNumberId: undefined }]
    ]);
  });
});

describe('webhookWorker · fallas y reintentos', () => {
  it.each([
    { label: 'payload sin msg', payload: { phoneNumberId: PHONE_NUMBER_ID } },
    { label: 'payload que no es objeto', payload: 'texto' }
  ])('$label → no se procesa; un intento más y vuelve a pending', async ({ payload }) => {
    await drainEvents({ waId: WAID, events: [{ ...CLAIMED, payload }] });

    expect(boundary.processIncomingMessage).not.toHaveBeenCalled();
    expect(boundary.updateOne.mock.calls).toStrictEqual([[{ _id: EVENT_ID }, { $set: { attempts: 1, status: 'pending' } }]]);
  });

  it('falla el procesamiento en el último intento (3 de 3) → failed con el texto del error', async () => {
    boundary.processIncomingMessage.mockRejectedValue(new Error('Meta caído'));
    await drainEvents({ waId: WAID, events: [{ ...CLAIMED, attempts: 2 }] });

    expect(boundary.updateOne.mock.calls).toStrictEqual([[{ _id: EVENT_ID }, { $set: { attempts: 3, status: 'failed', lastError: 'Meta caído' } }]]);
    // spec-25 punto 1 (:55): el FAILED ya no imprime el error crudo ni el waId; lastError se sigue guardando.
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });

  it('falla antes del último intento → vuelve a pending y el mismo ciclo lo vuelve a reclamar', async () => {
    boundary.processIncomingMessage.mockRejectedValueOnce(new Error('Meta caído'));
    const retried = { ...CLAIMED, attempts: 1 };
    await drainEvents({ waId: WAID, events: [CLAIMED, retried] });

    expect(boundary.processIncomingMessage).toHaveBeenCalledTimes(2);
    expect(boundary.updateOne.mock.calls).toStrictEqual([
      [{ _id: EVENT_ID }, { $set: { attempts: 1, status: 'pending' } }],
      [{ _id: EVENT_ID }, { $set: { status: 'done', processedAt: expect.any(Date) } }]
    ]);
    // spec-25 punto 1 (:58): el reintento ya no imprime nada.
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
  });
});
