// Caracterización de flows/renovacion.flow.ts ANTES de la ronda 5d de spec-12 (hoy no tenía pruebas propias; los
// mappers sí). Frontera falsa: setup/clientes.setup.ts (WhatsApp, modelos); services, mappers y flows corren reales.
// Reglas que se fijan (PILOTO_DROGA_DEL_PAGO.md §3 "el flujo interactivo" y §8.2 "límite 0"):
// - Entrada por el botón del gancho → directo a monto (ya vio racha, nivel y límite). Entrada escribiendo "renovar" →
//   primero la oferta con [Calcular 🧮] [Ahorita no]. Sin perfil del piloto → asesor. Límite 0 (o sin plazos) → aviso
//   de NO RENOVACIÓN y se cierra el flujo, sin monto, sin cita y sin asesor.
// - Monto: número > 0 y ≤ límite ("8000", "$8,000"); si no, se re-pregunta sin avanzar.
// - Plazo: solo uno de los plazos del cliente; la lista trae la cuota estimada (flat 2.5% semanal: $8,000 a 8 semanas =
//   $1,200/semana, ejemplo de María López en §3).
// - Programar / cita: "Luego" y "Ahorita no" salen con "escribe *renovar*"; "Otro día" guarda la solicitud sin fecha
//   para que un asesor la agende; "Sí, agéndala" guarda la cita para MAÑANA en México (pendiente_confirmacion), con un
//   upsert para que un reintento del webhook no la duplique.
// - GUARDRAIL: antes de agendar se revalida contra el perfil actual; si el monto ya pasa del límite o el plazo ya no es
//   suyo → asesor y no se agenda. Si a medio flujo ya no hay perfil → asesor; si el límite pasó a 0 → NO RENOVACIÓN.
// - "menu" por texto sale en cualquier paso; los demás slots de la conversación nunca se pisan.
// spec-14 A4a (WD 2026-12-07, "alcance final aprobado" punto 1): "asesor" aquí es la solicitud de atención
// personalizada (enterAttention): pide el nombre si no lo tenemos, si no el motivo.
// El texto de NO RENOVACIÓN (y que con límite 0 se cierra sin asesor) y el de "Otro día" los confirmó WD
// (2026-12-07: "2.- si. 3.- si"), escritos en spec-12 como esperado aprobado.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { enterRenewal, handleRenewalFlow } from '../flows/renovacion.flow.js';
import type { FakeClienteCredito, NoRenewalCase, RenewalGuardrailCase, RenovacionStepPatchInput, RenovacionTurnInput } from './helpers/clienteModule.types.js';
import { clienteMocks as m, OUT_IDS, savedMessages, statePatches, withCatalog } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';
import { expectAttentionStarted } from './helpers/attentionExpectations.js';

const WAID = '525512345678';
const SEND_OPTS = { senderPhoneNumberId: 'test-inbound-phone-number-id' };
/** Slots de la conversación que no son del flujo: nunca se pisan. */
const OTHER_SLOTS = { otro: 'se queda' };

const MARIA: FakeClienteCredito = {
  waId: WAID,
  numeroCredito: '10483',
  racha: 7,
  nivel: 2,
  limite: 10000,
  plazos: [4, 8, 12, 16],
  tasaSemanal: 0.025,
  activo: true
};
const MARIA_CREDIT = { numeroCredito: '10483', nombre: 'María López', clabe: '012180001234567895', referencia: 'REF10483', activo: true };

const PEDIR_MONTO = '💰 ¿De cuánto te gustaría tu siguiente impulso?\nTu límite es *$10,000*. Escríbeme el monto, por ejemplo *8000*.';
const NO_ES_NUMERO = 'Escríbeme solo el número, por ejemplo *8000*.';
const EXCEDE_LIMITE = 'Tu límite es *$10,000*, dame uno igual o menor 🙏';
const SALIDA = 'Va, cuando quieras escribe *renovar* y lo retomamos 👌';
const OTRO_DIA = 'Va 👌 Un asesor te va a contactar para agendar tu renovación otro día. Cuando quieras, también puedes escribir *renovar*.';
const CITA_PREGUNTA = 'Si hoy completas tu pago, mañana te agendamos la visita 📅\n¿Agendamos tu cita de renovación para mañana?';
const NO_RENOVACION = 'Debido a tu historial crediticio, no tienes opciones de renovación prontas. Vuelve a intentarlo un tiempo después.';
const RESUMEN_8000_A_8 = '💰 Monto: *$8,000*\n📆 Plazo: *8 semanas*\n💵 Tu tanda: *~$1,200/semana*';

const OFERTA_BUTTONS = [{ id: 'RENOV_CALCULAR', title: 'Calcular 🧮' }, { id: 'RENOV_AHORITA_NO', title: 'Ahorita no' }];
const PROGRAMAR_BUTTONS = [{ id: 'RENOV_PROGRAMAR', title: 'Sí, programar ✅' }, { id: 'RENOV_LUEGO', title: 'Luego' }];
const CITA_BUTTONS = [{ id: 'RENOV_AGENDAR', title: 'Sí, agéndala 📅' }, { id: 'RENOV_OTRO_DIA', title: 'Otro día' }];

/** Lista de plazos de María con $8,000: cuota flat 2.5% semanal = (8,000 + 8,000·0.025·plazo) / plazo. */
const PLAZOS_8000 = {
  bodyText: '📆 Con *$8,000*, ¿en cuántas semanas lo quieres pagar?',
  buttonText: 'Ver plazos',
  rows: [
    { id: 'RENOV_PLAZO_4', title: '4 semanas', description: '~$2,200/semana' },
    { id: 'RENOV_PLAZO_8', title: '8 semanas', description: '~$1,200/semana' },
    { id: 'RENOV_PLAZO_12', title: '12 semanas', description: '~$866.67/semana' },
    { id: 'RENOV_PLAZO_16', title: '16 semanas', description: '~$700/semana' }
  ]
};

/** Perfiles que no autorizan renovar (§8.2): límite 0, con o sin plazos, o ningún plazo autorizado. */
const NO_RENEWAL_CASES: NoRenewalCase[] = [
  { label: 'límite 0, entra por el gancho', profile: { limite: 0, plazos: [] }, entry: 'TEMPLATE' },
  { label: 'límite 0 aunque tenga plazos, escribió "renovar"', profile: { limite: 0 }, entry: 'TEXT' },
  { label: 'límite sin ningún plazo autorizado', profile: { plazos: [] }, entry: 'TEMPLATE' }
];

/** El perfil cambió después de que escribió $8,000 (y eligió 8 semanas): el guardrail no deja agendar. */
const GUARDRAIL_CASES: RenewalGuardrailCase[] = [
  { label: 'plazo: el límite bajó a 5,000 pesos tras escribir 8,000', stage: 'RENOVACION:plazo', interactiveBtnId: 'RENOV_PLAZO_8', profile: { limite: 5000 } },
  { label: 'programar: el plazo de 8 ya no es suyo', stage: 'RENOVACION:programar', interactiveBtnId: 'RENOV_PROGRAMAR', profile: { plazos: [4, 12] } },
  { label: 'cita: el límite bajó a 5,000 pesos', stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_AGENDAR', profile: { limite: 5000 } },
  { label: 'cita: el plazo de 8 ya no es suyo', stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_AGENDAR', profile: { plazos: [4, 12] } }
];

const EXIT_PATCH = { stage: 'start', lastIntent: 'SALUDO', slots: OTHER_SLOTS };

/** Cambio de paso: el stage nuevo y lo que queda en `slots.renovacion`, sin tocar los demás slots. */
function stepPatch(input: RenovacionStepPatchInput) {
  return { stage: input.stage, lastIntent: 'RENOVACION', slots: { ...OTHER_SLOTS, renovacion: input.renovacion } };
}

/** Un mensaje de María a medio flujo (texto, o botón/opción de lista si trae `interactiveBtnId`). */
function turn(input: RenovacionTurnInput) {
  withCatalog({ clientes: [MARIA], credits: [MARIA_CREDIT] });
  return handleRenewalFlow({
    waId: WAID,
    stage: input.stage,
    type: input.interactiveBtnId ? 'interactive' : 'text',
    text: input.text ?? '',
    interactiveBtnId: input.interactiveBtnId,
    slots: { ...OTHER_SLOTS, renovacion: input.renovacion ?? {} },
    ...SEND_OPTS
  });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('enterRenewal', () => {
  it('botón del gancho → directo a monto (se salta la oferta) recordándole su límite', async () => {
    withCatalog({ clientes: [MARIA], credits: [MARIA_CREDIT] });
    await enterRenewal({ waId: WAID, entry: 'TEMPLATE', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:monto', renovacion: {} })]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: PEDIR_MONTO, ...SEND_OPTS }]]);
    expect(m.sendButtons).not.toHaveBeenCalled();
    expect(savedMessages()).toStrictEqual([expect.objectContaining({ waId: WAID, text: PEDIR_MONTO, messageId: OUT_IDS.text })]);
  });

  it('escribió "renovar" → oferta con su nombre, racha, nivel, límite y plazos, y [Calcular 🧮] [Ahorita no]', async () => {
    withCatalog({ clientes: [MARIA], credits: [MARIA_CREDIT] });
    await enterRenewal({ waId: WAID, entry: 'TEXT', slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:oferta', renovacion: {} })]);
    const [[{ to, bodyText: body, buttons, ...opts }]] = m.sendButtons.mock.calls;
    expect([to, buttons, opts]).toStrictEqual([WAID, OFERTA_BUTTONS, SEND_OPTS]);
    for (const dato of ['María López', '*7 pagos*', '*Nivel 2*', '*$10,000*', '4, 8, 12 y 16 semanas']) expect(body).toContain(dato);
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it.each(['TEMPLATE', 'TEXT'] as const)('sin perfil del piloto (%s) → asesor, sin renovación', async (entry) => {
    withCatalog({ clientes: [], credits: [MARIA_CREDIT] });
    await enterRenewal({ waId: WAID, entry, slots: OTHER_SLOTS, ...SEND_OPTS });
    // spec-14 A4a: la salida a asesor es la solicitud de atención personalizada; sin crédito ni prospecto, pide el nombre.
    expect(statePatches()).toStrictEqual([]);
    expectAttentionStarted({ status: 'ASKING_NAME', name: null });
    expect(m.sendButtons).not.toHaveBeenCalled();
    expect(m.sendText.mock.calls.map(([sent]) => sent.text)).not.toContain(PEDIR_MONTO);
  });

  it.each(NO_RENEWAL_CASES)('$label → aviso de NO RENOVACIÓN y cierra el flujo, sin monto ni asesor', async ({ profile, entry }) => {
    withCatalog({ clientes: [{ ...MARIA, ...profile }], credits: [MARIA_CREDIT] });
    await enterRenewal({ waId: WAID, entry, slots: OTHER_SLOTS, ...SEND_OPTS });
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: NO_RENOVACION, ...SEND_OPTS }]]);
    expect(m.sendButtons).not.toHaveBeenCalled();
  });
});

describe('handleRenewalFlow · fuera del flujo y salidas', () => {
  it('un stage que no es de renovación → no lo atiende y no manda nada', async () => {
    expect(await turn({ stage: 'start', text: '8000' })).toStrictEqual({ handled: false });
    expect(m.sendText).not.toHaveBeenCalled();
    expect(statePatches()).toStrictEqual([]);
  });

  it.each(['RENOVACION:monto', 'RENOVACION:cita'])('"Menú" escrito en %s → menú principal, sin mandar nada aquí', async (stage) => {
    expect(await turn({ stage, text: 'Menú' })).toStrictEqual({ handled: true, goToMainMenu: true });
    expect(m.sendText).not.toHaveBeenCalled();
    expect(statePatches()).toStrictEqual([]);
  });

  it('oferta + "Calcular 🧮" → pide el monto', async () => {
    expect(await turn({ stage: 'RENOVACION:oferta', interactiveBtnId: 'RENOV_CALCULAR' })).toStrictEqual({ handled: true });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:monto', renovacion: {} })]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: PEDIR_MONTO, ...SEND_OPTS }]]);
  });

  it.each([
    ['oferta + "Ahorita no"', 'RENOVACION:oferta', 'RENOV_AHORITA_NO'],
    ['programar + "Luego"', 'RENOVACION:programar', 'RENOV_LUEGO']
  ])('%s → "escribe *renovar*" y vuelve a start limpiando solo slots.renovacion', async (_label, stage, interactiveBtnId) => {
    await turn({ stage, interactiveBtnId, renovacion: { monto: 8000, plazoSemanas: 8 } });
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: SALIDA, ...SEND_OPTS }]]);
    expect(m.renovacionCitaFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('oferta + otra cosa → repite la oferta con sus botones, sin cambiar de paso', async () => {
    await turn({ stage: 'RENOVACION:oferta', text: 'cuánto me prestan?' });
    expect(statePatches()).toStrictEqual([]);
    const [[{ bodyText: body, buttons }]] = m.sendButtons.mock.calls;
    expect(buttons).toStrictEqual(OFERTA_BUTTONS);
    expect(body).toContain('*$10,000*');
  });
});

describe('handleRenewalFlow · monto', () => {
  it.each(['8000', '$8,000', '8,000'])('"%s" → pasa a plazo con la lista de SUS plazos y la cuota de cada uno', async (text) => {
    await turn({ stage: 'RENOVACION:monto', text });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:plazo', renovacion: { monto: 8000 } })]);
    expect(m.sendList.mock.calls).toStrictEqual([[{ to: WAID, list: PLAZOS_8000, ...SEND_OPTS }]]);
    // La lista se guarda en el historial con su texto y opciones, y el messageId que devolvió Meta.
    expect(savedMessages()).toStrictEqual([
      expect.objectContaining({
        waId: WAID,
        text: `${PLAZOS_8000.bodyText}\n\nOpciones: 4 semanas | 8 semanas | 12 semanas | 16 semanas`,
        messageId: OUT_IDS.list,
        type: 'interactive'
      })
    ]);
  });

  it('exactamente su límite ($10,000) → se acepta', async () => {
    await turn({ stage: 'RENOVACION:monto', text: '10000' });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:plazo', renovacion: { monto: 10000 } })]);
  });

  it('un peso arriba del límite → le recuerda su límite y no avanza', async () => {
    await turn({ stage: 'RENOVACION:monto', text: '10001' });
    expect(statePatches()).toStrictEqual([]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: EXCEDE_LIMITE, ...SEND_OPTS }]]);
  });

  it('"0" en el paso de monto es palabra de salida → menú principal (no se toma como monto)', async () => {
    expect(await turn({ stage: 'RENOVACION:monto', text: '0' })).toStrictEqual({ handled: true, goToMainMenu: true });
    expect(m.sendText).not.toHaveBeenCalled();
  });

  it.each(['ocho mil', '00', '-500', ''])('"%s" no es un monto → "escríbeme solo el número" y no avanza', async (text) => {
    await turn({ stage: 'RENOVACION:monto', text });
    expect(statePatches()).toStrictEqual([]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: NO_ES_NUMERO, ...SEND_OPTS }]]);
  });
});

describe('handleRenewalFlow · plazo y programar', () => {
  it('toca 8 semanas → muestra el cálculo ($8,000 a 8 semanas = ~$1,200/semana) y pregunta si programa', async () => {
    await turn({ stage: 'RENOVACION:plazo', interactiveBtnId: 'RENOV_PLAZO_8', renovacion: { monto: 8000 } });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:programar', renovacion: { monto: 8000, plazoSemanas: 8 } })]);
    const [[{ to, bodyText: body, buttons, ...opts }]] = m.sendButtons.mock.calls;
    expect([to, buttons, opts]).toStrictEqual([WAID, PROGRAMAR_BUTTONS, SEND_OPTS]);
    expect(body).toContain(RESUMEN_8000_A_8);
    expect(body).toContain('¿Quieres programar tu renovación?');
  });

  it('un plazo que no es suyo (16 para quien solo tiene 4/8/12) → repite SU lista, sin avanzar', async () => {
    withCatalog({ clientes: [{ ...MARIA, plazos: [4, 8, 12] }], credits: [MARIA_CREDIT] });
    await handleRenewalFlow({
      waId: WAID, stage: 'RENOVACION:plazo', type: 'interactive', text: '', interactiveBtnId: 'RENOV_PLAZO_16',
      slots: { ...OTHER_SLOTS, renovacion: { monto: 8000 } }, ...SEND_OPTS
    });
    expect(statePatches()).toStrictEqual([]);
    expect(m.sendList.mock.calls).toStrictEqual([[{ to: WAID, list: { ...PLAZOS_8000, rows: PLAZOS_8000.rows.slice(0, 3) }, ...SEND_OPTS }]]);
  });

  it('en plazo sin monto guardado → vuelve a pedir el monto', async () => {
    await turn({ stage: 'RENOVACION:plazo', interactiveBtnId: 'RENOV_PLAZO_8' });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:monto', renovacion: {} })]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: PEDIR_MONTO, ...SEND_OPTS }]]);
  });

  it('programar + "Sí, programar ✅" → pregunta por la cita de mañana', async () => {
    await turn({ stage: 'RENOVACION:programar', interactiveBtnId: 'RENOV_PROGRAMAR', renovacion: { monto: 8000, plazoSemanas: 8 } });
    expect(statePatches()).toStrictEqual([stepPatch({ stage: 'RENOVACION:cita', renovacion: { monto: 8000, plazoSemanas: 8 } })]);
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: CITA_PREGUNTA, buttons: CITA_BUTTONS, ...SEND_OPTS }]]);
    // Los botones se guardan con su texto y opciones, y el messageId que devolvió Meta.
    expect(savedMessages()).toStrictEqual([
      expect.objectContaining({
        waId: WAID,
        text: `${CITA_PREGUNTA}\n\nOpciones: Sí, agéndala 📅 | Otro día`,
        messageId: OUT_IDS.buttons,
        type: 'interactive'
      })
    ]);
  });

  it('programar + otra cosa → repite el cálculo y la pregunta, sin avanzar', async () => {
    await turn({ stage: 'RENOVACION:programar', text: 'mmm', renovacion: { monto: 8000, plazoSemanas: 8 } });
    expect(statePatches()).toStrictEqual([]);
    const [[{ bodyText: body, buttons }]] = m.sendButtons.mock.calls;
    expect(buttons).toStrictEqual(PROGRAMAR_BUTTONS);
    expect(body).toContain(RESUMEN_8000_A_8);
  });
});

describe('handleRenewalFlow · cita', () => {
  const SOLICITUD = { waId: WAID, numeroCredito: '10483', tasaSemanal: 0.025, monto: 8000, plazoSemanas: 8, cuotaSemanal: 1200 };

  it.each([
    ['mediodía del lunes 7 de dic en México', '2026-12-07T18:00:00Z'],
    ['23:30 del lunes 7 en México (ya es martes 8 en UTC)', '2026-12-08T05:30:00Z']
  ])('"Sí, agéndala" a las %s → cita pendiente_confirmacion para el martes 8, sin duplicar (upsert)', async (_label, now) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(now));
    await turn({ stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_AGENDAR', renovacion: { monto: 8000, plazoSemanas: 8 } });
    const cita = { ...SOLICITUD, fechaCita: '2026-12-08', status: 'pendiente_confirmacion' };
    expect(m.renovacionCitaFindOneAndUpdate.mock.calls).toStrictEqual([
      [{ waId: WAID, status: 'pendiente_confirmacion', fechaCita: '2026-12-08' }, { $set: cita }, { upsert: true, setDefaultsOnInsert: true }]
    ]);
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    const [[{ to, text: confirmacion, ...opts }]] = m.sendText.mock.calls;
    expect([to, opts]).toStrictEqual([WAID, SEND_OPTS]);
    expect(confirmacion).toContain(RESUMEN_8000_A_8);
  });

  it('"Otro día" → guarda la solicitud SIN fecha (pendiente_fecha) para que un asesor la agende', async () => {
    await turn({ stage: 'RENOVACION:cita', interactiveBtnId: 'RENOV_OTRO_DIA', renovacion: { monto: 8000, plazoSemanas: 8 } });
    const cita = { ...SOLICITUD, fechaCita: null, status: 'pendiente_fecha' };
    expect(m.renovacionCitaFindOneAndUpdate.mock.calls).toStrictEqual([
      [{ waId: WAID, status: 'pendiente_fecha', fechaCita: null }, { $set: cita }, { upsert: true, setDefaultsOnInsert: true }]
    ]);
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: OTRO_DIA, ...SEND_OPTS }]]);
  });

  it('cita + otra cosa → repite la pregunta, sin guardar nada', async () => {
    await turn({ stage: 'RENOVACION:cita', text: 'el viernes', renovacion: { monto: 8000, plazoSemanas: 8 } });
    expect(m.renovacionCitaFindOneAndUpdate).not.toHaveBeenCalled();
    expect(statePatches()).toStrictEqual([]);
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: CITA_PREGUNTA, buttons: CITA_BUTTONS, ...SEND_OPTS }]]);
  });
});

describe('handleRenewalFlow · guardrail y perfil que cambió a medio flujo', () => {
  it.each(GUARDRAIL_CASES)('$label → asesor, sin agendar', async ({ stage, interactiveBtnId, profile }) => {
    withCatalog({ clientes: [{ ...MARIA, ...profile }], credits: [MARIA_CREDIT] });
    const renovacion = stage === 'RENOVACION:plazo' ? { monto: 8000 } : { monto: 8000, plazoSemanas: 8 };
    const result = await handleRenewalFlow({
      waId: WAID, stage, type: 'interactive', text: '', interactiveBtnId, slots: { ...OTHER_SLOTS, renovacion }, ...SEND_OPTS
    });
    expect(result).toStrictEqual({ handled: true });
    // spec-14 A4a: sale del flujo y empieza la atención personalizada; ya tenemos su nombre (el de su crédito).
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    expectAttentionStarted({ status: 'ASKING_REASON', name: 'María López' });
    expect(m.renovacionCitaFindOneAndUpdate).not.toHaveBeenCalled();
  });

  it('a medio flujo ya no hay perfil del piloto → sale del flujo y pasa a asesor', async () => {
    withCatalog({ clientes: [], credits: [MARIA_CREDIT] });
    const result = await handleRenewalFlow({
      waId: WAID, stage: 'RENOVACION:monto', type: 'text', text: '8000', interactiveBtnId: undefined,
      slots: { ...OTHER_SLOTS, renovacion: {} }, ...SEND_OPTS
    });
    expect(result).toStrictEqual({ handled: true });
    // spec-14 A4a: sin perfil del piloto ni prospecto no tenemos su nombre: se lo pregunta.
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    expectAttentionStarted({ status: 'ASKING_NAME', name: null });
    expect(m.sendList).not.toHaveBeenCalled();
  });

  it('a medio flujo su límite pasó a 0 (CSV nuevo) → aviso de NO RENOVACIÓN y cierra, sin asesor', async () => {
    withCatalog({ clientes: [{ ...MARIA, limite: 0 }], credits: [MARIA_CREDIT] });
    const result = await handleRenewalFlow({
      waId: WAID, stage: 'RENOVACION:cita', type: 'interactive', text: '', interactiveBtnId: 'RENOV_AGENDAR',
      slots: { ...OTHER_SLOTS, renovacion: { monto: 8000, plazoSemanas: 8 } }, ...SEND_OPTS
    });
    expect(result).toStrictEqual({ handled: true });
    expect(statePatches()).toStrictEqual([EXIT_PATCH]);
    expect(m.sendText.mock.calls).toStrictEqual([[{ to: WAID, text: NO_RENOVACION, ...SEND_OPTS }]]);
    expect(m.renovacionCitaFindOneAndUpdate).not.toHaveBeenCalled();
  });
});
