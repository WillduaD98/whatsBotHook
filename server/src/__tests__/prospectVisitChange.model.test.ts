// El historial de "Reagendar" (spec-45, "Registro": "solo se crea, nunca se cambia. Índice { waId, at: -1 }"), sin
// BD: se lee el schema de models/ProspectVisitChange.ts. Esperados: cada campo es inmutable; el actor solo puede ser
// el panel (reagenda una persona); se lee por persona, lo más reciente primero. Que la purga lo borre está en
// prospectPurge.run.service.test.ts (la semilla le pone un cambio de cita a la persona inactiva).
import { describe, expect, it } from 'vitest';
import { ProspectVisitChange } from '../models/ProspectVisitChange.js';

describe('ProspectVisitChange', () => {
  it.each(['waId', 'prospectId', 'fromDay', 'toDay', 'actor', 'at'])('%s es obligatorio e inmutable', (field) => {
    const { options } = ProspectVisitChange.schema.path(field);
    expect([options.required, options.immutable]).toStrictEqual([true, true]);
  });

  it('el actor solo puede ser el panel', () => {
    expect(ProspectVisitChange.schema.path('actor.kind').options.enum).toStrictEqual(['PANEL']);
  });

  it('un solo índice: { waId: 1, at: -1 }', () => {
    expect(ProspectVisitChange.schema.indexes().map(([keys]) => keys)).toStrictEqual([{ waId: 1, at: -1 }]);
  });
});
