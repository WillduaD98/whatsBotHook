// Fechas de la cartera semanal (utils/fecha.ts, spec-18 B1), sin BD. Esperados desde spec-18:
// - "Respuestas de WD (segunda tanda)" e "Inventario B1" (4): la fecha del CSV es día/mes/año, siempre día primero, con
//   año de 4 o de 2 dígitos ("07/12/26" → 2026) y día o mes de 1 o 2 dígitos; otro formato no se acepta. "Motivos
//   exactos" (2): una fecha con forma válida que no existe ("31/02/2026") tampoco.
// - Regla 2 y "Respuestas" (regla 2): el siguiente pago es la fecha normal + 7 días; si cae en festivo oficial pasa al
//   siguiente día hábil (`isBusinessDayInMexico`, decisión 2) y la semana siguiente se calcula desde la fecha normal.
//   "Motivos exactos" (3): lun 16/11/2026 (festivo) → mar 17/11/2026, y el siguiente vuelve al lun 23/11/2026.
// - Regla 3: días de atraso de calendario (fecha 07/12 → el 08/12 lleva 1 día).
import { describe, expect, it } from 'vitest';
import { daysBetween, formatShortWeekDay, nextWeeklyDueDay, parseMexicanDay } from '../utils/fecha.js';

describe('parseMexicanDay · la fecha del CSV', () => {
  it.each([
    ['02/09/2026', '2026-09-02'],
    ['07/12/26', '2026-12-07'],
    ['7/12/26', '2026-12-07'],
    ['2/9/2026', '2026-09-02'],
    [' 31/12/2026 ', '2026-12-31'],
    ['29/02/2028', '2028-02-29']
  ])('%j → %j (día primero)', (text, day) => {
    expect(parseMexicanDay({ text })).toBe(day);
  });

  it.each(['31/02/2026', '29/02/2026', '13/13/2026', '2026-12-07', '12-07-2026', '07/12', 'mañana', '', '07/12/2026 10:00'])('%j → null', (text) => {
    expect(parseMexicanDay({ text })).toBeNull();
  });
});

describe('nextWeeklyDueDay · el siguiente pago (+7 con festivos)', () => {
  it('pago normal: +7, el mismo día de la semana', () => {
    expect(nextWeeklyDueDay({ day: '2026-11-30' })).toStrictEqual({ scheduledDay: '2026-12-07', dueDay: '2026-12-07' });
  });

  it('el siguiente cae en festivo: lun 16/11/2026 → mar 17/11/2026', () => {
    expect(nextWeeklyDueDay({ day: '2026-11-09' })).toStrictEqual({ scheduledDay: '2026-11-16', dueDay: '2026-11-17' });
  });

  it('la semana siguiente vuelve a su día normal: desde el 16/11 → lun 23/11/2026', () => {
    expect(nextWeeklyDueDay({ day: '2026-11-16' })).toStrictEqual({ scheduledDay: '2026-11-23', dueDay: '2026-11-23' });
  });

  it('festivo en viernes (25/12/2026) → el siguiente día hábil, lun 28/12/2026', () => {
    expect(nextWeeklyDueDay({ day: '2026-12-18' })).toStrictEqual({ scheduledDay: '2026-12-25', dueDay: '2026-12-28' });
  });

  // Solo el festivo corre la fecha (WD: "siempre paga los lunes, excepto si es festivo oficial"): un sábado normal se queda.
  it('cae en sábado sin festivo → se queda en sábado', () => {
    expect(nextWeeklyDueDay({ day: '2026-11-28' })).toStrictEqual({ scheduledDay: '2026-12-05', dueDay: '2026-12-05' });
  });
});

describe('daysBetween · días de atraso', () => {
  it.each([
    ['2026-12-07', '2026-12-08', 1],
    ['2026-12-07', '2026-12-07', 0],
    ['2026-12-07', '2026-12-14', 7],
    ['2026-11-30', '2026-12-02', 2],
    ['2026-12-08', '2026-12-07', -1]
  ])('de %j a %j → %j', (from, to, days) => {
    expect(daysBetween({ from, to })).toBe(days);
  });
});

// spec-19 "Mensaje aprobado" e "Inventario" (2): la fecha corta del aviso y del motivo, igual que el panel ("lun 7 dic").
describe('formatShortWeekDay · "lun 7 dic"', () => {
  it.each([
    ['2026-12-07', 'lun 7 dic'],
    ['2026-11-17', 'mar 17 nov'],
    ['2026-12-31', 'jue 31 dic'],
    ['2026-09-07', 'lun 7 sep']
  ])('%j → %j', (day, text) => {
    expect(formatShortWeekDay({ day })).toBe(text);
  });
});
