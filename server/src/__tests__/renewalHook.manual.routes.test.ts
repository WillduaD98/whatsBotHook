// El gancho de renovación que manda una persona desde el panel (spec-55 E2), por HTTP: POST /api/chats/:waId/piloto-template
// con prox_credito_gancho, con el router, los límites, el controller y renewalHook.service reales. Frontera falsa:
// setup/clientes.setup.ts (Credit, ClienteCredito, WhatsApp, la bitácora de helpers/paymentReminderLogStore.ts y uploads
// en un tmp dir, donde viven las imágenes de los niveles) y CreditPayment (helpers/creditPaymentMocks.ts). Hoy es
// miércoles 16 de diciembre de 2026, 10:00 (México). Esperados del spec ("Bordes de E2" 5, "Respuestas de WD para E2"
// (1), (3) y (4), "Status del manual cuando falla la subida"):
// - no exige el disparo; reclama la misma fila del gancho (MANUAL) y aparta el "una sola vez": el automático ya no sale;
// - ya ENVIADO (o incierto) → se reenvía sin fila; mandándose → 409 "Este recordatorio se está mandando en este momento.";
// - sin la imagen de SU nivel (sin respaldo) → 409 "Falta la imagen del nivel {N}: súbela en 🔥 Piloto → Niveles del
//   cliente antes de mandar el gancho."; la subida falla → 502 "No se pudo subir la imagen a WhatsApp" y se suelta;
// - el tope de 3 plantillas por hora por cliente (spec-48) sigue siendo 3.
import fs from 'fs';
import path from 'path';
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);

import { clienteMocks as m, persistMessagesAs, tmpUploads, withCatalog } from './helpers/clienteModuleMocks.js';
import { SAVED_AT, SAVED_ID } from './helpers/messagesRoutesFixtures.js';
import { parseJson } from './helpers/json.js';
import { givenReminderLogRow, reminderLogRows } from './helpers/paymentReminderLogStore.js';
import type { GivenLevelNumberInput } from './helpers/loyaltyLevelTest.types.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';
import { CREDIT, PILOTO } from './helpers/pilotoFixtures.js';

const { creditPaymentDb: db, resetCreditPaymentDb } = board;
const NOW = new Date('2026-12-16T10:00:00-06:00');
const TODAY = '2026-12-16';
const NUMERO = CREDIT.numeroCredito;
const PATH = `/chats/${PILOTO.waId}/piloto-template`;
const GANCHO = { plantilla: 'prox_credito_gancho', monto: '', fecha: '', beneficio: '' };
const LEVELS_DIR = path.join(tmpUploads.uploadsPath, 'piloto', 'niveles');

/** Deja en disco la imagen del nivel 2 (el del perfil del piloto) o la de otro. */
function givenLevelImage(input: GivenLevelNumberInput): void {
  fs.mkdirSync(LEVELS_DIR, { recursive: true });
  fs.writeFileSync(path.join(LEVELS_DIR, `nivel-${input.number}.png`), Buffer.from('cofre'));
}

/** Manda el gancho desde el panel; el status y el body. */
async function sendHook() {
  const result = await panelRequest({ method: 'POST', path: PATH, json: GANCHO });
  return { status: result.status, body: result.text ? parseJson(result.text) : null };
}

/** Las filas como [día, estado, motivo, fuente, hookOnceKey]. */
function rows() {
  return reminderLogRows.map((row) => [row.day, row.status, row.reason, row.source, row.hookOnceKey ?? null]);
}

beforeEach(() => {
  resetCreditPaymentDb();
  fs.rmSync(LEVELS_DIR, { recursive: true, force: true });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  withCatalog({ clientes: [PILOTO], credits: [CREDIT] });
  persistMessagesAs({ id: SAVED_ID, createdAt: SAVED_AT });
  // Su pago vigente vence el viernes 18; sin avance cargado (el manual no exige el disparo).
  db.foundLean.mockResolvedValue({ _id: new Types.ObjectId(), numeroCredito: NUMERO, dueDay: '2026-12-18' });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('el gancho manual', () => {
  it('con la imagen de su nivel y sin gancho previo → 200, sale con la imagen y aparta el "una sola vez" (MANUAL)', async () => {
    givenLevelImage({ number: 2 });
    expect((await sendHook()).status).toBe(200);
    expect(m.uploadImageMedia).toHaveBeenCalledWith({ buffer: Buffer.from('cofre'), filename: 'nivel-2.png', mimeType: 'image/png' });
    expect(m.sendTemplate).toHaveBeenCalledTimes(1);
    expect(rows()).toStrictEqual([[TODAY, 'ENVIADO', null, 'MANUAL', NUMERO]]);
    expect(reminderLogRows[0]).toMatchObject({ numeroCredito: NUMERO, dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION' });
  });

  it('sin la imagen de su nivel (2), aunque el 1 tenga → 409 con el texto de WD, sin subir, mandar ni dejar fila', async () => {
    givenLevelImage({ number: 1 });
    expect(await sendHook()).toStrictEqual({ status: 409, body: {
      message: 'Falta la imagen del nivel 2: súbela en 🔥 Piloto → Niveles del cliente antes de mandar el gancho.', code: 'FALTA_IMAGEN_NIVEL'
    } });
    expect([m.uploadImageMedia.mock.calls.length, m.sendTemplate.mock.calls.length, rows()]).toStrictEqual([0, 0, []]);
  });

  it('ya ENVIADO (otro día) → se reenvía: 200, sale y la bitácora no cambia', async () => {
    givenLevelImage({ number: 2 });
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: '2026-12-11', turn: 'GANCHO_RENOVACION', day: '2026-12-14', status: 'ENVIADO', hookOnceKey: NUMERO } });
    const before = rows();
    expect((await sendHook()).status).toBe(200);
    expect([m.sendTemplate.mock.calls.length, rows()]).toStrictEqual([1, before]);
  });

  it('se está mandando (ENVIANDO) → 409 RECORDATORIO_SALIENDO, sin mandar', async () => {
    givenLevelImage({ number: 2 });
    givenReminderLogRow({ row: { numeroCredito: NUMERO, dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION', day: TODAY, status: 'ENVIANDO', hookOnceKey: NUMERO } });
    expect(await sendHook()).toStrictEqual({ status: 409, body: { message: 'Este recordatorio se está mandando en este momento.', code: 'RECORDATORIO_SALIENDO' } });
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });

  it('la subida de la imagen falla → 502 "No se pudo subir la imagen a WhatsApp"; NO_ENVIADO SUBIDA_IMAGEN_FALLO y suelto', async () => {
    givenLevelImage({ number: 2 });
    m.uploadImageMedia.mockRejectedValue(new Error('socket hang up'));
    expect(await sendHook()).toStrictEqual({ status: 502, body: { message: 'No se pudo subir la imagen a WhatsApp', code: 'SUBIDA_IMAGEN_FALLO' } });
    expect([m.sendTemplate.mock.calls.length, rows()]).toStrictEqual([0, [[TODAY, 'NO_ENVIADO', 'SUBIDA_IMAGEN_FALLO', 'MANUAL', null]]]);
  });

  it('límite 0 → 409 RENOVACION_NO_AUTORIZADA antes de todo (sin fila)', async () => {
    givenLevelImage({ number: 2 });
    withCatalog({ clientes: [{ ...PILOTO, limite: 0 }], credits: [CREDIT] });
    expect((await sendHook()).body).toMatchObject({ code: 'RENOVACION_NO_AUTORIZADA' });
    expect([m.sendTemplate.mock.calls.length, rows()]).toStrictEqual([0, []]);
  });

  it('el crédito no tiene cartera → sale sin fila', async () => {
    givenLevelImage({ number: 2 });
    db.foundLean.mockResolvedValue(null);
    expect((await sendHook()).status).toBe(200);
    expect([m.sendTemplate.mock.calls.length, rows()]).toStrictEqual([1, []]);
  });
});

// spec-48 (tope de 3 plantillas por hora por cliente) con el gancho manual (spec-55 E2: "Cuenta para el tope de 3 por
// hora"): cada envío cuenta una vez. Gancho y dos reenvíos (10 s entre cada uno, por el doble clic) salen; el 4º → 429.
describe('el tope de 3 plantillas por hora con el gancho manual', () => {
  it('3 ganchos en la hora salen; el 4º → 429', async () => {
    givenLevelImage({ number: 2 });
    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      vi.setSystemTime(new Date(NOW.getTime() + attempt * 10_000));
      statuses.push((await sendHook()).status);
    }
    expect(statuses).toStrictEqual([200, 200, 200, 429]);
  });
});
