// El aviso de "Reagendar" (spec-45 "Propuesta" 3, texto aprobado por WD): "📅 Cambiamos tu visita para el *{día}*. Te
// visitaremos en tu negocio ese día.", con el día ya escrito en español. Puro, sin BD.
import { describe, expect, it } from 'vitest';
import { buildVisitRescheduledText } from '../mappers/prospectApplicationMessages.mapper.js';

describe('buildVisitRescheduledText', () => {
  it('pone el día entre asteriscos dentro del texto aprobado', () => {
    expect(buildVisitRescheduledText({ visitDayText: 'viernes 11 de diciembre' })).toBe(
      '📅 Cambiamos tu visita para el *viernes 11 de diciembre*. Te visitaremos en tu negocio ese día.'
    );
  });
});
