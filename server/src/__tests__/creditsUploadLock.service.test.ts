// La marca de "carga de créditos en curso" (spec-56 E1b-1, services/creditsUploadLock.service.ts y la regla pura
// isFlagActive), sobre la BD falsa con índice único (helpers/systemFlagStore.ts, proyecto "numeroCliente") y el reloj
// congelado. Esperados del spec ("WD aprueba (2026-12-15)", "Notas del Revisor" 1, "Bordes del Revisor" 1, borde 5):
// - vale 30 minutos desde la toma o desde el último avance (heartbeat): vigente hasta 1 ms antes, vencida justo en el
//   minuto 30;
// - se toma si está libre o vencida (y la toma reemplaza a la vencida); si otra carga la tiene vigente → ocupada;
// - solo su dueño la renueva o la suelta; una carga que avanza la conserva aunque pase de 30 minutos en total.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFlagActive } from '../mappers/systemFlag.mapper.js';
import { acquireCreditsUploadLock, isCreditsUploadLockActive, releaseCreditsUploadLock, renewCreditsUploadLock } from '../services/creditsUploadLock.service.js';
import { givenSystemFlag, storedSystemFlags } from './helpers/systemFlagStore.js';
import type { ClockAtInput } from './helpers/systemFlagStoreTest.types.js';

const T0 = new Date('2026-12-15T12:00:00.000Z');

/** Mueve el reloj a esa hora (ISO). */
function at(input: ClockAtInput): Date {
  const now = new Date(input.iso);
  vi.setSystemTime(now);
  return now;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('isFlagActive · vigente = vence después de ahora', () => {
  it.each([
    { label: 'sin marca', flag: null, active: false },
    { label: 'vence 1 ms después', flag: { expiresAt: new Date('2026-12-15T12:00:00.001Z') }, active: true },
    { label: 'vence justo ahora', flag: { expiresAt: T0 }, active: false },
    { label: 'venció hace 1 ms', flag: { expiresAt: new Date('2026-12-15T11:59:59.999Z') }, active: false }
  ])('$label → $active', ({ flag, active }) => {
    expect(isFlagActive({ flag, now: T0 })).toBe(active);
  });
});

describe('tomar la marca', () => {
  it('libre → se toma por 30 minutos con un dueño nuevo', async () => {
    const lock = await acquireCreditsUploadLock({ now: T0 });
    expect(storedSystemFlags()).toStrictEqual([{ key: 'CREDITS_UPLOAD', ownerId: lock?.ownerId, expiresAt: new Date('2026-12-15T12:30:00.000Z') }]);
    expect(typeof lock?.ownerId).toBe('string');
  });

  it('vigente 30 min menos 1 ms; vencida justo en el minuto 30', async () => {
    await acquireCreditsUploadLock({ now: T0 });
    const almost = await isCreditsUploadLockActive({ now: at({ iso: '2026-12-15T12:29:59.999Z' }) });
    const expired = await isCreditsUploadLockActive({ now: at({ iso: '2026-12-15T12:30:00.000Z' }) });
    expect([almost, expired]).toStrictEqual([true, false]);
  });

  it('otra carga la tiene vigente → ocupada (null) y la suya se queda igual', async () => {
    const other = { key: 'CREDITS_UPLOAD', ownerId: 'otra-carga', expiresAt: new Date('2026-12-15T12:00:00.001Z') };
    givenSystemFlag({ flag: other });
    expect([await acquireCreditsUploadLock({ now: T0 }), storedSystemFlags()]).toStrictEqual([null, [other]]);
  });

  it('la de otra carga ya venció (justo ahora) → se toma y la reemplaza (una sola marca)', async () => {
    givenSystemFlag({ flag: { key: 'CREDITS_UPLOAD', ownerId: 'carga-muerta', expiresAt: T0 } });
    const lock = await acquireCreditsUploadLock({ now: T0 });
    expect(storedSystemFlags()).toStrictEqual([{ key: 'CREDITS_UPLOAD', ownerId: lock?.ownerId, expiresAt: new Date('2026-12-15T12:30:00.000Z') }]);
    expect(lock?.ownerId).not.toBe('carga-muerta');
  });
});

describe('renovar y soltar', () => {
  it('una carga que avanza conserva la marca aunque pase de 30 minutos en total', async () => {
    const lock = await acquireCreditsUploadLock({ now: T0 });
    const ownerId = lock?.ownerId ?? '';
    await renewCreditsUploadLock({ ownerId, now: at({ iso: '2026-12-15T12:20:00.000Z' }) });
    await renewCreditsUploadLock({ ownerId, now: at({ iso: '2026-12-15T12:40:00.000Z' }) });
    const active = await isCreditsUploadLockActive({ now: at({ iso: '2026-12-15T13:05:00.000Z' }) });
    expect([active, storedSystemFlags()[0]?.expiresAt]).toStrictEqual([true, new Date('2026-12-15T13:10:00.000Z')]);
  });

  it('renovar la marca de otro dueño → error y no se toca', async () => {
    const other = { key: 'CREDITS_UPLOAD', ownerId: 'otra-carga', expiresAt: new Date('2026-12-15T12:10:00.000Z') };
    givenSystemFlag({ flag: other });
    await expect(renewCreditsUploadLock({ ownerId: 'yo', now: T0 })).rejects.toThrow();
    expect(storedSystemFlags()).toStrictEqual([other]);
  });

  it('soltar: la de otro dueño se queda; la propia se quita', async () => {
    const lock = await acquireCreditsUploadLock({ now: T0 });
    await releaseCreditsUploadLock({ ownerId: 'otra-carga' });
    const afterOther = storedSystemFlags().length;
    await releaseCreditsUploadLock({ ownerId: lock?.ownerId ?? '' });
    expect([afterOther, storedSystemFlags()]).toStrictEqual([1, []]);
  });
});
