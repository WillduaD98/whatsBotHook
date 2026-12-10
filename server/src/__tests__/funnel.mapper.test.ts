// Tests del mapa de transiciones y las reglas puras del embudo (mappers/funnel.mapper.ts, spec-14 A1), sin BD.
// Esperados desde spec-14 (docs/onboarding/spec-14-embudo-crm.md):
// - Etapas en orden: NUEVO → CALIFICANDO → SOLICITUD_COMPLETA → CITA_AGENDADA → EN_ANALISIS → APROBADO →
//   CREDITO_COLOCADO, más PERDIDO con motivo (WD 2026-12-07, "1.- me sirven las etapas").
// - A mano ("Reglas de negocio de la tarea A", regla 4, y P3): adelante a cualquier etapa siguiente, atrás solo una, a
//   PERDIDO desde cualquier etapa con uno de los 6 motivos, y de PERDIDO regresa a la etapa en que estaba. spec-31 (WD
//   2026-12-09, alcance A): AVANZAR a CITA_AGENDADA desde NUEVO, CALIFICANDO o SOLICITUD_COMPLETA ya no se hace a mano
//   (solo confirmando la cita); los regresos (de PERDIDO a CITA_AGENDADA, un paso atrás desde EN_ANALISIS) siguen igual.
// - El bot (P1 y D1, WD "2.- si"): solo avanza, desde cualquier etapa anterior a EN_ANALISIS, y puede mandar a
//   PERDIDO desde ahí; de EN_ANALISIS en adelante no toca a nadie. Excepción aprobada con "2.- si": "si el bot lo había
//   marcado como perdido (por ejemplo, sin cobertura) y vuelve a intentarlo, regresa a 'Calificando'"; solo con
//   motivo del bot (SIN_COBERTURA, SIN_NEGOCIO, NO_ACEPTO_AVISO).
// - Salidas del flujo → PERDIDO con su motivo (A1: sin cobertura de estado, ciudad o zona; voy a empezar; no aceptó el
//   aviso). PASO_A_PERSONA no mueve la etapa (P2).
// - Cliente (regla 1, P6 y "clienteVerificado cuenta como cliente"): en ClienteCredito (activo o no) o verificado.
// - Atorada (regla 5, WD "24 horas, 1 dia"): más de 24 horas en la misma etapa.
import { describe, expect, it } from 'vitest';
import {
  allowedManualMoves,
  botLostReasonForOutcome,
  funnelEntryFor,
  funnelPlacementForOutcome,
  isAllowedBotMove,
  isAllowedManualMove,
  isConfirmationOnlyMove,
  isFunnelCliente,
  isStaleInStage,
  movedByForColumn,
  tallyFunnelBackfill,
  toFunnelStageUpdate
} from '../mappers/funnel.mapper.js';
import { leadAt } from './helpers/funnelFixtures.js';
import type { FunnelMoveCase } from './helpers/funnelTest.types.js';

const LOST_REASONS = ['SIN_COBERTURA', 'SIN_NEGOCIO', 'NO_ACEPTO_AVISO', 'RECHAZADO_BURO', 'DESISTIO', 'NO_CONTESTA'] as const;

describe('isAllowedManualMove · "Mover a…" del panel', () => {
  const CASES: FunnelMoveCase[] = [
    { from: { stage: 'NUEVO' }, to: 'CREDITO_COLOCADO', allowed: true },
    // spec-31 (cambio declarado): antes true.
    { from: { stage: 'CALIFICANDO' }, to: 'CITA_AGENDADA', allowed: false },
    { from: { stage: 'NUEVO' }, to: 'CITA_AGENDADA', allowed: false },
    { from: { stage: 'SOLICITUD_COMPLETA' }, to: 'CITA_AGENDADA', allowed: false },
    { from: { stage: 'EN_ANALISIS' }, to: 'CITA_AGENDADA', allowed: true },
    { from: { stage: 'APROBADO' }, to: 'CREDITO_COLOCADO', allowed: true },
    { from: { stage: 'CITA_AGENDADA' }, to: 'SOLICITUD_COMPLETA', allowed: true },
    { from: { stage: 'CITA_AGENDADA' }, to: 'CALIFICANDO', allowed: false },
    { from: { stage: 'CREDITO_COLOCADO' }, to: 'NUEVO', allowed: false },
    { from: { stage: 'SOLICITUD_COMPLETA' }, to: 'SOLICITUD_COMPLETA', allowed: false },
    { from: { stage: 'CALIFICANDO' }, to: 'PERDIDO', allowed: false },
    { from: { stage: 'CALIFICANDO' }, to: 'CITA_AGENDADA', lostReason: 'DESISTIO', allowed: false },
    { from: { stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }, to: 'CITA_AGENDADA', allowed: true },
    { from: { stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }, to: 'APROBADO', allowed: false },
    { from: { stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }, to: 'SOLICITUD_COMPLETA', allowed: false },
    { from: { stage: 'PERDIDO', lostReason: 'DESISTIO', stageBeforeLost: 'CITA_AGENDADA' }, to: 'PERDIDO', lostReason: 'NO_CONTESTA', allowed: false }
  ];
  it.each(CASES)('$from.stage → $to (motivo $lostReason) → $allowed', ({ from, to, lostReason, allowed }) => {
    expect(isAllowedManualMove({ lead: leadAt(from), to, lostReason })).toBe(allowed);
  });

  it.each(LOST_REASONS)('a PERDIDO con el motivo %s, desde cualquier etapa del prospecto → permitido', (lostReason) => {
    for (const stage of ['NUEVO', 'CALIFICANDO', 'SOLICITUD_COMPLETA', 'CITA_AGENDADA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO'] as const) {
      expect(isAllowedManualMove({ lead: leadAt({ stage }), to: 'PERDIDO', lostReason })).toBe(true);
    }
  });
});

// spec-14 A2a: las etapas que el panel ofrece para mover salen de la misma regla (regla 4 y P3), en el orden de las
// etapas; PERDIDO se ofrece si se puede ir con algún motivo.
describe('allowedManualMoves · a dónde puede mover el panel', () => {
  it.each([
    // spec-31 (cambio declarado): CITA_AGENDADA ya no se ofrece desde NUEVO, CALIFICANDO ni SOLICITUD_COMPLETA.
    [{ stage: 'NUEVO' as const }, ['CALIFICANDO', 'SOLICITUD_COMPLETA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO']],
    [{ stage: 'SOLICITUD_COMPLETA' as const }, ['CALIFICANDO', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO']],
    [{ stage: 'EN_ANALISIS' as const }, ['CITA_AGENDADA', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO']],
    [{ stage: 'PERDIDO' as const, lostReason: 'DESISTIO' as const, stageBeforeLost: 'CITA_AGENDADA' as const }, ['CITA_AGENDADA']],
    [{ stage: 'CITA_AGENDADA' as const }, ['SOLICITUD_COMPLETA', 'EN_ANALISIS', 'APROBADO', 'CREDITO_COLOCADO', 'PERDIDO']],
    [{ stage: 'CREDITO_COLOCADO' as const }, ['APROBADO', 'PERDIDO']],
    [{ stage: 'PERDIDO' as const, lostReason: 'DESISTIO' as const, stageBeforeLost: 'EN_ANALISIS' as const }, ['EN_ANALISIS']]
  ])('%j → %j', (from, expected) => {
    expect(allowedManualMoves({ lead: leadAt(from) })).toStrictEqual(expected);
  });
});

// spec-31 (WD 2026-12-09, alcance A): qué movimiento solo se puede hacer confirmando la cita.
describe('isConfirmationOnlyMove · avanzar a "Cita agendada" solo confirmando', () => {
  it.each([
    { from: 'NUEVO', to: 'CITA_AGENDADA', expected: true },
    { from: 'CALIFICANDO', to: 'CITA_AGENDADA', expected: true },
    { from: 'SOLICITUD_COMPLETA', to: 'CITA_AGENDADA', expected: true },
    { from: 'EN_ANALISIS', to: 'CITA_AGENDADA', expected: false },
    { from: 'PERDIDO', to: 'CITA_AGENDADA', expected: false },
    { from: 'CITA_AGENDADA', to: 'CITA_AGENDADA', expected: false },
    { from: 'SOLICITUD_COMPLETA', to: 'EN_ANALISIS', expected: false }
  ] as const)('$from → $to → $expected', ({ from, to, expected }) => {
    expect(isConfirmationOnlyMove({ from, to })).toBe(expected);
  });
});

// spec-14 A2a "movedBy por columna", desde P1/D1: el bot mueve antes de EN_ANALISIS; de ahí en adelante, solo el equipo.
describe('movedByForColumn · quién mueve cada columna', () => {
  it.each([
    ['NUEVO', 'BOT'], ['CALIFICANDO', 'BOT'], ['SOLICITUD_COMPLETA', 'BOT'], ['CITA_AGENDADA', 'BOT'],
    ['EN_ANALISIS', 'PANEL'], ['APROBADO', 'PANEL'], ['CREDITO_COLOCADO', 'PANEL'],
    ['SIN_COBERTURA', null], ['DESISTIO', null], ['CLIENTES_CARGADOS', null], ['ASESOR', null]
  ] as const)('%s → %j', (key, expected) => {
    expect(movedByForColumn({ key })).toBe(expected);
  });
});

describe('isAllowedBotMove · el bot solo avanza', () => {
  const CASES: FunnelMoveCase[] = [
    { from: { stage: 'NUEVO' }, to: 'CALIFICANDO', allowed: true },
    { from: { stage: 'CALIFICANDO' }, to: 'SOLICITUD_COMPLETA', allowed: true },
    { from: { stage: 'SOLICITUD_COMPLETA' }, to: 'CITA_AGENDADA', allowed: true },
    { from: { stage: 'NUEVO' }, to: 'SOLICITUD_COMPLETA', allowed: true },
    { from: { stage: 'CALIFICANDO' }, to: 'PERDIDO', allowed: true },
    { from: { stage: 'CITA_AGENDADA' }, to: 'PERDIDO', allowed: true },
    { from: { stage: 'CALIFICANDO' }, to: 'CALIFICANDO', allowed: false },
    { from: { stage: 'SOLICITUD_COMPLETA' }, to: 'CALIFICANDO', allowed: false },
    { from: { stage: 'CITA_AGENDADA' }, to: 'SOLICITUD_COMPLETA', allowed: false },
    { from: { stage: 'EN_ANALISIS' }, to: 'CITA_AGENDADA', allowed: false },
    { from: { stage: 'EN_ANALISIS' }, to: 'PERDIDO', allowed: false },
    { from: { stage: 'APROBADO' }, to: 'CALIFICANDO', allowed: false },
    { from: { stage: 'CREDITO_COLOCADO' }, to: 'PERDIDO', allowed: false },
    { from: { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }, to: 'SOLICITUD_COMPLETA', allowed: false },
    { from: { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }, to: 'PERDIDO', allowed: false }
  ];
  it.each(CASES)('$from.stage → $to → $allowed', ({ from, to, allowed }) => {
    expect(isAllowedBotMove({ lead: leadAt(from), to })).toBe(allowed);
  });

  it.each([
    ['SIN_COBERTURA', true],
    ['SIN_NEGOCIO', true],
    ['NO_ACEPTO_AVISO', true],
    ['RECHAZADO_BURO', false],
    // spec-38 ("Bordes" 2): motivo del panel, igual que Rechazado en Buró → el bot no lo regresa.
    ['NO_CUMPLE_CONDICIONES', false],
    ['DESISTIO', false],
    ['NO_CONTESTA', false]
  ] as const)('PERDIDO con motivo %s y vuelve a intentarlo → CALIFICANDO: %j', (lostReason, allowed) => {
    const lead = leadAt({ stage: 'PERDIDO', lostReason, stageBeforeLost: 'CALIFICANDO' });
    expect(isAllowedBotMove({ lead, to: 'CALIFICANDO' })).toBe(allowed);
  });
});

describe('toFunnelStageUpdate · cómo queda la persona al moverla', () => {
  const NOW = new Date('2026-12-07T18:00:00.000Z');

  it('a PERDIDO → la etapa, desde cuándo, el motivo y la etapa en que estaba', () => {
    expect(toFunnelStageUpdate({ lead: leadAt({ stage: 'CITA_AGENDADA' }), to: 'PERDIDO', lostReason: 'NO_CONTESTA', now: NOW })).toStrictEqual({
      $set: { stage: 'PERDIDO', stageEnteredAt: NOW, lostReason: 'NO_CONTESTA', stageBeforeLost: 'CITA_AGENDADA' }
    });
  });

  it('a otra etapa (también al salir de PERDIDO) → la etapa y desde cuándo; se borran el motivo y la etapa previa', () => {
    const lead = leadAt({ stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' });
    expect(toFunnelStageUpdate({ lead, to: 'CALIFICANDO', lostReason: undefined, now: NOW })).toStrictEqual({
      $set: { stage: 'CALIFICANDO', stageEnteredAt: NOW },
      $unset: { lostReason: 1, stageBeforeLost: 1 }
    });
  });
});

describe('botLostReasonForOutcome · salidas del flujo de prospectos', () => {
  it.each([
    ['SIN_COBERTURA_ESTADO', 'SIN_COBERTURA'],
    ['SIN_COBERTURA_CIUDAD', 'SIN_COBERTURA'],
    ['SIN_COBERTURA_ZONA', 'SIN_COBERTURA'],
    ['SALIO_VOY_A_EMPEZAR', 'SIN_NEGOCIO'],
    ['NO_ACEPTO_AVISO', 'NO_ACEPTO_AVISO'],
    ['PASO_A_PERSONA', null],
    ['EN_CURSO', null],
    ['POR_CONFIRMAR', null],
    ['CITA_CONFIRMADA', null]
  ] as const)('%s → %j', (outcome, expected) => {
    expect(botLostReasonForOutcome({ outcome })).toBe(expected);
  });
});

// Acomodo inicial: spec-14 "Mapeo del acomodo (decisión técnica del Arquitecto)", regla 3 de WD. EN_CURSO →
// CALIFICANDO; POR_CONFIRMAR → SOLICITUD_COMPLETA; CITA_CONFIRMADA → CITA_AGENDADA; las salidas del bot → PERDIDO con
// su motivo y stageBeforeLost = CALIFICANDO; PASO_A_PERSONA "no se mueve" (P2): queda en CALIFICANDO, donde estaba.
describe('funnelPlacementForOutcome · dónde queda un prospecto que ya existía', () => {
  it.each([
    ['EN_CURSO', { stage: 'CALIFICANDO' }],
    ['PASO_A_PERSONA', { stage: 'CALIFICANDO' }],
    ['POR_CONFIRMAR', { stage: 'SOLICITUD_COMPLETA' }],
    ['CITA_CONFIRMADA', { stage: 'CITA_AGENDADA' }],
    ['SALIO_VOY_A_EMPEZAR', { stage: 'PERDIDO', lostReason: 'SIN_NEGOCIO', stageBeforeLost: 'CALIFICANDO' }],
    ['SIN_COBERTURA_ESTADO', { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }],
    ['SIN_COBERTURA_CIUDAD', { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }],
    ['SIN_COBERTURA_ZONA', { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }],
    ['NO_ACEPTO_AVISO', { stage: 'PERDIDO', lostReason: 'NO_ACEPTO_AVISO', stageBeforeLost: 'CALIFICANDO' }]
  ] as const)('%s → %j', (outcome, expected) => {
    expect(funnelPlacementForOutcome({ outcome })).toStrictEqual(expected);
  });

  // spec-44 (decisión del Arquitecto): la solicitud cerrada por "No cumplió condiciones" va a Perdido con ese motivo,
  // desde Solicitud completa (una solicitud entregada que no cumplió).
  it('NO_CUMPLE_CONDICIONES → Perdido con ese motivo, desde SOLICITUD_COMPLETA', () => {
    expect(funnelPlacementForOutcome({ outcome: 'NO_CUMPLE_CONDICIONES' })).toStrictEqual({
      stage: 'PERDIDO', lostReason: 'NO_CUMPLE_CONDICIONES', stageBeforeLost: 'SOLICITUD_COMPLETA'
    });
  });
});

// spec-14 "Corrección después del NO PASA de A1", H1 (aplica las reglas 2 y 3 de WD): quien entra al embudo sin haber
// sido prospecto va a NUEVO desde ahora; quien ya fue prospecto entra directo a la etapa del mapeo del acomodo, desde
// su último cambio (igual que el acomodo, sin importar qué ocurra primero).
describe('funnelEntryFor · dónde entra al embudo quien escribe sin estar en él', () => {
  const NOW = new Date('2026-12-07T18:00:00.000Z');
  const STARTED = new Date('2026-11-20T10:00:00.000Z');
  const UPDATED = new Date('2026-11-21T12:00:00.000Z');

  it('nunca fue prospecto → NUEVO desde ahora', () => {
    expect(funnelEntryFor({ prospect: null, now: NOW })).toStrictEqual({ placement: { stage: 'NUEVO' }, enteredAt: NOW });
  });

  it.each([
    ['POR_CONFIRMAR', { stage: 'SOLICITUD_COMPLETA' }],
    ['SIN_COBERTURA_CIUDAD', { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' }],
    ['EN_CURSO', { stage: 'CALIFICANDO' }]
  ] as const)('ya fue prospecto (%s) → %j desde su último cambio, nunca NUEVO', (outcome, placement) => {
    const prospect = { waId: '525512345678', outcome, startedAt: STARTED, updatedAt: UPDATED };
    expect(funnelEntryFor({ prospect, now: NOW })).toStrictEqual({ placement, enteredAt: UPDATED });
  });
});

describe('tallyFunnelBackfill · conteo del acomodo en seco (lo que se le muestra a WD)', () => {
  it('cuenta por etapa (los perdidos por motivo), los clientes y los que ya estaban', () => {
    const outcomes = [
      { kind: 'PLACED', placement: { stage: 'CALIFICANDO' } },
      { kind: 'PLACED', placement: { stage: 'CALIFICANDO' } },
      { kind: 'PLACED', placement: { stage: 'SOLICITUD_COMPLETA' } },
      { kind: 'PLACED', placement: { stage: 'PERDIDO', lostReason: 'SIN_COBERTURA', stageBeforeLost: 'CALIFICANDO' } },
      { kind: 'CLIENTE' },
      { kind: 'ALREADY_IN_FUNNEL' },
      { kind: 'ALREADY_IN_FUNNEL' }
    ] as const;
    expect(tallyFunnelBackfill({ outcomes })).toStrictEqual({
      placedByColumn: { CALIFICANDO: 2, SOLICITUD_COMPLETA: 1, SIN_COBERTURA: 1 },
      clientes: 1,
      alreadyInFunnel: 2
    });
  });

  it('sin prospectos → todo en 0', () => {
    expect(tallyFunnelBackfill({ outcomes: [] })).toStrictEqual({ placedByColumn: {}, clientes: 0, alreadyInFunnel: 0 });
  });
});

describe('isFunnelCliente · los clientes no entran al embudo', () => {
  it.each([
    [true, false, true],
    [false, true, true],
    [true, true, true],
    [false, false, false]
  ])('en ClienteCredito %j, verificado %j → cliente %j', (inClienteCredito, clienteVerificado, expected) => {
    expect(isFunnelCliente({ inClienteCredito, clienteVerificado })).toBe(expected);
  });
});

describe('isStaleInStage · atorada: más de 24 horas en la misma etapa', () => {
  const ENTERED = new Date('2026-12-06T15:00:00.000Z');
  it.each([
    ['23 h 59 min', '2026-12-07T14:59:00.000Z', false],
    ['24 h exactas', '2026-12-07T15:00:00.000Z', false],
    ['24 h y 1 ms', '2026-12-07T15:00:00.001Z', true],
    ['3 días', '2026-12-09T15:00:00.000Z', true]
  ])('%s en la etapa → atorada %j', (_label, now, expected) => {
    expect(isStaleInStage({ stageEnteredAt: ENTERED, now: new Date(now) })).toBe(expected);
  });
});
