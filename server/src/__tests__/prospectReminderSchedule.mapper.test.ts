// Horario de los recordatorios a prospectos atorados (spec-53, mappers/prospectReminderSchedule.mapper.ts), puro. Las
// fechas son concretas y en hora de México (UTC-6 fija: sin horario de verano desde 2022). Esperados literales del spec
// ("Regla", "Bordes con número" y las decisiones del Arquitecto):
// - horario silencioso de 9 p.m. (incluida) a 8 a.m. (sin incluir);
// - el 1º a las 3 h del último mensaje del cliente; de noche, a las 8 a.m. que sigue;
// - el 2º a las 23 h; de noche o de 8:30 a 9 p.m., a las 8:30 p.m. de esa noche (borde del Implementador aceptado);
// - la hora exacta ya cuenta (≥); nada sale desde `último + 24 h − 15 min`;
// - si el 1º salió tarde, el 2º a max(último + 23 h, 1º + 3 h), o se omite si ya no cabe;
// - si ya toca el 2º, sale solo el 2º; una marca de otro mensaje (anterior) no cuenta: se cuenta desde el nuevo.
// La prueba de propiedad recorre los 1,440 minutos del día como hora del último mensaje con un barrido cada 5 min.
import { describe, expect, it } from 'vitest';
import {
  canSendReminderAt,
  firstReminderDueAt,
  isMarkFor,
  isQuietTime,
  lastReminderDueAt,
  nextReminder
} from '../mappers/prospectReminderSchedule.mapper.js';
import type { ProspectReminderKind, ProspectReminderMarks } from '../types/prospectReminder.types.js';
import type { MexicoMinuteInput, SimulatedSend, SimulatedSendsInput, SweepSimulationInput } from './helpers/prospectReminderTest.types.js';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const NO_MARKS = { firstReminderFor: null, firstReminderSentAt: null, lastReminderFor: null };

/** Minuto del día en hora de México (UTC-6 fija), leído a mano para no depender del código bajo prueba. */
function mexicoMinuteOf(input: MexicoMinuteInput): number {
  return (input.moment.getUTCHours() * 60 + input.moment.getUTCMinutes() - 6 * 60 + 24 * 60) % (24 * 60);
}

describe('horario silencioso: de 9 p.m. a 8 a.m., hora de México', () => {
  it.each([
    { label: '20:59', moment: '2026-12-10T20:59:00-06:00', quiet: false },
    { label: '21:00', moment: '2026-12-10T21:00:00-06:00', quiet: true },
    { label: '23:59', moment: '2026-12-10T23:59:00-06:00', quiet: true },
    { label: '00:00', moment: '2026-12-11T00:00:00-06:00', quiet: true },
    { label: '07:59', moment: '2026-12-11T07:59:00-06:00', quiet: true },
    { label: '08:00', moment: '2026-12-11T08:00:00-06:00', quiet: false },
    { label: '13:00', moment: '2026-12-11T13:00:00-06:00', quiet: false }
  ])('$label → $quiet', ({ moment, quiet }) => {
    expect(isQuietTime({ moment: new Date(moment) })).toBe(quiet);
  });
});

describe('el 1º: 3 h después; de noche, a las 8 a.m. que sigue', () => {
  it.each([
    { label: 'último 10:00 → 13:00', anchor: '2026-12-10T10:00:00-06:00', due: '2026-12-10T13:00:00-06:00' },
    { label: 'último 17:59 → 20:59 (aún no es noche)', anchor: '2026-12-10T17:59:00-06:00', due: '2026-12-10T20:59:00-06:00' },
    { label: 'último 18:00 → 21:00 es noche → 8:00 del día siguiente', anchor: '2026-12-10T18:00:00-06:00', due: '2026-12-11T08:00:00-06:00' },
    { label: 'último 23:30 → 02:30 → 8:00 de ese día', anchor: '2026-12-10T23:30:00-06:00', due: '2026-12-11T08:00:00-06:00' },
    { label: 'último 04:59 → 07:59 → 8:00', anchor: '2026-12-11T04:59:00-06:00', due: '2026-12-11T08:00:00-06:00' },
    { label: 'último 05:00 → 8:00 justas', anchor: '2026-12-11T05:00:00-06:00', due: '2026-12-11T08:00:00-06:00' },
    { label: 'cambio de año: 31 dic 20:00 → 1 ene 8:00', anchor: '2026-12-31T20:00:00-06:00', due: '2027-01-01T08:00:00-06:00' }
  ])('$label', ({ anchor, due }) => {
    expect(firstReminderDueAt({ anchor: new Date(anchor) })).toStrictEqual(new Date(due));
  });
});

describe('el 2º: 23 h después; de noche o de 8:30 a 9 p.m., a las 8:30 p.m. de esa noche', () => {
  it.each([
    { label: 'último 10:00 → 9:00 del día siguiente', anchor: '2026-12-10T10:00:00-06:00', due: '2026-12-11T09:00:00-06:00' },
    { label: 'último 09:00 → 8:00 justas', anchor: '2026-12-10T09:00:00-06:00', due: '2026-12-11T08:00:00-06:00' },
    { label: 'último 08:59 → 7:59 es noche → 8:30 p.m. de la víspera', anchor: '2026-12-10T08:59:00-06:00', due: '2026-12-10T20:30:00-06:00' },
    { label: 'último 05:00 → 4:00 → 8:30 p.m. de la víspera', anchor: '2026-12-10T05:00:00-06:00', due: '2026-12-10T20:30:00-06:00' },
    { label: 'último 21:29 → 20:29 (se queda)', anchor: '2026-12-10T21:29:00-06:00', due: '2026-12-11T20:29:00-06:00' },
    { label: 'último 21:30 → 20:30', anchor: '2026-12-10T21:30:00-06:00', due: '2026-12-11T20:30:00-06:00' },
    { label: 'último 21:31 → 20:31 → 20:30', anchor: '2026-12-10T21:31:00-06:00', due: '2026-12-11T20:30:00-06:00' },
    { label: 'último 21:45 → 20:45 → 20:30', anchor: '2026-12-10T21:45:00-06:00', due: '2026-12-11T20:30:00-06:00' },
    { label: 'último 21:59 → 20:59 → 20:30', anchor: '2026-12-10T21:59:00-06:00', due: '2026-12-11T20:30:00-06:00' },
    { label: 'último 22:00 → 21:00 es noche → 20:30', anchor: '2026-12-10T22:00:00-06:00', due: '2026-12-11T20:30:00-06:00' },
    { label: 'cambio de año: 31 dic 10:00 → 1 ene 9:00', anchor: '2026-12-31T10:00:00-06:00', due: '2027-01-01T09:00:00-06:00' }
  ])('$label', ({ anchor, due }) => {
    expect(lastReminderDueAt({ anchor: new Date(anchor), firstSentAt: null })).toStrictEqual(new Date(due));
  });
});

describe('se puede mandar: antes de último + 24 h − 15 min y fuera de la noche', () => {
  const anchor = new Date('2026-12-10T14:00:00-06:00');
  it.each([
    { label: '+23:44', now: '2026-12-11T13:44:00-06:00', can: true },
    { label: '+23:45 (justo el límite)', now: '2026-12-11T13:45:00-06:00', can: false },
    { label: '+24 h', now: '2026-12-11T14:00:00-06:00', can: false },
    { label: 'de noche, dentro de la ventana', now: '2026-12-10T22:00:00-06:00', can: false }
  ])('$label → $can', ({ now, can }) => {
    expect(canSendReminderAt({ anchor, now: new Date(now) })).toBe(can);
  });
});

describe('cuál toca ahora (nextReminder)', () => {
  const anchor = new Date('2026-12-10T10:00:00-06:00');
  const firstSent = { firstReminderFor: anchor, firstReminderSentAt: new Date('2026-12-10T13:00:00-06:00'), lastReminderFor: null };

  it.each([
    { label: '2 h 59 min después → nada', now: '2026-12-10T12:59:00-06:00', marks: NO_MARKS, kind: null },
    { label: '3 h justas → el 1º', now: '2026-12-10T13:00:00-06:00', marks: NO_MARKS, kind: 'FIRST' },
    { label: 'el 1º ya salió, a las 14:00 → nada (nunca dos veces)', now: '2026-12-10T14:00:00-06:00', marks: firstSent, kind: null },
    { label: 'el 1º ya salió, 23 h justas → el 2º', now: '2026-12-11T09:00:00-06:00', marks: firstSent, kind: 'LAST' },
    { label: 'los dos ya salieron → nada', now: '2026-12-11T09:30:00-06:00', marks: { ...firstSent, lastReminderFor: anchor }, kind: null },
    { label: 'el 1º no salió (barrido caído) y ya toca el 2º → solo el 2º', now: '2026-12-11T09:05:00-06:00', marks: NO_MARKS, kind: 'LAST' },
    { label: 'pasadas 24 h − 15 min → nada', now: '2026-12-11T09:45:00-06:00', marks: NO_MARKS, kind: null }
  ] as const)('$label', ({ now, marks, kind }) => {
    expect(nextReminder({ anchor, now: new Date(now), marks })).toBe(kind);
  });

  it('el 1º de noche espera: último 18:00 → a las 21:00 y a las 7:55 nada; a las 8:00 el 1º', () => {
    const evening = new Date('2026-12-10T18:00:00-06:00');
    const at = ['2026-12-10T21:00:00-06:00', '2026-12-11T07:55:00-06:00', '2026-12-11T08:00:00-06:00'];
    expect(at.map((now) => nextReminder({ anchor: evening, now: new Date(now), marks: NO_MARKS }))).toStrictEqual([null, null, 'FIRST']);
  });

  it('el cliente escribió de nuevo: las marcas del mensaje anterior no cuentan → se cuenta desde el nuevo', () => {
    const older = new Date('2026-12-09T10:00:00-06:00');
    const oldMarks = { firstReminderFor: older, firstReminderSentAt: new Date('2026-12-09T13:00:00-06:00'), lastReminderFor: older };
    expect(isMarkFor({ mark: older, anchor })).toBe(false);
    expect(nextReminder({ anchor, now: new Date('2026-12-10T13:00:00-06:00'), marks: oldMarks })).toBe('FIRST');
  });

  it('P4 al arrancar: atorado de 5 h → el 1º; de más de 24 h → nada', () => {
    const now = new Date('2026-12-10T15:00:00-06:00');
    const kinds = [new Date(now.getTime() - 5 * HOUR_MS), new Date(now.getTime() - 25 * HOUR_MS)].map((stuckSince) =>
      nextReminder({ anchor: stuckSince, now, marks: NO_MARKS })
    );
    expect(kinds).toStrictEqual(['FIRST', null]);
  });
});

describe('el 1º salió tarde: el 2º a max(último + 23 h, 1º + 3 h), o se omite si ya no cabe', () => {
  // Último mensaje a las 14:00: el 1º tocaba a las 17:00 y salió tarde al día siguiente (barrido caído).
  const anchor = new Date('2026-12-10T14:00:00-06:00');
  it.each([
    { label: '1º a +20 h → 2º a +23 h (13:00), sale', first: '2026-12-11T10:00:00-06:00', due: '2026-12-11T13:00:00-06:00', sends: 'LAST' },
    { label: '1º a +20:30 → 2º a +23:30 (13:30), sale', first: '2026-12-11T10:30:00-06:00', due: '2026-12-11T13:30:00-06:00', sends: 'LAST' },
    { label: '1º a +20:45 → 2º a +23:45: justo el límite, no sale', first: '2026-12-11T10:45:00-06:00', due: '2026-12-11T13:45:00-06:00', sends: null },
    { label: '1º a +21 h → 2º a +24 h, no sale', first: '2026-12-11T11:00:00-06:00', due: '2026-12-11T14:00:00-06:00', sends: null }
  ] as const)('$label', ({ first, due, sends }) => {
    const firstSentAt = new Date(first);
    expect(lastReminderDueAt({ anchor, firstSentAt })).toStrictEqual(new Date(due));
    const marks = { firstReminderFor: anchor, firstReminderSentAt: firstSentAt, lastReminderFor: null };
    expect(nextReminder({ anchor, now: new Date(due), marks })).toBe(sends);
  });

  it('1º a +20:30 → a las 13:29 todavía nada (3 h desde el 1º no se cumplen)', () => {
    const marks = { firstReminderFor: anchor, firstReminderSentAt: new Date('2026-12-11T10:30:00-06:00'), lastReminderFor: null };
    expect(nextReminder({ anchor, now: new Date('2026-12-11T13:29:00-06:00'), marks })).toBeNull();
  });
});

/** Barridos cada 5 min (en minutos múltiplos de 5) desde el último mensaje hasta 24 h después; lo que sale en cada uno. */
function simulateSweeps(input: SweepSimulationInput): SimulatedSend[] {
  const { anchor } = input;
  const sends: SimulatedSend[] = [];
  let marks: ProspectReminderMarks = { ...NO_MARKS };
  const startMs = Math.ceil(anchor.getTime() / (5 * MINUTE_MS)) * 5 * MINUTE_MS;
  for (let tick = startMs; tick <= anchor.getTime() + 24 * HOUR_MS; tick += 5 * MINUTE_MS) {
    const now = new Date(tick);
    const kind: ProspectReminderKind | null = nextReminder({ anchor, now, marks });
    if (kind === 'FIRST') marks = { ...marks, firstReminderFor: anchor, firstReminderSentAt: now };
    if (kind === 'LAST') marks = { ...marks, lastReminderFor: anchor };
    if (kind) sends.push({ kind, at: now });
  }
  return sends;
}

/** De día en México: de 8:00 (incluida) a 21:00 (sin incluir). */
function isDaytimeInMexico(input: MexicoMinuteInput): boolean {
  const minute = mexicoMinuteOf(input);
  return minute >= 8 * 60 && minute < 21 * 60;
}

/** Salieron el 1º y luego el 2º, de día, a ≥ 3 h, antes de 24 h − 15 min y el 2º a más tardar a las 8:30 p.m. */
function followsTheRules(input: SimulatedSendsInput): boolean {
  const [first, last] = input.sends;
  if (input.sends.length !== 2 || first?.kind !== 'FIRST' || last?.kind !== 'LAST') return false;
  if (!input.sends.every((send) => isDaytimeInMexico({ moment: send.at }))) return false;
  const gapOk = last.at.getTime() - first.at.getTime() >= 3 * HOUR_MS;
  const inWindow = last.at.getTime() < input.anchor.getTime() + 24 * HOUR_MS - 15 * MINUTE_MS;
  return gapOk && inWindow && mexicoMinuteOf({ moment: last.at }) <= 20 * 60 + 30;
}

describe('propiedad: los 1,440 minutos del día como hora del último mensaje (barrido cada 5 min)', () => {
  it('siempre sale el 1º y luego el 2º, nunca de noche, el 2º a ≥ 3 h del 1º, antes de 24 h − 15 min y a más tardar a las 8:30 p.m.', () => {
    const broken: string[] = [];
    const gaps: number[] = [];
    for (let minute = 0; minute < 24 * 60; minute += 1) {
      const anchor = new Date(Date.parse('2026-12-10T00:00:00-06:00') + minute * MINUTE_MS);
      const sends = simulateSweeps({ anchor });
      if (!followsTheRules({ anchor, sends })) broken.push(anchor.toISOString());
      const [first, last] = sends;
      if (first && last) gaps.push(last.at.getTime() - first.at.getTime());
    }
    expect(broken).toStrictEqual([]);
    // Lo que el Arquitecto anotó en el spec con estos números: la distancia mínima entre los dos es de 8.5 h.
    expect(Math.min(...gaps)).toBe(8.5 * HOUR_MS);
    // Tiempo propio: 1,440 relojes × 289 barridos de 5 min cada uno (unas 416 mil decisiones con zona horaria); solo
    // tarda ~4.5 s y con la suite en paralelo pasa de 5 s.
  }, 60_000);
});
