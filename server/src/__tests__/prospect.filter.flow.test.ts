// Flujo de prospectos, filtro (spec-11, T2–T4): "Voy a empezar" termina con T2b; "Menos de 6 meses" y "Tengo otro
// trabajo" se MARCAN, no se rechazan; sin ningún estado con ciudad activa al contestar T4 termina con T-SIN (la marca
// de T4 se guarda igual). Texto o media cuando se espera un botón → "Elige una opción de los botones 👇" + la misma
// pregunta, sin escribir. "menú"/"regresar" sacan al menú sin avanzar. Entorno: setup/prospect.setup.ts.
import { describe, expect, it } from 'vitest';
import {
  T2_HAS_BUSINESS,
  T2B_NOT_YET,
  T3_BUSINESS_AGE,
  T4_MAIN_ACTIVITY,
  T5_STATES,
  T_SIN,
  USE_BUTTONS
} from './helpers/prospectExpectedMessages.js';
import { ACTIVE_COVERAGE, EMPTY_COVERAGE } from './helpers/prospectFixtures.js';
import {
  expectAdvanced,
  expectFinished,
  expectNoWrite,
  givenCoverage,
  givenProspect,
  givenWriteReturns,
  sendPhoto,
  sentInOrder,
  tapButton,
  typeText
} from './helpers/prospectFlowHarness.js';
import { AT_BUSINESS_AGE, AT_HAS_BUSINESS, AT_MAIN_ACTIVITY, AT_STATE, DONE_NOT_YET } from './helpers/prospectSeeds.js';

describe('T2: ¿tienes un negocio funcionando hoy?', () => {
  it('"Sí, tengo negocio" → guarda la respuesta y pregunta el tiempo del negocio (T3)', async () => {
    givenProspect({ prospect: AT_HAS_BUSINESS });
    givenWriteReturns({ prospect: AT_BUSINESS_AGE });
    const result = await tapButton({ buttonId: 'PRS_HAS_BUSINESS_YES', title: 'Sí, tengo negocio' });
    expect(result).toStrictEqual({ handled: true });
    expectAdvanced({ from: 'HAS_BUSINESS', to: 'BUSINESS_AGE', set: { hasBusiness: true } });
    expect(sentInOrder()).toStrictEqual([T3_BUSINESS_AGE]);
  });

  it('"Voy a empezar" → T2b y termina (SALIO_VOY_A_EMPEZAR)', async () => {
    givenProspect({ prospect: AT_HAS_BUSINESS });
    givenWriteReturns({ prospect: DONE_NOT_YET });
    await tapButton({ buttonId: 'PRS_HAS_BUSINESS_NO', title: 'Voy a empezar' });
    expectFinished({ from: 'HAS_BUSINESS', outcome: 'SALIO_VOY_A_EMPEZAR', set: { hasBusiness: false } });
    expect(sentInOrder()).toStrictEqual([T2B_NOT_YET]);
  });

  it('escribe "sí" en lugar de tocar el botón → "Elige una opción…" y la misma pregunta, sin avanzar', async () => {
    givenProspect({ prospect: AT_HAS_BUSINESS });
    await typeText({ text: 'sí' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T2_HAS_BUSINESS]);
  });

  it('manda una foto → "Elige una opción…" y la misma pregunta', async () => {
    givenProspect({ prospect: AT_HAS_BUSINESS });
    await sendPhoto();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T2_HAS_BUSINESS]);
  });

  it('botón de otro paso (T4) → se repite T2, sin avanzar', async () => {
    givenProspect({ prospect: AT_HAS_BUSINESS });
    await tapButton({ buttonId: 'PRS_MAIN_ACTIVITY_YES', title: 'Sí, es la principal' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T2_HAS_BUSINESS]);
  });

  it('otro mensaje ya lo avanzó (la escritura condicional no encontró el paso) → no manda nada', async () => {
    givenProspect({ prospect: AT_HAS_BUSINESS });
    givenWriteReturns({ prospect: null });
    await tapButton({ buttonId: 'PRS_HAS_BUSINESS_YES', title: 'Sí, tengo negocio' });
    expect(sentInOrder()).toStrictEqual([]);
  });
});

describe('T3: tiempo del negocio', () => {
  it.each([
    { buttonId: 'PRS_AGE_MENOS_6_MESES', title: 'Menos de 6 meses', businessAge: 'MENOS_6_MESES', flags: ['NEGOCIO_MENOS_6_MESES'] },
    { buttonId: 'PRS_AGE_DE_6_A_12_MESES', title: 'De 6 a 12 meses', businessAge: 'DE_6_A_12_MESES', flags: [] },
    { buttonId: 'PRS_AGE_DE_1_A_3_ANOS', title: 'De 1 a 3 años', businessAge: 'DE_1_A_3_ANOS', flags: [] },
    { buttonId: 'PRS_AGE_MAS_DE_3_ANOS', title: 'Más de 3 años', businessAge: 'MAS_DE_3_ANOS', flags: [] }
  ] as const)('"$title" → guarda $businessAge, marcas $flags, y sigue a T4 (no se rechaza)', async ({ buttonId, title, businessAge, flags }) => {
    givenProspect({ prospect: AT_BUSINESS_AGE });
    givenWriteReturns({ prospect: { ...AT_MAIN_ACTIVITY, businessAge, flags: [...flags] } });
    await tapButton({ buttonId, title });
    expectAdvanced({ from: 'BUSINESS_AGE', to: 'MAIN_ACTIVITY', set: { businessAge }, flags });
    expect(sentInOrder()).toStrictEqual([T4_MAIN_ACTIVITY]);
  });

  it('escribe "2 años" → "Elige una opción…" y la lista otra vez', async () => {
    givenProspect({ prospect: AT_BUSINESS_AGE });
    await typeText({ text: '2 años' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T3_BUSINESS_AGE]);
  });

  it.each(['menú', 'regresar'])('"%s" → menú principal sin avanzar ni mandar nada del flujo', async (text) => {
    givenProspect({ prospect: AT_BUSINESS_AGE });
    const result = await typeText({ text });
    expect(result).toStrictEqual({ handled: true, goToMainMenu: true });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([]);
  });
});

describe('T4: ¿es tu actividad principal?', () => {
  it('"Sí, es la principal" → sin marca y pregunta el estado (T5) con los estados que se ofrecen', async () => {
    givenProspect({ prospect: AT_MAIN_ACTIVITY });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: AT_STATE });
    await tapButton({ buttonId: 'PRS_MAIN_ACTIVITY_YES', title: 'Sí, es la principal' });
    expectAdvanced({ from: 'MAIN_ACTIVITY', to: 'STATE', set: { isMainActivity: true }, flags: [] });
    expect(sentInOrder()).toStrictEqual([T5_STATES]);
  });

  it('"Tengo otro trabajo" → se marca OTRA_ACTIVIDAD y sigue (no se rechaza)', async () => {
    givenProspect({ prospect: AT_MAIN_ACTIVITY });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: { ...AT_STATE, isMainActivity: false, flags: ['OTRA_ACTIVIDAD'] } });
    await tapButton({ buttonId: 'PRS_MAIN_ACTIVITY_NO', title: 'Tengo otro trabajo' });
    expectAdvanced({ from: 'MAIN_ACTIVITY', to: 'STATE', set: { isMainActivity: false }, flags: ['OTRA_ACTIVIDAD'] });
    expect(sentInOrder()).toStrictEqual([T5_STATES]);
  });

  it('el panel no tiene ningún estado con ciudad activa → T-SIN y termina (SIN_COBERTURA_ESTADO)', async () => {
    givenProspect({ prospect: AT_MAIN_ACTIVITY });
    givenCoverage({ coverage: EMPTY_COVERAGE });
    givenWriteReturns({ prospect: { ...AT_MAIN_ACTIVITY, step: 'DONE', outcome: 'SIN_COBERTURA_ESTADO', isMainActivity: true } });
    await tapButton({ buttonId: 'PRS_MAIN_ACTIVITY_YES', title: 'Sí, es la principal' });
    expectFinished({ from: 'MAIN_ACTIVITY', outcome: 'SIN_COBERTURA_ESTADO', set: { isMainActivity: true }, flags: [] });
    expect(sentInOrder()).toStrictEqual([T_SIN]);
  });

  it('sin estados y "Tengo otro trabajo" → la marca OTRA_ACTIVIDAD se guarda igual al terminar', async () => {
    givenProspect({ prospect: AT_MAIN_ACTIVITY });
    givenCoverage({ coverage: EMPTY_COVERAGE });
    givenWriteReturns({ prospect: { ...AT_MAIN_ACTIVITY, step: 'DONE', outcome: 'SIN_COBERTURA_ESTADO', isMainActivity: false } });
    await tapButton({ buttonId: 'PRS_MAIN_ACTIVITY_NO', title: 'Tengo otro trabajo' });
    expectFinished({ from: 'MAIN_ACTIVITY', outcome: 'SIN_COBERTURA_ESTADO', set: { isMainActivity: false }, flags: ['OTRA_ACTIVIDAD'] });
    expect(sentInOrder()).toStrictEqual([T_SIN]);
  });

  it('manda una foto → "Elige una opción…" y T4 otra vez', async () => {
    givenProspect({ prospect: AT_MAIN_ACTIVITY });
    await sendPhoto();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T4_MAIN_ACTIVITY]);
  });
});
