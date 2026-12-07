// Flujo de prospectos, calculadora (spec-11, T8–T10): monto → plazo → estimado. El pago semanal es flat 2.5 % semanal
// (el mismo cálculo que la renovación), con esperados calculados a mano: pago = monto / semanas + 2.5 % del monto, a
// centavos. Dinero con formato "$5,000" / "$750" / "$541.67" (precisión 7). "Cambiar monto" vuelve a T8. "Seguir"
// (spec-12 precisión 1) pasa de RESULT a BUSINESS_DESCRIPTION con una escritura condicional (solo si seguía en RESULT y
// en curso) y pregunta N1; si dos "Seguir" llegan juntos, solo el que gana la escritura pregunta N1 (carrera de
// spec-11).
import { describe, expect, it } from 'vitest';
import {
  N1_BUSINESS_DESCRIPTION,
  T8_AMOUNT,
  T9_TERM,
  T10_5000_12,
  T10_5000_16,
  T10_5000_4,
  T10_5000_8,
  USE_BUTTONS
} from './helpers/prospectExpectedMessages.js';
import {
  expectAdvanced,
  expectNoWrite,
  givenProspect,
  givenWriteReturns,
  sentInOrder,
  tapButton,
  typeText
} from './helpers/prospectFlowHarness.js';
import { AT_AMOUNT, AT_BUSINESS_DESCRIPTION, AT_RESULT, AT_TERM } from './helpers/prospectSeeds.js';

describe('T8: monto', () => {
  it('"$5,000" → guarda el monto y pregunta el plazo (T9)', async () => {
    givenProspect({ prospect: AT_AMOUNT });
    givenWriteReturns({ prospect: AT_TERM });
    await tapButton({ buttonId: 'PRS_AMOUNT_5000', title: '$5,000' });
    expectAdvanced({ from: 'AMOUNT', to: 'TERM', set: { amount: 5000 } });
    expect(sentInOrder()).toStrictEqual([T9_TERM]);
  });

  it('escribe "7000" → "Elige una opción…" y T8 otra vez (no hay montos libres)', async () => {
    givenProspect({ prospect: AT_AMOUNT });
    await typeText({ text: '7000' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T8_AMOUNT]);
  });
});

describe('T9: plazo y pago semanal estimado', () => {
  it('$5,000 a 8 semanas → guarda $750 y muestra T10', async () => {
    givenProspect({ prospect: AT_TERM });
    givenWriteReturns({ prospect: AT_RESULT });
    await tapButton({ buttonId: 'PRS_TERM_8', title: '8 semanas' });
    expectAdvanced({ from: 'TERM', to: 'RESULT', set: { termWeeks: 8, weeklyPayment: 750 } });
    expect(sentInOrder()).toStrictEqual([T10_5000_8]);
  });

  it('$5,000 a 12 semanas → guarda $541.67 y muestra T10 con centavos', async () => {
    givenProspect({ prospect: AT_TERM });
    givenWriteReturns({ prospect: { ...AT_RESULT, termWeeks: 12, weeklyPayment: 541.67 } });
    await tapButton({ buttonId: 'PRS_TERM_12', title: '12 semanas' });
    expectAdvanced({ from: 'TERM', to: 'RESULT', set: { termWeeks: 12, weeklyPayment: 541.67 } });
    expect(sentInOrder()).toStrictEqual([T10_5000_12]);
  });

  it.each([
    { amount: 3000, weeks: 4, payment: 825 },
    { amount: 3000, weeks: 16, payment: 262.5 },
    { amount: 8000, weeks: 12, payment: 866.67 },
    { amount: 10000, weeks: 12, payment: 1083.33 },
    { amount: 15000, weeks: 16, payment: 1312.5 },
    { amount: 20000, weeks: 12, payment: 2166.67 }
  ] as const)('$amount a $weeks semanas → se guarda $payment por semana', async ({ amount, weeks, payment }) => {
    givenProspect({ prospect: { ...AT_TERM, amount } });
    givenWriteReturns({ prospect: { ...AT_RESULT, amount, termWeeks: weeks, weeklyPayment: payment } });
    await tapButton({ buttonId: `PRS_TERM_${weeks}`, title: `${weeks} semanas` });
    expectAdvanced({ from: 'TERM', to: 'RESULT', set: { termWeeks: weeks, weeklyPayment: payment } });
  });

  // spec-12 ronda 6 (WD 2026-12-07: "El CAT cambia por plazo…", spec-12:509): T10 completo para los 4 plazos. La línea
  // del CAT lleva el CAT del plazo elegido, con los valores que puso WD; el pago y el resto no cambian.
  it.each([
    { weeks: 4 as const, payment: 1375, expected: T10_5000_4 },
    { weeks: 8 as const, payment: 750, expected: T10_5000_8 },
    { weeks: 12 as const, payment: 541.67, expected: T10_5000_12 },
    { weeks: 16 as const, payment: 437.5, expected: T10_5000_16 }
  ])('5,000 pesos a $weeks semanas → T10 completo con su pago y el CAT de su plazo', async ({ weeks, payment, expected }) => {
    givenProspect({ prospect: AT_TERM });
    givenWriteReturns({ prospect: { ...AT_RESULT, termWeeks: weeks, weeklyPayment: payment } });
    await tapButton({ buttonId: `PRS_TERM_${weeks}`, title: `${weeks} semanas` });
    expectAdvanced({ from: 'TERM', to: 'RESULT', set: { termWeeks: weeks, weeklyPayment: payment } });
    expect(sentInOrder()).toStrictEqual([expected]);
  });

  it('manda "8" escrito → "Elige una opción…" y T9', async () => {
    givenProspect({ prospect: AT_TERM });
    await typeText({ text: '8' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T9_TERM]);
  });
});

describe('T10: resultado', () => {
  it('"Cambiar monto" → vuelve a T8', async () => {
    givenProspect({ prospect: AT_RESULT });
    givenWriteReturns({ prospect: { ...AT_RESULT, step: 'AMOUNT' } });
    await tapButton({ buttonId: 'PRS_RESULT_CHANGE_AMOUNT', title: 'Cambiar monto' });
    expectAdvanced({ from: 'RESULT', to: 'AMOUNT' });
    expect(sentInOrder()).toStrictEqual([T8_AMOUNT]);
  });

  it('"Seguir" → pasa a BUSINESS_DESCRIPTION (escritura condicional) y pregunta N1; sigue en el flujo', async () => {
    givenProspect({ prospect: AT_RESULT });
    givenWriteReturns({ prospect: AT_BUSINESS_DESCRIPTION });
    const result = await tapButton({ buttonId: 'PRS_RESULT_CONTINUE', title: 'Seguir' });
    expect(result).toStrictEqual({ handled: true });
    expectAdvanced({ from: 'RESULT', to: 'BUSINESS_DESCRIPTION' });
    expect(sentInOrder()).toStrictEqual([N1_BUSINESS_DESCRIPTION]);
  });

  it('"Seguir" que pierde la carrera (otro "Seguir" ya movió el paso: la escritura no encuentra RESULT) → no manda N1 otra vez', async () => {
    givenProspect({ prospect: AT_RESULT });
    givenWriteReturns({ prospect: null });
    const result = await tapButton({ buttonId: 'PRS_RESULT_CONTINUE', title: 'Seguir' });
    expect(result).toStrictEqual({ handled: true });
    expectAdvanced({ from: 'RESULT', to: 'BUSINESS_DESCRIPTION' });
    expect(sentInOrder()).toStrictEqual([]);
  });

  it('escribe "gracias" → "Elige una opción…" y T10 con el mismo estimado', async () => {
    givenProspect({ prospect: AT_RESULT });
    await typeText({ text: 'gracias' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T10_5000_8]);
  });
});
