// Flujo de prospectos, entrada (spec-11 paso 1 y precisión 6; spec-12 precisiones 3 y 4): por palabra de campaña o
// "información". Si nunca entró, ya terminó o salió → empieza de nuevo: bienvenida T1 + T2, borrando las respuestas
// y marcas anteriores (también las de la parte 2). Si va a la mitad (EN_CURSO, incluido T10 en pantalla y los pasos
// de la parte 2) → se le repite la pregunta en la que va, sin "Elige…" y sin escribir. spec-12:
// - POR_CONFIRMAR → C-espera, nunca reinicia (precisión 3).
// - CITA_CONFIRMADA → hasta el día de la visita inclusive se repite C2; después, solicitud nueva (precisión 4). "Hoy"
//   es el día en México.
// Un mensaje con la conversación en el flujo pero el prospecto ya terminado → menú principal; POR_CONFIRMAR → C-espera
// ("menú"/"regresar" → menú).
import { describe, expect, it } from 'vitest';
import { OUT_MESSAGE_ID, prospectMocks } from './helpers/prospectFlowMocks.js';
import {
  C2_THURSDAY_10_DEC,
  C_WAITING,
  N1_BUSINESS_DESCRIPTION,
  T1_WELCOME,
  T1_WELCOME_TEXT,
  T2_HAS_BUSINESS,
  T5_STATES,
  T6_GTO_CITIES,
  T7_LOCATION,
  T10_5000_8
} from './helpers/prospectExpectedMessages.js';
import { ACTIVE_COVERAGE } from './helpers/prospectFixtures.js';
import {
  enterFlow,
  expectMarkedInFlow,
  expectNoWrite,
  givenCoverage,
  givenNow,
  givenProspect,
  givenWriteReturns,
  sentInOrder,
  typeText
} from './helpers/prospectFlowHarness.js';
import {
  AT_CITY,
  AT_HAS_BUSINESS,
  AT_LOCATION,
  AT_RESULT,
  AT_BUSINESS_DESCRIPTION,
  AT_STATE,
  AWAITING_VISIT,
  DONE_HANDED_TO_PERSON,
  DONE_NOT_YET,
  PROSPECT_WAID,
  VISIT_CONFIRMED
} from './helpers/prospectSeeds.js';


/** Reinicio literal (Implementador, operación `restartProspect`): primer paso, en curso, sin marcas ni respuestas. */
function expectRestarted(): void {
  expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledTimes(1);
  expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledWith(
    { waId: PROSPECT_WAID },
    {
      // spec-43 (cambio declarado): reiniciar limpia el tope de 24 h del texto de cierre.
      $set: { step: 'HAS_BUSINESS', outcome: 'EN_CURSO', flags: [], businessPhotos: [], startedAt: expect.any(Date), closedReplyAt: null },
      $unset: {
        hasBusiness: '',
        businessAge: '',
        isMainActivity: '',
        stateId: '',
        cityId: '',
        otherStateText: '',
        otherCityText: '',
        privacyAcceptedAt: '',
        location: '',
        coverageKind: '',
        matchedCircleId: '',
        amount: '',
        termWeeks: '',
        weeklyPayment: '',
        businessDescription: '',
        openDays: '',
        fullName: '',
        addressProof: '',
        submittedAt: '',
        visitDate: '',
        confirmedBy: '',
        confirmedAt: '',
        finishedAt: '',
        // spec-20 "Inventario": el aviso de fotos faltantes también se borra al reiniciar.
        lastPhotoAt: '',
        photosNoticeCount: ''
      }
    },
    { upsert: true, returnDocument: 'after' }
  );
}

describe('entrada: empieza de nuevo', () => {
  it.each([
    { label: 'nunca entró', prospect: null },
    { label: 'salió con "Voy a empezar"', prospect: DONE_NOT_YET },
    { label: 'pasó con una persona a la mitad (PASO_A_PERSONA)', prospect: DONE_HANDED_TO_PERSON }
  ])('$label → bienvenida T1 y T2, con las respuestas y marcas anteriores borradas', async ({ prospect }) => {
    givenProspect({ prospect });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expectRestarted();
    expectMarkedInFlow();
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
  });

  it('si Mongo no devuelve el prospecto después del upsert, es falla nuestra: sube el error y no se manda nada', async () => {
    givenProspect({ prospect: null });
    givenWriteReturns({ prospect: null });
    await expect(enterFlow()).rejects.toThrow();
    expect(sentInOrder()).toStrictEqual([]);
  });
});

// spec-12 ronda 5e (los envíos pasan a *Input sin cambiar conducta): cada mensaje que sale queda en el historial con el
// messageId que devolvió Meta; botones y listas, con su texto más "Opciones: …" y tipo interactive.
describe('historial de lo que manda el flujo', () => {
  it('bienvenida: T1 (texto) y T2 (botones) guardados en orden con su messageId', async () => {
    givenProspect({ prospect: null });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expect(prospectMocks.saveOutgoingMessage.mock.calls).toStrictEqual([
      [{ waId: PROSPECT_WAID, text: T1_WELCOME_TEXT, messageId: OUT_MESSAGE_ID }],
      [{ waId: PROSPECT_WAID, text: '¿Tienes un negocio funcionando hoy?\n\nOpciones: Sí, tengo negocio | Voy a empezar', type: 'interactive', messageId: OUT_MESSAGE_ID }]
    ]);
  });

  it('una lista (T6, ciudades) se guarda con su texto y opciones', async () => {
    givenProspect({ prospect: AT_CITY });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    await enterFlow();
    expect(prospectMocks.saveOutgoingMessage.mock.calls).toStrictEqual([
      [{ waId: PROSPECT_WAID, text: '¿En qué ciudad?\n\nOpciones: León | Silao | Otra ciudad', type: 'interactive', messageId: OUT_MESSAGE_ID }]
    ]);
  });
});

describe('entrada a la mitad del flujo: repite la pregunta en la que va', () => {
  it.each([
    { label: 'T6 (ciudad)', prospect: AT_CITY, expected: [T6_GTO_CITIES] },
    { label: 'T7 (ubicación)', prospect: AT_LOCATION, expected: [T7_LOCATION] },
    { label: 'T10 en pantalla (todavía no tocó "Seguir")', prospect: AT_RESULT, expected: [T10_5000_8] },
    { label: 'N1 (ya tocó "Seguir", spec-12)', prospect: AT_BUSINESS_DESCRIPTION, expected: [N1_BUSINESS_DESCRIPTION] }
  ])('$label → solo esa pregunta, sin bienvenida ni "Elige…", sin escribir', async ({ prospect, expected }) => {
    givenProspect({ prospect });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    await enterFlow();
    expectNoWrite();
    expectMarkedInFlow();
    expect(sentInOrder()).toStrictEqual(expected);
  });

  it('salió con "menú" a la mitad y vuelve con la palabra → sigue donde iba (T5), sin avanzar', async () => {
    givenProspect({ prospect: AT_STATE });
    givenCoverage({ coverage: ACTIVE_COVERAGE });
    const left = await typeText({ text: 'menú' });
    expect(left).toStrictEqual({ handled: true, goToMainMenu: true });
    await enterFlow();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([T5_STATES]);
  });
});

describe('spec-12 · entrada con la solicitud por confirmar o con la visita confirmada', () => {
  it('POR_CONFIRMAR → C-espera, sin bienvenida y sin escribir (nunca reinicia)', async () => {
    givenProspect({ prospect: AWAITING_VISIT });
    await enterFlow();
    expectNoWrite();
    expectMarkedInFlow();
    expect(sentInOrder()).toStrictEqual([C_WAITING]);
  });

  it.each([
    { label: 'días antes de la visita', now: '2026-12-07T18:00:00.000Z' },
    { label: 'el mismo día de la visita (inclusive)', now: '2026-12-10T18:00:00.000Z' },
    { label: 'el día de la visita a las 23:59 en México (en UTC ya es el 11)', now: '2026-12-11T05:59:00.000Z' }
  ])('CITA_CONFIRMADA, $label → se repite C2, sin escribir ni reiniciar', async ({ now }) => {
    givenNow({ iso: now });
    givenProspect({ prospect: VISIT_CONFIRMED });
    await enterFlow();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([C2_THURSDAY_10_DEC]);
  });

  it.each([
    { label: 'al día siguiente de la visita', now: '2026-12-11T18:00:00.000Z' },
    { label: 'el día siguiente a las 00:00 en México', now: '2026-12-11T06:00:00.000Z' }
  ])('CITA_CONFIRMADA, $label → empieza una solicitud nueva (T1 y T2, todo borrado)', async ({ now }) => {
    givenNow({ iso: now });
    givenProspect({ prospect: VISIT_CONFIRMED });
    givenWriteReturns({ prospect: AT_HAS_BUSINESS });
    await enterFlow();
    expectRestarted();
    expectMarkedInFlow();
    expect(sentInOrder()).toStrictEqual([T1_WELCOME, T2_HAS_BUSINESS]);
  });
});

describe('spec-12 · mensaje en el flujo con la solicitud por confirmar', () => {
  it.each(['hola', 'ya mandé todo', '8000'])('POR_CONFIRMAR + %j → C-espera, sin escribir', async (text) => {
    givenProspect({ prospect: AWAITING_VISIT });
    const result = await typeText({ text });
    expect(result).toStrictEqual({ handled: true });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([C_WAITING]);
  });

  it.each(['menú', 'regresar'])('POR_CONFIRMAR + %j → menú principal, sin C-espera ni escribir', async (text) => {
    givenProspect({ prospect: AWAITING_VISIT });
    const result = await typeText({ text });
    expect(result).toStrictEqual({ handled: true, goToMainMenu: true });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([]);
  });
});

describe('mensaje en el flujo sin prospecto en curso', () => {
  it.each([
    { label: 'ya terminó ("Voy a empezar")', prospect: DONE_NOT_YET },
    { label: 'visita confirmada (CITA_CONFIRMADA)', prospect: VISIT_CONFIRMED },
    { label: 'pasó con una persona (PASO_A_PERSONA): el bot no le vuelve a preguntar', prospect: DONE_HANDED_TO_PERSON },
    { label: 'no hay prospecto', prospect: null }
  ])('$label → menú principal, sin escribir ni mandar nada del flujo', async ({ prospect }) => {
    givenProspect({ prospect });
    const result = await typeText({ text: 'hola' });
    expect(result).toStrictEqual({ handled: true, goToMainMenu: true });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([]);
  });
});
