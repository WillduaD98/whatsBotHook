// Piezas puras del barrido de recordatorios de pago (spec-50 E3, mappers/paymentReminderTurn.mapper.ts). Esperados
// literales del spec (sección 1, Bordes 1, 7 y P4 corregido, Q5):
// - turnos: −2 ANTES_2, −1 ANTES_1, día de pago DIA_MANANA (en la tarde, DIA_TARDE), atraso 1 ATRASO_1, 2 ATRASO_2,
//   3 o más MOROSO; el gancho y los avisos genéricos "antes" y "hoy" no son turnos;
// - ventanas: mañana de 9:00 a 12:00, tarde de 18:00 a 20:00 (las 9:00 y 18:00 justas abiertas, las 12:00 y 20:00 ya
//   cerradas); un envío manual cuenta como la mañana antes de las 18:00 y como la tarde desde las 18:00;
// - "Con acuerdo" apaga solo los 3 de atraso; liquidado, día inhábil o "aún no toca" no tienen turno;
// - un envío que ya empezó con Meta: rechazo de Meta → META_RECHAZO con su código y título; cualquier otra falla →
//   ENVIO_INCIERTO (nunca se reenvía).
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { MetaSendError } from '../errors/MetaErrores.js';
import { PilotoError } from '../errors/PilotoErrores.js';
import {
  manualReminderActionOf,
  selectReminderTargets,
  sendFailureOf,
  turnOfTemplate,
  turnsOfWindow,
  windowAt,
  windowPhaseAt
} from '../mappers/paymentReminderTurn.mapper.js';
import type { CreditPaymentLean } from '../types/creditPayment.types.js';
import type { PaymentDueInput } from './helpers/paymentReminderLogTest.types.js';

const AT = new Date('2026-12-16T15:00:00.000Z');

/** Un pago semanal sin liquidar con ese día de pago (lo demás, de base). */
function paymentDue(input: PaymentDueInput): CreditPaymentLean {
  return {
    _id: new Types.ObjectId(), numeroCredito: '000123', revision: 0, scheduledDay: input.dueDay, dueDay: input.dueDay, originalAmount: 750,
    currentAmount: null, amountUpdatedDay: null, appliedTotal: 0, applications: [], amountChanges: [], history: [], shortfall: null,
    streakEffects: [], progressBase: null, settledAt: null, updatedAt: AT, ...input.overrides
  };
}

describe('el turno de cada plantilla', () => {
  it.each([
    { template: 'faltan_dos_dias_pago_racha', window: 'MANANA', turn: 'ANTES_2' },
    { template: 'streak_alert', window: 'MANANA', turn: 'ANTES_1' },
    { template: 'due_date_action', window: 'MANANA', turn: 'DIA_MANANA' },
    { template: 'due_date_action', window: 'TARDE', turn: 'DIA_TARDE' },
    { template: 'atraso', window: 'MANANA', turn: 'ATRASO_1' },
    { template: 'atraso2', window: 'MANANA', turn: 'ATRASO_2' },
    { template: 'atrasolargo', window: 'MANANA', turn: 'MOROSO' },
    { template: 'prox_credito_gancho', window: 'MANANA', turn: null },
    { template: 'antes', window: 'MANANA', turn: null },
    { template: 'hoy', window: 'TARDE', turn: null }
  ] as const)('$template en la $window → $turn', ({ template, window, turn }) => {
    expect(turnOfTemplate({ templateKey: template, window })).toBe(turn);
  });

  it('los turnos de cada ventana: la tarde solo tiene el del día de pago', () => {
    expect([turnsOfWindow({ window: 'MANANA' }), turnsOfWindow({ window: 'TARDE' })]).toStrictEqual([
      // spec-55 E2 (cambio declarado): el gancho de renovación sale en la mañana, al final.
      ['ANTES_2', 'ANTES_1', 'DIA_MANANA', 'ATRASO_1', 'ATRASO_2', 'MOROSO', 'GANCHO_RENOVACION'],
      ['DIA_TARDE']
    ]);
  });
});

describe('las ventanas (hora de México en minutos)', () => {
  it.each([
    { label: '8:59', minute: 539, morning: 'ANTES', evening: 'ANTES' },
    { label: '9:00', minute: 540, morning: 'ABIERTA', evening: 'ANTES' },
    { label: '11:59', minute: 719, morning: 'ABIERTA', evening: 'ANTES' },
    { label: '12:00', minute: 720, morning: 'CERRADA', evening: 'ANTES' },
    { label: '17:59', minute: 1079, morning: 'CERRADA', evening: 'ANTES' },
    { label: '18:00', minute: 1080, morning: 'CERRADA', evening: 'ABIERTA' },
    { label: '19:59', minute: 1199, morning: 'CERRADA', evening: 'ABIERTA' },
    { label: '20:00', minute: 1200, morning: 'CERRADA', evening: 'CERRADA' }
  ])('$label → mañana $morning, tarde $evening', ({ minute, morning, evening }) => {
    expect([windowPhaseAt({ window: 'MANANA', minuteOfDay: minute }), windowPhaseAt({ window: 'TARDE', minuteOfDay: minute })]).toStrictEqual([morning, evening]);
  });

  it('un envío manual a las 17:59 cuenta como la mañana; a las 18:00, como la tarde', () => {
    expect([windowAt({ minuteOfDay: 1079 }), windowAt({ minuteOfDay: 1080 })]).toStrictEqual(['MANANA', 'TARDE']);
  });
});

describe('a qué pagos les toca un turno ahora (hoy miércoles 16 de diciembre de 2026)', () => {
  const TODAY = '2026-12-16';

  it.each([
    { label: 'pago el vie 18 (−2)', dueDay: '2026-12-18', window: 'MANANA', turns: ['ANTES_2'] },
    { label: 'pago el jue 17 (−1)', dueDay: '2026-12-17', window: 'MANANA', turns: ['ANTES_1'] },
    { label: 'pago hoy, mañana', dueDay: '2026-12-16', window: 'MANANA', turns: ['DIA_MANANA'] },
    { label: 'pago hoy, tarde', dueDay: '2026-12-16', window: 'TARDE', turns: ['DIA_TARDE'] },
    { label: 'pago el mar 15 (atraso 1)', dueDay: '2026-12-15', window: 'MANANA', turns: ['ATRASO_1'] },
    { label: 'pago el lun 14 (atraso 2)', dueDay: '2026-12-14', window: 'MANANA', turns: ['ATRASO_2'] },
    { label: 'pago el vie 11 (moroso)', dueDay: '2026-12-11', window: 'MANANA', turns: ['MOROSO'] },
    { label: 'pago el lun 21 (aún no toca)', dueDay: '2026-12-21', window: 'MANANA', turns: [] },
    { label: 'atraso en la tarde (solo sale de mañana)', dueDay: '2026-12-15', window: 'TARDE', turns: [] }
  ] as const)('$label, ventana $window → $turns', ({ dueDay, window, turns }) => {
    const targets = selectReminderTargets({ payments: [paymentDue({ dueDay })], today: TODAY, window });
    expect(targets.map((target) => target.key)).toStrictEqual(turns.map((turn) => ({ numeroCredito: '000123', dueDay, turn, day: TODAY })));
  });

  it('liquidado → nada', () => {
    const settled = paymentDue({ dueDay: '2026-12-16', overrides: { settledAt: AT } });
    expect(selectReminderTargets({ payments: [settled], today: TODAY, window: 'MANANA' })).toStrictEqual([]);
  });

  it('en un día inhábil (sábado 19) → nada', () => {
    expect(selectReminderTargets({ payments: [paymentDue({ dueDay: '2026-12-18' })], today: '2026-12-19', window: 'MANANA' })).toStrictEqual([]);
  });

  it('"Con acuerdo" apaga ATRASO_1, ATRASO_2 y MOROSO, pero no los de antes ni los del día de pago', () => {
    const reminderPrefs = { withAgreement: { by: 'ana', at: AT }, benefit: 'diferentes plazos en tu próximo crédito' } as const;
    const payments = ['2026-12-18', '2026-12-17', '2026-12-16', '2026-12-15', '2026-12-14', '2026-12-11'].map((dueDay) => paymentDue({ dueDay, overrides: { reminderPrefs } }));
    const turns = selectReminderTargets({ payments, today: TODAY, window: 'MANANA' }).map((target) => target.key.turn);
    expect(turns).toStrictEqual(['ANTES_2', 'ANTES_1', 'DIA_MANANA']);
  });
});

describe('cómo quedó un envío que ya empezó con Meta', () => {
  it.each([
    { label: 'Meta rechazó el aviso genérico', error: new MetaSendError({ metaCode: 131026, metaTitle: 'Message undeliverable' }), failure: { reason: 'META_RECHAZO', metaReason: '131026: Message undeliverable' } },
    {
      label: 'Meta rechazó la plantilla del piloto', error: new PilotoError({ pilotoCode: 'META_PLANTILLA_NO_EXISTE' }),
      failure: { reason: 'META_RECHAZO', metaReason: 'Meta no encuentra la plantilla: revisa que el nombre sea exacto, que esté aprobada y el idioma (es_MX)' }
    },
    // spec-55 E2 (cambio declarado): FALTA_IMAGEN_GANCHO ya no existe; "otro error del piloto" se fija con otro código.
    { label: 'otro error del piloto', error: new PilotoError({ pilotoCode: 'RENOVACION_NO_AUTORIZADA' }), failure: { reason: 'ENVIO_INCIERTO', metaReason: null } },
    // spec-55 E2 (orden cupo → claim → subida → envío): si la imagen no subió o ya no estaba, ningún mensaje salió.
    { label: 'no se pudo subir la imagen del gancho', error: new PilotoError({ pilotoCode: 'SUBIDA_IMAGEN_FALLO' }), failure: { reason: 'SUBIDA_IMAGEN_FALLO', metaReason: null } },
    { label: 'falta la imagen del nivel del gancho', error: new PilotoError({ pilotoCode: 'FALTA_IMAGEN_NIVEL', levelNumber: 3 }), failure: { reason: 'FALTA_IMAGEN_NIVEL', metaReason: null, level: 3 } }, // E2 R1 (cambio declarado): con su nivel
    { label: 'timeout o red', error: new Error('timeout of 15000ms exceeded'), failure: { reason: 'ENVIO_INCIERTO', metaReason: null } },
    { label: 'algo que no es Error', error: 'falla rara', failure: { reason: 'ENVIO_INCIERTO', metaReason: null } }
  ])('$label → $failure.reason', ({ error, failure }) => {
    expect(sendFailureOf({ error })).toStrictEqual(failure);
  });
});

// spec-50 E3 R1, "Reenvío manual" (WD): qué hace el botón manual según la fila de hoy de su turno.
describe('el botón manual según la fila de hoy', () => {
  const SENDING_DUE_DAY = { kind: 'BLOCKED', code: 'RECORDATORIO_SALIENDO' };
  const ALREADY_SENT = { kind: 'BLOCKED', code: 'RECORDATORIO_YA_ENVIADO' };
  it.each([
    { turn: 'DIA_MANANA', status: 'ENVIANDO', action: SENDING_DUE_DAY },
    { turn: 'DIA_TARDE', status: 'ENVIANDO', action: SENDING_DUE_DAY },
    { turn: 'DIA_MANANA', status: 'ENVIADO', action: { kind: 'RESEND' } },
    { turn: 'DIA_TARDE', status: 'ENVIADO', action: { kind: 'RESEND' } },
    { turn: 'ANTES_2', status: 'ENVIANDO', action: ALREADY_SENT },
    { turn: 'ANTES_1', status: 'ENVIADO', action: ALREADY_SENT },
    { turn: 'MOROSO', status: 'ENVIADO', action: ALREADY_SENT },
    { turn: 'ATRASO_1', status: null, action: { kind: 'CLAIM' } },
    { turn: 'ATRASO_2', status: 'PENDIENTE', action: { kind: 'CLAIM' } },
    { turn: 'DIA_MANANA', status: 'NO_ENVIADO', action: { kind: 'CLAIM' } },
    { turn: 'DIA_TARDE', status: 'OMITIDO', action: { kind: 'CLAIM' } }
  ] as const)('$turn con fila $status → $action.kind', ({ turn, status, action }) => {
    expect(manualReminderActionOf({ turn, status })).toStrictEqual(action);
  });
});
