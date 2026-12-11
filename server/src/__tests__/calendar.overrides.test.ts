// Calendario único (spec-50 E1): los festivos oficiales de México (LFT art. 74 → LEY; Jueves y Viernes Santo, 2 de
// noviembre y 12 de diciembre → BANCARIO) y los cambios a mano de WD (utils/calendarOverrides.ts), vistos por todas las
// funciones de día hábil de utils/fecha.ts: la racha, los vencimientos y los recordatorios. Esperados literales de la
// ley y del spec ("Bordes", punto 2: el 1 de octubre de cambio de sexenio entra):
// - un festivo oficial que WD quitó es hábil; un día que WD agregó es inhábil; el estado vacío se comporta como antes;
// - el estado del módulo se limpia después de cada caso.
import { afterEach, describe, expect, it } from 'vitest';
import { autoResetCutoffDay } from '../mappers/creditStreak.mapper.js';
import { setCalendarOverrides } from '../utils/calendarOverrides.js';
import {
  countBusinessDaysAfter,
  isBusinessDayInMexico,
  isOfficialHolidayInMexico,
  isWeekendInMexico,
  nextBusinessDayInMexico,
  nextWeeklyDueDay,
  nthBusinessDayBackInMexico,
  officialHolidaysOfYear,
  yearOfDayInMexico
} from '../utils/fecha.js';

afterEach(() => {
  setCalendarOverrides({ overrides: [] });
});

describe('los festivos oficiales del año (LEY y BANCARIO)', () => {
  it('2027: los de la ley y los 4 bancarios (Semana Santa el 25 y 26 de marzo)', () => {
    expect(officialHolidaysOfYear({ year: 2027 }).map((holiday) => [holiday.day, holiday.source])).toStrictEqual([
      ['2027-01-01', 'LEY'], ['2027-02-01', 'LEY'], ['2027-03-15', 'LEY'], ['2027-03-25', 'BANCARIO'], ['2027-03-26', 'BANCARIO'],
      ['2027-05-01', 'LEY'], ['2027-09-16', 'LEY'], ['2027-11-02', 'BANCARIO'], ['2027-11-15', 'LEY'], ['2027-12-12', 'BANCARIO'],
      ['2027-12-25', 'LEY']
    ]);
  });

  it('2030 (cambio de sexenio): además el 1 de octubre', () => {
    expect(officialHolidaysOfYear({ year: 2030 }).map((holiday) => holiday.day)).toStrictEqual([
      '2030-01-01', '2030-02-04', '2030-03-18', '2030-04-18', '2030-04-19', '2030-05-01', '2030-09-16', '2030-10-01', '2030-11-02',
      '2030-11-18', '2030-12-12', '2030-12-25'
    ]);
  });

  it.each([
    { day: '2027-11-02', official: true, weekend: false, year: 2027 },
    { day: '2027-11-03', official: false, weekend: false, year: 2027 },
    { day: '2027-11-06', official: false, weekend: true, year: 2027 },
    { day: '2026-12-31', official: false, weekend: false, year: 2026 }
  ])('$day → oficial $official, fin de semana $weekend, año $year', ({ day, official, weekend, year }) => {
    expect([isOfficialHolidayInMexico({ day }), isWeekendInMexico({ day }), yearOfDayInMexico({ day })]).toStrictEqual([official, weekend, year]);
  });
});

describe('día hábil con los cambios a mano', () => {
  it('sin cambios: el 2 de noviembre (bancario) no es hábil y el 3 sí', () => {
    expect([isBusinessDayInMexico({ day: '2027-11-02' }), isBusinessDayInMexico({ day: '2027-11-03' })]).toStrictEqual([false, true]);
  });

  it('WD quita el 2 de noviembre → hábil (sigue siendo oficial en la lista de la ley); agrega el 3 → inhábil', () => {
    setCalendarOverrides({ overrides: [{ day: '2027-11-02', kind: 'QUITAR' }, { day: '2027-11-03', kind: 'AGREGAR' }] });
    expect([isBusinessDayInMexico({ day: '2027-11-02' }), isBusinessDayInMexico({ day: '2027-11-03' })]).toStrictEqual([true, false]);
    expect(isOfficialHolidayInMexico({ day: '2027-11-02' })).toBe(true);
  });

  it('quitar un sábado no lo vuelve hábil (los fines de semana no se trabajan)', () => {
    setCalendarOverrides({ overrides: [{ day: '2027-11-06', kind: 'QUITAR' }] });
    expect(isBusinessDayInMexico({ day: '2027-11-06' })).toBe(false);
  });

  it('el estado se reemplaza completo en cada carga: lo anterior no se queda', () => {
    setCalendarOverrides({ overrides: [{ day: '2027-11-03', kind: 'AGREGAR' }] });
    setCalendarOverrides({ overrides: [{ day: '2027-11-04', kind: 'AGREGAR' }] });
    expect([isBusinessDayInMexico({ day: '2027-11-03' }), isBusinessDayInMexico({ day: '2027-11-04' })]).toStrictEqual([true, false]);
  });
});

describe('las funciones que se apoyan en el día hábil', () => {
  it('siguiente día hábil: lunes 1 nov → miércoles 3 (el 2 es bancario); con el 2 quitado → martes 2', () => {
    const now = new Date('2027-11-01T12:00:00-06:00');
    const before = nextBusinessDayInMexico({ now });
    setCalendarOverrides({ overrides: [{ day: '2027-11-02', kind: 'QUITAR' }] });
    expect([before, nextBusinessDayInMexico({ now })]).toStrictEqual(['2027-11-03', '2027-11-02']);
  });

  it('días hábiles de vie 8 a mié 13 de enero: 3; con el martes 12 agregado: 2', () => {
    const range = { from: '2027-01-08', to: '2027-01-13', limit: 10 };
    const before = countBusinessDaysAfter(range);
    setCalendarOverrides({ overrides: [{ day: '2027-01-12', kind: 'AGREGAR' }] });
    expect([before, countBusinessDaysAfter(range)]).toStrictEqual([3, 2]);
  });

  it('3.er día hábil hacia atrás desde el mié 13 de enero: lun 11; con el mar 12 agregado: vie 8', () => {
    const before = nthBusinessDayBackInMexico({ day: '2027-01-13', count: 3 });
    setCalendarOverrides({ overrides: [{ day: '2027-01-12', kind: 'AGREGAR' }] });
    expect([before, nthBusinessDayBackInMexico({ day: '2027-01-13', count: 3 })]).toStrictEqual(['2027-01-11', '2027-01-08']);
  });

  it('vencimiento semanal: del lun 8 nov al 15 (festivo) → mar 16; con el 15 quitado → 15; con el 22 agregado, del 15 → mar 23', () => {
    const before = nextWeeklyDueDay({ day: '2027-11-08' });
    setCalendarOverrides({ overrides: [{ day: '2027-11-15', kind: 'QUITAR' }, { day: '2027-11-22', kind: 'AGREGAR' }] });
    expect([before, nextWeeklyDueDay({ day: '2027-11-08' }), nextWeeklyDueDay({ day: '2027-11-15' })]).toStrictEqual([
      { scheduledDay: '2027-11-15', dueDay: '2027-11-16' },
      { scheduledDay: '2027-11-15', dueDay: '2027-11-15' },
      { scheduledDay: '2027-11-22', dueDay: '2027-11-23' }
    ]);
  });

  it('racha, corte del reinicio automático (3 días hábiles): mié 3 feb → vie 29 ene (el lun 1 es festivo); con el 1 quitado → lun 1 feb', () => {
    const now = new Date('2027-02-03T12:00:00-06:00');
    const before = autoResetCutoffDay({ now });
    setCalendarOverrides({ overrides: [{ day: '2027-02-01', kind: 'QUITAR' }] });
    expect([before, autoResetCutoffDay({ now })]).toStrictEqual(['2027-01-29', '2027-02-01']);
  });
});
