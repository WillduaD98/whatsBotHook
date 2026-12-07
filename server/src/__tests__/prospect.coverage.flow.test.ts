// Flujo de prospectos, cobertura (spec-11, T5–T7): estado (u "Otro estado" → T5b → T-SIN), ciudad (u "Otra ciudad" →
// T6b → T-SIN), aviso de privacidad (T-AVISO: "No acepto" termina) y ubicación (T7). La ubicación se clasifica contra
// las zonas efectivas: SIN_COBERTURA → T-SIN-ZONA y termina; REVISAR o CON siguen igual para el prospecto (no ve la
// diferencia); fuera de la ciudad elegida se MARCA. Sin ubicación NUNCA se avanza (T7b sin salida) y ningún texto
// menciona el pin ni buscar la dirección (WD, antifraude). "menú" sí saca al menú, sin avanzar (precisión 1).
import { describe, expect, it } from 'vitest';
import {
  T5_STATES,
  T5B_OTHER_STATE,
  T6_GTO_CITIES,
  T6B_OTHER_CITY,
  T7_LOCATION,
  T7B_LOCATION_RETRY,
  T8_AMOUNT,
  T_AVISO,
  T_AVISO_REJECTED,
  T_SIN,
  T_SIN_ZONA,
  USE_BUTTONS
} from './helpers/prospectExpectedMessages.js';
import {
  ACTIVE_COVERAGE,
  AGS_ID,
  GTO_ID,
  GTO_LEAN,
  LEON_CENTRO_LEAN,
  LEON_ID,
  LEON_LEAN,
  LEON_POINT,
  NORTH_30001_M,
  NORTH_999_M,
  SILAO_LEAN,
  SILAO_REVISAR_LEAN,
  XALAPA_ID
} from './helpers/prospectFixtures.js';
import {
  expectAdvanced,
  expectFinished,
  expectMarkedInFlow,
  expectNoWrite,
  givenCoverage,
  givenProspect,
  givenWriteReturns,
  sendPhoto,
  sentInOrder,
  shareLocation,
  tapButton,
  typeText
} from './helpers/prospectFlowHarness.js';
import { AT_AMOUNT, AT_CITY, AT_LOCATION, AT_OTHER_CITY, AT_OTHER_STATE, AT_PRIVACY, AT_STATE, DONE_NOT_YET } from './helpers/prospectSeeds.js';

describe('T5: estado', () => {
  it('Guanajuato → guarda el estado y pregunta la ciudad (T6) con sus ciudades activas', async () => {
    givenProspect({ prospect: AT_STATE });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: AT_CITY });
    await tapButton({ buttonId: `PRS_STATE_${GTO_ID}`, title: 'Guanajuato' });
    expectAdvanced({ from: 'STATE', to: 'CITY', set: { stateId: GTO_LEAN._id } });
    expect(sentInOrder()).toStrictEqual([T6_GTO_CITIES]);
  });

  it('"Otro estado" → T5b (que lo escriba)', async () => {
    givenProspect({ prospect: AT_STATE });
    givenWriteReturns({ prospect: AT_OTHER_STATE });
    await tapButton({ buttonId: 'PRS_STATE_OTHER', title: 'Otro estado' });
    expectAdvanced({ from: 'STATE', to: 'OTHER_STATE' });
    expect(sentInOrder()).toStrictEqual([T5B_OTHER_STATE]);
  });

  it('un estado que ya no se ofrece (Aguascalientes, sin ciudades activas) → "Elige una opción…" y T5 de hoy', async () => {
    givenProspect({ prospect: AT_STATE });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    await tapButton({ buttonId: `PRS_STATE_${AGS_ID}`, title: 'Aguascalientes' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T5_STATES]);
  });

  it('escribe "Guanajuato" en lugar de tocar la lista → "Elige una opción…" y T5', async () => {
    givenProspect({ prospect: AT_STATE });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    await typeText({ text: 'Guanajuato' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T5_STATES]);
  });
});

describe('T5b / T6b: "Otro estado" y "Otra ciudad"', () => {
  it('T5b: escribe "  Chihuahua  " → se guarda sin espacios, T-SIN y termina (SIN_COBERTURA_ESTADO)', async () => {
    givenProspect({ prospect: AT_OTHER_STATE });
    givenWriteReturns({ prospect: { ...AT_OTHER_STATE, step: 'DONE', outcome: 'SIN_COBERTURA_ESTADO', otherStateText: 'Chihuahua' } });
    await typeText({ text: '  Chihuahua  ' });
    expectFinished({ from: 'OTHER_STATE', outcome: 'SIN_COBERTURA_ESTADO', set: { otherStateText: 'Chihuahua' } });
    expect(sentInOrder()).toStrictEqual([T_SIN]);
  });

  it('T5b: un texto de 61 caracteres se guarda recortado a 60, sin volver a pedirlo', async () => {
    givenProspect({ prospect: AT_OTHER_STATE });
    givenWriteReturns({ prospect: { ...AT_OTHER_STATE, step: 'DONE', outcome: 'SIN_COBERTURA_ESTADO' } });
    await typeText({ text: `${'E'.repeat(60)}X` });
    expectFinished({ from: 'OTHER_STATE', outcome: 'SIN_COBERTURA_ESTADO', set: { otherStateText: 'E'.repeat(60) } });
    expect(sentInOrder()).toStrictEqual([T_SIN]);
  });

  it.each([
    { label: 'una foto', send: () => sendPhoto() },
    { label: 'solo espacios', send: () => typeText({ text: '   ' }) }
  ])('T5b: $label → se repite solo la pregunta (sin "Elige…": no hay botones), sin escribir', async ({ send }) => {
    givenProspect({ prospect: AT_OTHER_STATE });
    await send();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([T5B_OTHER_STATE]);
  });

  it('T6b: escribe "Celaya" → T-SIN y termina (SIN_COBERTURA_CIUDAD)', async () => {
    givenProspect({ prospect: AT_OTHER_CITY });
    givenWriteReturns({ prospect: { ...AT_OTHER_CITY, step: 'DONE', outcome: 'SIN_COBERTURA_CIUDAD', otherCityText: 'Celaya' } });
    await typeText({ text: 'Celaya' });
    expectFinished({ from: 'OTHER_CITY', outcome: 'SIN_COBERTURA_CIUDAD', set: { otherCityText: 'Celaya' } });
    expect(sentInOrder()).toStrictEqual([T_SIN]);
  });

  it('T6b: una foto → se repite solo la pregunta', async () => {
    givenProspect({ prospect: AT_OTHER_CITY });
    await sendPhoto();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([T6B_OTHER_CITY]);
  });
});

describe('T6: ciudad', () => {
  it('León → guarda la ciudad y manda el aviso de privacidad (T-AVISO) antes de pedir la ubicación', async () => {
    givenProspect({ prospect: AT_CITY });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: AT_PRIVACY });
    await tapButton({ buttonId: `PRS_CITY_${LEON_ID}`, title: 'León' });
    expectAdvanced({ from: 'CITY', to: 'PRIVACY', set: { cityId: LEON_LEAN._id } });
    expect(sentInOrder()).toStrictEqual([T_AVISO]);
  });

  it('"Otra ciudad" → T6b', async () => {
    givenProspect({ prospect: AT_CITY });
    givenWriteReturns({ prospect: AT_OTHER_CITY });
    await tapButton({ buttonId: 'PRS_CITY_OTHER', title: 'Otra ciudad' });
    expectAdvanced({ from: 'CITY', to: 'OTHER_CITY' });
    expect(sentInOrder()).toStrictEqual([T6B_OTHER_CITY]);
  });

  it('una ciudad de otro estado (Xalapa, Veracruz) → "Elige una opción…" y las ciudades de Guanajuato', async () => {
    givenProspect({ prospect: AT_CITY });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    await tapButton({ buttonId: `PRS_CITY_${XALAPA_ID}`, title: 'Xalapa' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T6_GTO_CITIES]);
  });
});

describe('T-AVISO: aviso de privacidad', () => {
  it('"Acepto ✅" → guarda la fecha de aceptación y pide la ubicación (T7)', async () => {
    givenProspect({ prospect: AT_PRIVACY });
    givenWriteReturns({ prospect: AT_LOCATION });
    await tapButton({ buttonId: 'PRS_PRIVACY_ACCEPT', title: 'Acepto ✅' });
    expectAdvanced({ from: 'PRIVACY', to: 'LOCATION', set: { privacyAcceptedAt: expect.any(Date) } });
    expect(sentInOrder()).toStrictEqual([T7_LOCATION]);
  });

  it('"No acepto" → se despide y termina (NO_ACEPTO_AVISO), sin pedir la ubicación', async () => {
    givenProspect({ prospect: AT_PRIVACY });
    givenWriteReturns({ prospect: { ...AT_PRIVACY, step: 'DONE', outcome: 'NO_ACEPTO_AVISO' } });
    await tapButton({ buttonId: 'PRS_PRIVACY_REJECT', title: 'No acepto' });
    expectFinished({ from: 'PRIVACY', outcome: 'NO_ACEPTO_AVISO' });
    expect(sentInOrder()).toStrictEqual([T_AVISO_REJECTED]);
  });

  it('escribe "ok" → "Elige una opción…" y el aviso otra vez', async () => {
    givenProspect({ prospect: AT_PRIVACY });
    await typeText({ text: 'ok' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, T_AVISO]);
  });
});

describe('T7: sin ubicación no se avanza nunca (T7b sin salida)', () => {
  it.each([
    { label: 'escribe su dirección', send: () => typeText({ text: 'Calle Madero 123, Centro' }) },
    { label: 'manda una foto', send: () => sendPhoto() },
    { label: 'toca un botón viejo (Acepto)', send: () => tapButton({ buttonId: 'PRS_PRIVACY_ACCEPT', title: 'Acepto ✅' }) },
    { label: 'escribe "no puedo ahora"', send: () => typeText({ text: 'no puedo ahora' }) }
  ])('$label → solo T7b con el botón otra vez, sin escribir nada', async ({ send }) => {
    givenProspect({ prospect: AT_LOCATION });
    const result = await send();
    expect(result).toStrictEqual({ handled: true });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([T7B_LOCATION_RETRY]);
  });

  it('ningún texto del paso de ubicación menciona el pin ni buscar la dirección', () => {
    for (const message of [T7_LOCATION, T7B_LOCATION_RETRY]) {
      const body = message.kind === 'location' ? message.body.toLowerCase() : '';
      for (const word of ['pin', 'busca', 'dirección', 'mueve', 'mover']) expect(body.includes(word)).toBe(false);
    }
  });

  it.each(['menú', 'regresar'])('"%s" → menú principal, sin avanzar (salir no lleva a la calculadora)', async (text) => {
    givenProspect({ prospect: AT_LOCATION });
    const result = await typeText({ text });
    expect(result).toStrictEqual({ handled: true, goToMainMenu: true });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([]);
  });
});

describe('T7: la ubicación que comparte', () => {
  it('centro de León, eligió León → CON_COBERTURA por "Centro", sin marca, y pregunta el monto (T8)', async () => {
    givenProspect({ prospect: AT_LOCATION });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: AT_AMOUNT });
    expect(await shareLocation({ location: LEON_POINT })).toBe(true);
    expectMarkedInFlow();
    expectAdvanced({
      from: 'LOCATION',
      to: 'AMOUNT',
      set: { location: LEON_POINT, coverageKind: 'CON_COBERTURA', matchedCircleId: LEON_CENTRO_LEAN._id },
      flags: []
    });
    expect(sentInOrder()).toStrictEqual([T8_AMOUNT]);
  });

  it('cae en REVISAR (Silao) y en León, eligió León → se guarda REVISAR_ASESOR; el prospecto ve lo mismo (T8)', async () => {
    givenProspect({ prospect: AT_LOCATION });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: { ...AT_AMOUNT, location: NORTH_999_M, coverageKind: 'REVISAR_ASESOR', matchedCircleId: SILAO_REVISAR_LEAN._id } });
    await shareLocation({ location: NORTH_999_M });
    expectAdvanced({
      from: 'LOCATION',
      to: 'AMOUNT',
      set: { location: NORTH_999_M, coverageKind: 'REVISAR_ASESOR', matchedCircleId: SILAO_REVISAR_LEAN._id },
      flags: []
    });
    expect(sentInOrder()).toStrictEqual([T8_AMOUNT]);
  });

  it('eligió Silao pero la ubicación solo cae en León → se marca UBICACION_FUERA_DE_CIUDAD y sigue (no se rechaza)', async () => {
    givenProspect({ prospect: { ...AT_LOCATION, cityId: SILAO_LEAN._id } });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: { ...AT_AMOUNT, cityId: SILAO_LEAN._id, flags: ['UBICACION_FUERA_DE_CIUDAD'] } });
    await shareLocation({ location: LEON_POINT });
    expectAdvanced({
      from: 'LOCATION',
      to: 'AMOUNT',
      set: { location: LEON_POINT, coverageKind: 'CON_COBERTURA', matchedCircleId: LEON_CENTRO_LEAN._id },
      flags: ['UBICACION_FUERA_DE_CIUDAD']
    });
    expect(sentInOrder()).toStrictEqual([T8_AMOUNT]);
  });

  it('fuera de todas las zonas → T-SIN-ZONA y termina (SIN_COBERTURA_ZONA), con la ubicación guardada y sin zona', async () => {
    givenProspect({ prospect: AT_LOCATION });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    givenWriteReturns({ prospect: { ...AT_LOCATION, step: 'DONE', outcome: 'SIN_COBERTURA_ZONA', location: NORTH_30001_M } });
    await shareLocation({ location: NORTH_30001_M });
    expectFinished({ from: 'LOCATION', outcome: 'SIN_COBERTURA_ZONA', set: { location: NORTH_30001_M, coverageKind: 'SIN_COBERTURA' } });
    expect(sentInOrder()).toStrictEqual([T_SIN_ZONA]);
  });

  it.each([
    { label: 'nunca entró al flujo', prospect: null },
    { label: 'va en otro paso (monto)', prospect: AT_AMOUNT },
    { label: 'ya terminó', prospect: DONE_NOT_YET }
  ])('$label → no es del flujo (false): no escribe ni manda nada', async ({ prospect }) => {
    givenProspect({ prospect });
    expect(await shareLocation({ location: LEON_POINT })).toBe(false);
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([]);
  });
});
