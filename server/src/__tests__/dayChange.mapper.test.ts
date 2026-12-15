// La regla del día al cambiar la fecha de una cita desde el panel (mappers/dayChange.mapper.ts), una sola para las
// visitas de prospectos (spec-45) y las citas de renovación (spec-55 E3c). Esperados literales del spec: no a un día
// que ya pasó en México (hoy sí vale, spec-45 "Precisiones para Tests"); no al mismo día que ya tiene; primero el día
// pasado. Hoy: lunes 14 de diciembre de 2026, 23:30 en México (ya martes 15 en UTC).
import { describe, expect, it } from 'vitest';
import { dayChangeProblemOf } from '../mappers/dayChange.mapper.js';

const NOW = new Date('2026-12-15T05:30:00.000Z');

describe('dayChangeProblemOf', () => {
  it.each([
    ['hoy (14, aunque en UTC ya sea 15) desde otro día', '2026-12-14', '2026-12-18', null],
    ['mañana desde sin día', '2026-12-15', null, null],
    ['ayer', '2026-12-13', '2026-12-18', 'PAST_DAY'],
    ['el mismo día que ya tiene', '2026-12-18', '2026-12-18', 'SAME_DAY'],
    ['ayer y además el mismo día → primero el pasado', '2026-12-13', '2026-12-13', 'PAST_DAY']
  ])('%s → %j', (_label, toDay, fromDay, problem) => {
    expect(dayChangeProblemOf({ toDay, fromDay, now: NOW })).toBe(problem);
  });
});
