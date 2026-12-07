// Caracterización de flows/asesor.flow.ts ANTES de rehacerlo (spec-08 paso 1a.1; hoy no tenía pruebas propias): la
// conversación está con una persona y el bot se queda callado salvo los escapes. Frontera falsa:
// setup/clientes.setup.ts (WhatsApp, modelos); context.service y router.service corren reales. Reglas que se fijan:
// - enterAsesor: la conversación pasa a ASESOR y se manda (y guarda) el texto de "un asesor se comunicará contigo".
//   spec-11 (WD, un solo flujo activo): antes cierra el prospecto EN CURSO con PASO_A_PERSONA, así el bot deja de
//   preguntarle (si no había prospecto en curso, la escritura condicional no cambia nada).
// - handleAsesorFlow: botón NAV_MENU → menú principal; NAV_FAQ o MENU_FAQ → preguntas frecuentes. Texto "menu…",
//   "regres…" o un saludo → menú principal. Cualquier otro texto o botón → silencio: atendido, sin mandar ni escribir
//   nada. spec-12 (paso 1): se borró la pre-solicitud vieja y su botón ya no tiene trato especial aquí; desde entonces
//   la entrada ya no lleva teléfono ni número del negocio (el flujo no manda nada por su cuenta).
// - spec-08 (WD 2026-12-03): "suscribir" o "dar de baja" con el asesor ya no tocan la suscripción → silencio, como
//   cualquier texto. Desde spec-08 C1 las dos funciones reciben un `*Input` (EnterAsesorInput, AsesorFlowInput) y la
//   entrada ya no lleva señales de suscripción (ajuste mecánico declarado).
// (Lo que se escribe en el log no se fija.)
import { describe, expect, it } from 'vitest';
import { enterAsesor, handleAsesorFlow } from '../flows/asesor.flow.js';
import type { AsesorFlowCaseInput } from './helpers/botFlows.types.js';
import { clienteMocks as m, OUT_IDS, savedMessages, statePatches } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';

const WAID = '525512345678';
const PHONE_NUMBER_ID = 'test-inbound-phone-number-id';
const SEND_OPTS = { senderPhoneNumberId: PHONE_NUMBER_ID };

const ASESOR_REPLY =
  'Claro 👍 un asesor se comunicará contigo pronto por este mismo medio.\n\n' +
  'Para canalizarte rápido, respóndeme SOLO esto:\n' +
  '👉 Tu nombre completo';

/** Corre el flujo con un texto cualquiera sin botón, cambiando solo lo que pide el caso. */
function runAsesor(input: AsesorFlowCaseInput): ReturnType<typeof handleAsesorFlow> {
  return handleAsesorFlow({
    text: 'necesito ayuda con mi pago',
    interactiveBtnId: undefined,
    exitCandidate: 'necesitoayudaconmipago',
    ...input
  });
}

/** El bot no mandó, no guardó ni escribió nada. */
function expectSilence(): void {
  expect(m.sendText).not.toHaveBeenCalled();
  expect(m.sendButtons).not.toHaveBeenCalled();
  expect(savedMessages()).toStrictEqual([]);
  expect(statePatches()).toStrictEqual([]);
}

describe('enterAsesor', () => {
  it('pasa la conversación a ASESOR y manda (y guarda) el aviso de que un asesor lo atenderá', async () => {
    await enterAsesor({ waId: WAID, sendOptions: SEND_OPTS });
    expect(m.prospectUpdateOne).toHaveBeenCalledTimes(1);
    expect(m.prospectUpdateOne).toHaveBeenCalledWith(
      { waId: WAID, outcome: 'EN_CURSO' },
      { $set: { step: 'DONE', outcome: 'PASO_A_PERSONA', finishedAt: expect.any(Date) } }
    );
    expect(statePatches()).toStrictEqual([{ stage: 'ASESOR', lastIntent: 'ASESOR' }]);
    expect(m.sendText).toHaveBeenCalledWith(WAID, ASESOR_REPLY, SEND_OPTS);
    expect(savedMessages()).toEqual([expect.objectContaining({ waId: WAID, text: ASESOR_REPLY, type: 'text' })]);
    // spec-12 ronda 5f-2, aprobado por WD (2026-12-07: "1.- si", spec-12:316 H2): se guarda con el messageId de Meta.
    // Antes llevaba un id propio "out-…".
    expect(savedMessages()[0].messageId).toBe(OUT_IDS.text);
  });
});

describe('handleAsesorFlow · escapes', () => {
  it('botón NAV_MENU → menú principal, sin mandar nada aquí', async () => {
    expect(await runAsesor({ interactiveBtnId: 'NAV_MENU' })).toStrictEqual({ handled: true, goToMainMenu: true });
    expectSilence();
  });

  it.each(['NAV_FAQ', 'MENU_FAQ'])('botón %s → preguntas frecuentes, sin mandar nada aquí', async (interactiveBtnId) => {
    expect(await runAsesor({ interactiveBtnId })).toStrictEqual({ handled: true, goToFaqMenu: true });
    expectSilence();
  });

  it('botón de otro flujo (una respuesta vieja del flujo de prospectos) → silencio: lo atiende la persona', async () => {
    expect(await runAsesor({ interactiveBtnId: 'PRS_HAS_BUSINESS_YES' })).toStrictEqual({ handled: true });
    expectSilence();
  });

  it.each([
    ['"menu"', { text: 'Menú', exitCandidate: 'menu' }],
    ['"regresar al menú"', { text: 'regresar', exitCandidate: 'regresar' }],
    ['un saludo', { text: 'Hola', exitCandidate: 'hola' }]
  ])('%s → menú principal, sin mandar nada aquí', async (_label, input) => {
    expect(await runAsesor(input)).toStrictEqual({ handled: true, goToMainMenu: true });
    expectSilence();
  });

  it('cualquier otro texto → silencio: atendido, sin mandar ni escribir nada', async () => {
    expect(await runAsesor({})).toStrictEqual({ handled: true });
    expectSilence();
  });
});

// spec-08 (declarado): con el asesor, suscribir o dar de baja ya no hacen nada especial (antes "suscribir" escribía
// subscriptionStatus SUSCRITO; "dar de baja" ya callaba porque la baja por texto estaba apagada desde la Fase 1c).
describe('spec-08 · con el asesor, suscribir o dar de baja → silencio, como cualquier texto', () => {
  it('"quiero suscribirme" → silencio, sin escribir la suscripción', async () => {
    const result = await runAsesor({ text: 'quiero suscribirme', exitCandidate: 'quierosuscribirme' });
    expect(result).toStrictEqual({ handled: true });
    expectSilence();
  });

  it('"dame de baja" → silencio, sin escribir la suscripción', async () => {
    expect(await runAsesor({ text: 'dame de baja', exitCandidate: 'damedebaja' })).toStrictEqual({ handled: true });
    expectSilence();
  });
});
