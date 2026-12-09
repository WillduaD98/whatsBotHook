// Tests de las fechas en la hora del negocio (centro de México, utils/fecha.ts, spec-12), aunque el server corra en
// UTC. Reglas (WD, spec-12 "Fechas: librería"):
// - Un día suelto ("YYYY-MM-DD") es ese día en México: nunca se lee como medianoche UTC (que en México aún es el día
//   anterior).
// - Día no hábil = sábado, domingo o festivo oficial o bancario de México (WD: "todos los oficiales bancarios"). Los
//   festivos que se fijan aquí: Semana Santa (jueves y viernes), 2 de noviembre, 12 de diciembre, los lunes de
//   febrero (primer lunes), marzo y noviembre (tercer lunes), y el cambio de Presidente, que desde 2024 es el 1 de
//   octubre cada 6 años (el 1 de diciembre ya no; 2036-12-01 es lunes y año de cambio: hábil).
// - El siguiente día hábil es estricto: hoy nunca cuenta, sea hábil o no (Arquitecto, 2026-12-04).
// - "Ya pasó": un día anterior a hoy en México; hoy no cuenta como pasado (spec-12: "de hoy en adelante").
// Los esperados salen del calendario, no de correr la librería.
import { describe, expect, it } from 'vitest';
import {
  countBusinessDaysAfter,
  formatSpanishDay,
  isBeforeTodayInMexico,
  isBusinessDayInMexico,
  nextBusinessDayInMexico,
  nthBusinessDayBackInMexico,
  todayInMexico,
  tomorrowInMexico
} from '../utils/fecha.js';

/** Viernes 4 de diciembre de 2026, 23:59 en México (ya es sábado 5 en UTC). */
const FRIDAY_2359_MX = new Date('2026-12-05T05:59:00.000Z');
/** Sábado 5 de diciembre de 2026, 00:00 en México. */
const SATURDAY_0000_MX = new Date('2026-12-05T06:00:00.000Z');

describe('todayInMexico y tomorrowInMexico', () => {
  it.each([
    { label: 'viernes a mediodía', now: new Date('2026-12-04T18:00:00.000Z'), today: '2026-12-04', tomorrow: '2026-12-05' },
    { label: 'viernes 23:59 en México (en UTC ya es sábado)', now: FRIDAY_2359_MX, today: '2026-12-04', tomorrow: '2026-12-05' },
    { label: 'sábado 00:00 en México', now: SATURDAY_0000_MX, today: '2026-12-05', tomorrow: '2026-12-06' },
    { label: 'cambio de mes: 31 oct', now: new Date('2026-10-31T16:00:00.000Z'), today: '2026-10-31', tomorrow: '2026-11-01' },
    { label: 'cambio de año: 31 dic 23:30 en México', now: new Date('2027-01-01T05:30:00.000Z'), today: '2026-12-31', tomorrow: '2027-01-01' }
  ])('$label → hoy $today, mañana $tomorrow', ({ now, today, tomorrow }) => {
    expect(todayInMexico({ now })).toBe(today);
    expect(tomorrowInMexico({ now })).toBe(tomorrow);
  });
});

describe('formatSpanishDay: el día de la visita para el cliente (C2)', () => {
  it.each([
    { day: '2026-12-10', expected: 'jueves 10 de diciembre' },
    { day: '2026-04-01', expected: 'miércoles 1 de abril' },
    { day: '2026-12-12', expected: 'sábado 12 de diciembre' },
    { day: '2027-01-01', expected: 'viernes 1 de enero' }
  ])('$day → "$expected" (nunca el día anterior por leerlo en UTC)', ({ day, expected }) => {
    expect(formatSpanishDay({ day })).toBe(expected);
  });
});

describe('isBusinessDayInMexico', () => {
  it.each([
    { day: '2026-04-02', label: 'Jueves Santo' },
    { day: '2026-04-03', label: 'Viernes Santo' },
    { day: '2026-11-02', label: 'Día de Muertos (lunes)' },
    { day: '2026-11-16', label: 'tercer lunes de noviembre' },
    { day: '2026-02-02', label: 'primer lunes de febrero' },
    { day: '2026-03-16', label: 'tercer lunes de marzo' },
    { day: '2025-12-12', label: '12 de diciembre (viernes)' },
    { day: '2026-12-25', label: 'Navidad (viernes)' },
    { day: '2026-01-01', label: 'Año Nuevo (jueves)' },
    { day: '2024-10-01', label: 'cambio de Presidente 2024 (martes)' },
    { day: '2030-10-01', label: 'cambio de Presidente 2030 (martes)' },
    { day: '2036-10-01', label: 'cambio de Presidente 2036 (miércoles)' },
    { day: '2026-12-05', label: 'sábado' },
    { day: '2026-12-06', label: 'domingo' },
    { day: '2026-12-12', label: '12 de diciembre en sábado' }
  ])('$day ($label) → no hábil', ({ day }) => {
    expect(isBusinessDayInMexico({ day })).toBe(false);
  });

  it.each([
    { day: '2026-12-08', label: 'martes normal' },
    { day: '2026-03-10', label: 'martes normal de marzo' },
    { day: '2026-12-04', label: 'viernes normal' },
    { day: '2026-12-07', label: 'lunes normal' },
    { day: '2036-12-01', label: 'lunes 1 de diciembre en año de cambio: ya no es festivo' }
  ])('$day ($label) → hábil', ({ day }) => {
    expect(isBusinessDayInMexico({ day })).toBe(true);
  });
});

describe('nextBusinessDayInMexico: hoy nunca cuenta', () => {
  it.each([
    { label: 'viernes 23:59 en México (hábil)', now: FRIDAY_2359_MX, expected: '2026-12-07' },
    { label: 'sábado 00:00 en México', now: SATURDAY_0000_MX, expected: '2026-12-07' },
    { label: 'martes normal', now: new Date('2026-12-08T18:00:00.000Z'), expected: '2026-12-09' },
    { label: 'miércoles antes de Semana Santa', now: new Date('2026-04-01T18:00:00.000Z'), expected: '2026-04-06' },
    { label: 'viernes antes del tercer lunes de noviembre', now: new Date('2026-11-13T18:00:00.000Z'), expected: '2026-11-17' },
    { label: 'jueves 24 de diciembre (salta Navidad y el fin de semana)', now: new Date('2026-12-24T18:00:00.000Z'), expected: '2026-12-28' }
  ])('$label → $expected', ({ now, expected }) => {
    expect(nextBusinessDayInMexico({ now })).toBe(expected);
  });
});

describe('isBeforeTodayInMexico: el día de la visita ya pasó', () => {
  it.each([
    { label: 'ayer', day: '2026-12-03', now: new Date('2026-12-04T18:00:00.000Z'), expected: true },
    { label: 'hoy', day: '2026-12-04', now: new Date('2026-12-04T18:00:00.000Z'), expected: false },
    { label: 'mañana', day: '2026-12-05', now: new Date('2026-12-04T18:00:00.000Z'), expected: false },
    { label: 'hoy a las 23:59 en México (en UTC ya es mañana)', day: '2026-12-04', now: FRIDAY_2359_MX, expected: false },
    { label: 'el viernes, ya el sábado 00:00 en México', day: '2026-12-04', now: SATURDAY_0000_MX, expected: true }
  ])('$label ($day) → $expected', ({ day, now, expected }) => {
    expect(isBeforeTodayInMexico({ day, now })).toBe(expected);
  });
});

// spec-33: días hábiles tarde = días hábiles de México en (día que tocaba, día que pagó], con tope; y el corte del
// reinicio automático (el día hábil N hacia atrás, hoy incluido si es hábil). El lun 16/03/2026 es festivo.
describe('countBusinessDaysAfter: días hábiles tarde (spec-33)', () => {
  it.each([
    { label: 'el mismo día', from: '2026-12-14', to: '2026-12-14', limit: 2, days: 0 },
    { label: 'antes del día', from: '2026-12-14', to: '2026-12-11', limit: 2, days: 0 },
    { label: 'lun → mar', from: '2026-12-14', to: '2026-12-15', limit: 2, days: 1 },
    { label: 'vie 13/03 → mar 17/03 (lun 16 festivo)', from: '2026-03-13', to: '2026-03-17', limit: 2, days: 1 },
    { label: 'sáb 19/12 → lun 21/12', from: '2026-12-19', to: '2026-12-21', limit: 2, days: 1 },
    { label: 'lun → vie, con tope 2', from: '2026-12-14', to: '2026-12-18', limit: 2, days: 2 }
  ])('$label → $days', ({ from, to, limit, days }) => {
    expect(countBusinessDaysAfter({ from, to, limit })).toBe(days);
  });
});

describe('nthBusinessDayBackInMexico: el corte del reinicio automático (spec-33)', () => {
  it.each([
    { label: 'jue 17/12, 3 hacia atrás (hoy cuenta)', day: '2026-12-17', count: 3, back: '2026-12-15' },
    { label: 'mar 29/12, 3 hacia atrás (salta el fin de semana y el vie 25 festivo)', day: '2026-12-29', count: 3, back: '2026-12-24' },
    { label: 'sáb 19/12, 1 hacia atrás (hoy no es hábil)', day: '2026-12-19', count: 1, back: '2026-12-18' }
  ])('$label → $back', ({ day, count, back }) => {
    expect(nthBusinessDayBackInMexico({ day, count })).toBe(back);
  });
});
