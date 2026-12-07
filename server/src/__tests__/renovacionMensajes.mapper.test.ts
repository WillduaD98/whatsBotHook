// Tests de los mensajes del flujo de renovación: la lista de plazos y los textos con montos/cuotas (con centavos).
import { describe, it, expect } from 'vitest';
import {
  buildAmountAboveLimitText,
  buildAppointmentBookedText,
  buildOfferText,
  buildTermList,
  buildWeeklyPaymentText,
  RENEWAL_BUTTONS
} from '../mappers/renovacionMensajes.mapper';
import type { RenewalClientProfile } from '../types/renovacion.types';

const maria: RenewalClientProfile = {
  numeroCredito: '10483',
  limite: 10000,
  plazos: [4, 8, 12, 16],
  tasaSemanal: 0.025,
  racha: 7,
  nivel: 2
};

describe('buildTermList', () => {
  it('una opción por plazo del cliente, con su cuota estimada (tabla del negocio con $5,000)', () => {
    const list = buildTermList({ client: maria, amount: 5000 });
    expect(list.rows).toEqual([
      { id: 'RENOV_PLAZO_4', title: '4 semanas', description: '~$1,375/semana' },
      { id: 'RENOV_PLAZO_8', title: '8 semanas', description: '~$750/semana' },
      { id: 'RENOV_PLAZO_12', title: '12 semanas', description: '~$541.67/semana' },
      { id: 'RENOV_PLAZO_16', title: '16 semanas', description: '~$437.50/semana' }
    ]);
  });

  it('quien solo tiene 4/8/12 no ve el de 16', () => {
    const list = buildTermList({ client: { ...maria, plazos: [4, 8, 12] }, amount: 5000 });
    expect(list.rows.map((row) => row.id)).toEqual(['RENOV_PLAZO_4', 'RENOV_PLAZO_8', 'RENOV_PLAZO_12']);
  });
});

describe('textos', () => {
  it('el cálculo va un dato por línea, con centavos cuando los hay', () => {
    const text = buildWeeklyPaymentText({ request: { amount: 5000, termWeeks: 12, weeklyPayment: 541.67 } });
    expect(text).toContain('💰 Monto: *$5,000*\n📆 Plazo: *12 semanas*\n💵 Tu tanda: *~$541.67/semana*');
  });

  it('cada mención de racha lleva 🔥', () => {
    const text = buildWeeklyPaymentText({ request: { amount: 5000, termWeeks: 12, weeklyPayment: 541.67 } });
    expect(text).toContain('🔥 ¡Continúa creciendo tu racha! Con 2 créditos más con buenas rachas 🔥 subes al siguiente nivel');
  });

  it('el rebote por límite le dice cuál es su límite', () => {
    expect(buildAmountAboveLimitText({ limit: 10000 })).toBe('Tu límite es *$10,000*, dame uno igual o menor 🙏');
  });

  it('la confirmación repite exactamente lo que se agendó, un dato por línea', () => {
    expect(buildAppointmentBookedText({ request: { amount: 8000, termWeeks: 8, weeklyPayment: 1200 } })).toContain(
      '💰 Monto: *$8,000*\n📆 Plazo: *8 semanas*\n💵 Tu tanda: *~$1,200/semana*'
    );
  });

  it('el recordatorio del pago aclara que si ya pagó, haga caso omiso', () => {
    const text = buildAppointmentBookedText({ request: { amount: 8000, termWeeks: 8, weeklyPayment: 1200 } });
    expect(text).toContain('Si ya hiciste tu pago, haz caso omiso.');
    expect(text).not.toContain('Primero completa tu pago de hoy');
  });

  it('la oferta (entrada por "renovar") resume racha en pagos, nivel, límite y plazos', () => {
    const text = buildOfferText({ client: maria, clientName: 'María López' });
    expect(text).toContain('🎉 María López, mira lo que has logrado:');
    expect(text).toContain('*7 pagos* en tiempo y forma');
    expect(text).toContain('*Nivel 2*');
    expect(text).toContain('Tu límite: *$10,000*');
    expect(text).toContain('Plazos: 4, 8, 12 y 16 semanas');
  });
});

describe('RENEWAL_BUTTONS', () => {
  it('todos los títulos caben en el límite de 20 caracteres de Meta', () => {
    for (const boton of Object.values(RENEWAL_BUTTONS)) {
      expect([...boton.title].length).toBeLessThanOrEqual(20);
    }
  });
});
