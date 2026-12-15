// El "una sola vez ENVIADO por crédito" del gancho de renovación en la bitácora (spec-55 E2, paymentReminderLog.service)
// sobre la BD falsa de helpers/paymentReminderLogStore.ts, con el índice único parcial de `hookOnceKey` como el de
// Mongo. Esperados del spec ("Bordes de E2" 1 y 5, "Inventario de E2" y correcciones del Revisor):
// - solo el reclamo del gancho aparta `hookOnceKey` (= numeroCredito); otra fila del crédito con él → el reclamo falla;
// - ENVIADO y ENVIO_INCIERTO lo conservan; NO_ENVIADO con un motivo que se reintenta (subida fallida, falta la imagen,
//   rechazo de Meta) y el regreso a PENDIENTE por el tope lo sueltan;
// - el gancho manual reclama la misma fila (fuente MANUAL) y aparta igual;
// - "falta la imagen del nivel" guarda el nivel en su propio campo (`level`).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = await vi.hoisted(async () => import('./helpers/paymentReminderLogStore.js'));
vi.mock('../models/PaymentReminderLog.js', () => store.fakePaymentReminderLogModule);
vi.mock('../services/dueReminder.service.js', () => ({ sendPreparedToMeta: vi.fn() }));

import { PilotoError } from '../errors/PilotoErrores.js';
import {
  claimManualReminder,
  claimReminder,
  finishReminder,
  markReminderPending,
  readHookOnceCredits,
  readHookOnceStatus,
  recordReminderNotSent,
  returnReminderToPending,
  runClaimedSend
} from '../services/paymentReminderLog.service.js';
import { givenReminderLogRow, reminderLogRows, resetReminderLog } from './helpers/paymentReminderLogStore.js';

const NOW = new Date('2026-12-16T15:00:00.000Z');
const HOOK = { numeroCredito: '000777', dueDay: '2026-12-18', turn: 'GANCHO_RENOVACION', day: '2026-12-16' } as const;
/** El gancho del mismo crédito un día hábil después. */
const HOOK_NEXT_DAY = { ...HOOK, day: '2026-12-17' } as const;
const PAYMENT_TURN = { numeroCredito: '000777', dueDay: '2026-12-18', turn: 'ANTES_2', day: '2026-12-16' } as const;

/** Las filas como [día, turno, estado, motivo, hookOnceKey]. */
function rows() {
  return reminderLogRows.map((row) => [row.day, row.turn, row.status, row.reason, row.hookOnceKey ?? null]);
}

beforeEach(() => {
  resetReminderLog();
});

describe('el reclamo aparta el gancho del crédito', () => {
  it('reclamar el gancho → ENVIANDO con hookOnceKey = el crédito; un turno de pago no aparta nada', async () => {
    expect(await claimReminder({ key: HOOK, now: NOW })).toBe(true);
    expect(await claimReminder({ key: PAYMENT_TURN, now: NOW })).toBe(true);
    expect(rows()).toStrictEqual([
      ['2026-12-16', 'GANCHO_RENOVACION', 'ENVIANDO', null, '000777'],
      ['2026-12-16', 'ANTES_2', 'ENVIANDO', null, null]
    ]);
  });

  it('otra fila del crédito ya lo tiene (ENVIADO otro día) → el reclamo falla y no escribe nada', async () => {
    givenReminderLogRow({ row: { ...HOOK, status: 'ENVIADO', hookOnceKey: '000777' } });
    expect(await claimReminder({ key: HOOK_NEXT_DAY, now: NOW })).toBe(false);
    expect(await claimManualReminder({ key: HOOK_NEXT_DAY, now: NOW })).toBe(false);
    expect(rows()).toStrictEqual([['2026-12-16', 'GANCHO_RENOVACION', 'ENVIADO', null, '000777']]);
  });

  it('el gancho manual reclama la misma fila (MANUAL) y aparta igual: el automático ya no lo toma', async () => {
    expect(await claimManualReminder({ key: HOOK, now: NOW })).toBe(true);
    expect(reminderLogRows[0]).toMatchObject({ status: 'ENVIANDO', source: 'MANUAL', hookOnceKey: '000777' });
    expect(await claimReminder({ key: HOOK_NEXT_DAY, now: NOW })).toBe(false);
  });
});

describe('cómo termina el gancho', () => {
  it.each([
    ['ENVIADO', null, '000777'],
    ['NO_ENVIADO', 'ENVIO_INCIERTO', '000777'],
    ['NO_ENVIADO', 'SUBIDA_IMAGEN_FALLO', null],
    ['NO_ENVIADO', 'FALTA_IMAGEN_NIVEL', null],
    ['NO_ENVIADO', 'META_RECHAZO', null]
  ] as const)('%s / %s → hookOnceKey %j', async (status, reason, held) => {
    await claimReminder({ key: HOOK, now: NOW });
    await finishReminder({ key: HOOK, status, reason, metaReason: null });
    expect(rows()).toStrictEqual([['2026-12-16', 'GANCHO_RENOVACION', status, reason, held]]);
  });

  it('suelto tras una subida fallida → al día siguiente se vuelve a reclamar', async () => {
    await claimReminder({ key: HOOK, now: NOW });
    await finishReminder({ key: HOOK, status: 'NO_ENVIADO', reason: 'SUBIDA_IMAGEN_FALLO', metaReason: null });
    expect(await claimReminder({ key: HOOK_NEXT_DAY, now: NOW })).toBe(true);
  });

  it('el tope por hora lo regresa a PENDIENTE y suelta el gancho', async () => {
    await claimReminder({ key: HOOK, now: NOW });
    await returnReminderToPending({ key: HOOK, reason: 'TOPE_PLANTILLAS', missingFields: [] });
    expect(rows()).toStrictEqual([['2026-12-16', 'GANCHO_RENOVACION', 'PENDIENTE', 'TOPE_PLANTILLAS', null]]);
  });

  it('runClaimedSend: sale → ENVIADO y regresa lo que dio el envío', async () => {
    await claimReminder({ key: HOOK, now: NOW });
    expect(await runClaimedSend({ key: HOOK, send: () => Promise.resolve('mensaje guardado') })).toStrictEqual({ kind: 'SENT', value: 'mensaje guardado' });
    expect(rows()).toStrictEqual([['2026-12-16', 'GANCHO_RENOVACION', 'ENVIADO', null, '000777']]);
  });

  it('runClaimedSend: la subida falla → FAILED con el error, NO_ENVIADO SUBIDA_IMAGEN_FALLO y el gancho suelto', async () => {
    await claimReminder({ key: HOOK, now: NOW });
    const error = new PilotoError({ pilotoCode: 'SUBIDA_IMAGEN_FALLO' });
    expect(await runClaimedSend({ key: HOOK, send: () => Promise.reject(error) })).toStrictEqual({
      kind: 'FAILED', error, failure: { reason: 'SUBIDA_IMAGEN_FALLO', metaReason: null }
    });
    expect(rows()).toStrictEqual([['2026-12-16', 'GANCHO_RENOVACION', 'NO_ENVIADO', 'SUBIDA_IMAGEN_FALLO', null]]);
  });
});

describe('falta la imagen del nivel: el nivel va en su campo', () => {
  it('pendiente y no enviada al cierre → level 3', async () => {
    await markReminderPending({ key: HOOK, reason: 'FALTA_IMAGEN_NIVEL', missingFields: [], level: 3 });
    await recordReminderNotSent({ key: { ...HOOK, numeroCredito: '000778' }, reason: 'FALTA_IMAGEN_NIVEL', missingFields: [], level: 3 });
    expect(reminderLogRows.map((row) => [row.status, row.reason, row.level])).toStrictEqual([
      ['PENDIENTE', 'FALTA_IMAGEN_NIVEL', 3],
      ['NO_ENVIADO', 'FALTA_IMAGEN_NIVEL', 3]
    ]);
  });

  it('al reclamarla después, el nivel se limpia', async () => {
    await markReminderPending({ key: HOOK, reason: 'FALTA_IMAGEN_NIVEL', missingFields: [], level: 3 });
    await claimReminder({ key: HOOK, now: NOW });
    expect(reminderLogRows[0]).toMatchObject({ status: 'ENVIANDO', reason: null, level: null });
  });
});

// E2 R1: cada fin de un turno deja su `level` (el del motivo FALTA_IMAGEN_NIVEL; en los demás, null).
describe('el nivel al terminar', () => {
  it('NO_ENVIADO FALTA_IMAGEN_NIVEL con level 3 → level 3; ENVIADO → null', async () => {
    await claimReminder({ key: HOOK, now: NOW });
    await finishReminder({ key: HOOK, status: 'NO_ENVIADO', reason: 'FALTA_IMAGEN_NIVEL', metaReason: null, level: 3 });
    await claimReminder({ key: PAYMENT_TURN, now: NOW });
    await finishReminder({ key: PAYMENT_TURN, status: 'ENVIADO', reason: null, metaReason: null });
    expect(reminderLogRows.map((row) => [row.turn, row.status, row.level])).toStrictEqual([
      ['GANCHO_RENOVACION', 'NO_ENVIADO', 3],
      ['ANTES_2', 'ENVIADO', null]
    ]);
  });
});

describe('lecturas del "una sola vez"', () => {
  it('readHookOnceStatus: sin gancho apartado → null; con uno ENVIADO → ENVIADO', async () => {
    expect(await readHookOnceStatus({ numeroCredito: '000777' })).toBeNull();
    givenReminderLogRow({ row: { ...HOOK, status: 'ENVIADO', hookOnceKey: '000777' } });
    expect(await readHookOnceStatus({ numeroCredito: '000777' })).toBe('ENVIADO');
  });

  it('readHookOnceCredits: de 777, 778 y 779 → solo el que lo tiene apartado (una fila NO_ENVIADO suelta no cuenta)', async () => {
    givenReminderLogRow({ row: { ...HOOK, status: 'ENVIADO', hookOnceKey: '000777' } });
    givenReminderLogRow({ row: { ...HOOK, numeroCredito: '000778', status: 'NO_ENVIADO', reason: 'SUBIDA_IMAGEN_FALLO' } });
    expect(await readHookOnceCredits({ creditNumbers: ['000777', '000778', '000779'] })).toStrictEqual(new Set(['000777']));
  });
});
