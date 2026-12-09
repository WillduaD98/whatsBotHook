// Caracterización de flows/faq.flow.ts ANTES de la ronda 5e de spec-12 (hoy solo se probaba desde la escalera, con el
// flow falso). Frontera falsa: setup/clientes.setup.ts (WhatsApp, modelos); context.service y router.service corren
// reales. Reglas que se fijan (spec-02-inventario E9, E14, E23: el menú de FAQ es de dos páginas y se atiende mientras
// el stage es FAQ_MENU:*):
// - sendFaqMenu: página 1 [Requisitos ✅] [Montos 💰] [Más ➜], página 2 [¿Cómo funciona?] [¿Quiénes somos?] [⬅ Atrás];
//   se guarda con el messageId de Meta y la conversación pasa a FAQ_MENU:<página>.
// - handleFaqFlow: "Más ➜" → página 2, "⬅ Atrás" → página 1; cada tema → su respuesta (intención guardada en
//   lastIntent) y después [Tengo dudas 📌] (NAV_FAQ) [Menú Inicial] (NAV_MENU); un texto repite la página en que va;
//   otro botón (p.ej. NAV_MENU) no lo atiende: lo resuelve la escalera (E8/E9).
// Los textos del menú y de los botones no tienen fuente escrita: se fijan tal como están (Arquitecto: ninguna ronda los
// cambia). spec-12 ronda 5f-2, aprobado por WD (2026-12-07: "si a las 3", spec-12:272): la respuesta de cada tema se
// guarda con el messageId de Meta; antes llevaba un id propio "out-…". sendFaqMenu recibe `*Input` desde la 5f-2.
// El texto de cada respuesta lo arma router.service (buildReply, fuera de la 5e): aquí se fija que lo enviado y lo
// guardado son el mismo texto, no su contenido.
import { describe, expect, it } from 'vitest';
import { handleFaqFlow, sendFaqMenu } from '../flows/faq.flow.js';
import { clienteMocks as m, OUT_IDS, savedMessages, statePatches } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';

const WAID = '525512345678';
const SEND_OPTS = { senderPhoneNumberId: 'test-inbound-phone-number-id' };

const MENU_BODY = '*📌 Preguntas frecuentes*\n\nSobre que tema tienes dudas, elige:';
const PAGE_1 = [
  { id: 'FAQ_REQ', title: 'Requisitos ✅' },
  { id: 'FAQ_MONTOS', title: 'Montos 💰' },
  { id: 'FAQ_MAS', title: 'Más ➜' }
];
const PAGE_2 = [
  { id: 'FAQ_FUNC', title: '¿Cómo funciona?' },
  { id: 'FAQ_QUIEN', title: '¿Quiénes somos?' },
  { id: 'FAQ_ATRAS', title: '⬅ Atrás' }
];
const NEXT_BODY = '¿Qué quieres hacer ahora?';
// spec-14 A4a (WD 2026-12-07, "2.- B"): "Atención personal" se agrega como 3.er botón después de cada respuesta.
const NEXT_BUTTONS = [
  { id: 'NAV_FAQ', title: 'Tengo dudas 📌' },
  { id: 'NAV_MENU', title: 'Menú Inicial' },
  { id: 'ATTENTION_MENU', title: 'Atención personal' }
];

const SAVED_PAGE_1 = `${MENU_BODY}\n\nOpciones: Requisitos ✅ | Montos 💰 | Más ➜`;
const SAVED_PAGE_2 = `${MENU_BODY}\n\nOpciones: ¿Cómo funciona? | ¿Quiénes somos? | ⬅ Atrás`;

describe('sendFaqMenu', () => {
  it.each([
    { page: 1 as const, buttons: PAGE_1, saved: SAVED_PAGE_1 },
    { page: 2 as const, buttons: PAGE_2, saved: SAVED_PAGE_2 }
  ])('página $page → sus 3 botones, guardada con el messageId de Meta y stage FAQ_MENU:$page', async ({ page, buttons, saved }) => {
    await sendFaqMenu({ waId: WAID, page, opts: SEND_OPTS });
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: MENU_BODY, buttons, ...SEND_OPTS }]]);
    expect(savedMessages()).toStrictEqual([expect.objectContaining({ waId: WAID, text: saved, messageId: OUT_IDS.buttons, type: 'interactive' })]);
    expect(statePatches()).toStrictEqual([{ stage: `FAQ_MENU:${page}`, lastIntent: 'FAQ_MENU' }]);
  });
});

describe('handleFaqFlow · navegación entre páginas', () => {
  it.each([
    { label: '"Más ➜" en la página 1 → página 2', stage: 'FAQ_MENU:1', interactiveBtnId: 'FAQ_MAS', buttons: PAGE_2, page: 2 },
    { label: '"⬅ Atrás" en la página 2 → página 1', stage: 'FAQ_MENU:2', interactiveBtnId: 'FAQ_ATRAS', buttons: PAGE_1, page: 1 }
  ])('$label', async ({ stage, interactiveBtnId, buttons, page }) => {
    const result = await handleFaqFlow({ waId: WAID, stage, type: 'interactive', interactiveBtnId, ...SEND_OPTS });
    expect(result).toStrictEqual({ handled: true });
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: MENU_BODY, buttons, ...SEND_OPTS }]]);
    expect(statePatches()).toStrictEqual([{ stage: `FAQ_MENU:${page}`, lastIntent: 'FAQ_MENU' }]);
  });

  it.each([
    { stage: 'FAQ_MENU:1', buttons: PAGE_1 },
    { stage: 'FAQ_MENU:2', buttons: PAGE_2 }
  ])('un texto en $stage → repite esa página', async ({ stage, buttons }) => {
    expect(await handleFaqFlow({ waId: WAID, stage, type: 'text', interactiveBtnId: undefined, ...SEND_OPTS })).toStrictEqual({ handled: true });
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: MENU_BODY, buttons, ...SEND_OPTS }]]);
  });

  it.each(['NAV_MENU', 'NAV_FAQ', 'MENU_CREDITO'])('otro botón (%s) → no lo atiende el FAQ y no manda nada', async (interactiveBtnId) => {
    expect(await handleFaqFlow({ waId: WAID, stage: 'FAQ_MENU:1', type: 'interactive', interactiveBtnId, ...SEND_OPTS })).toStrictEqual({ handled: false });
    expect(m.sendButtons).not.toHaveBeenCalled();
    expect(m.sendText).not.toHaveBeenCalled();
    expect(statePatches()).toStrictEqual([]);
  });
});

describe('handleFaqFlow · temas', () => {
  it.each([
    { interactiveBtnId: 'FAQ_REQ', intent: 'REQUISITOS' },
    { interactiveBtnId: 'FAQ_MONTOS', intent: 'MONTOS_PLAZOS' },
    { interactiveBtnId: 'FAQ_FUNC', intent: 'EXPLICACION' },
    { interactiveBtnId: 'FAQ_QUIEN', intent: 'CONFIANZA' }
  ])('$interactiveBtnId → respuesta de $intent y luego [Tengo dudas 📌] [Menú Inicial] [Atención personal]', async ({ interactiveBtnId, intent }) => {
    const result = await handleFaqFlow({ waId: WAID, stage: 'FAQ_MENU:1', type: 'interactive', interactiveBtnId, ...SEND_OPTS });
    expect(result).toStrictEqual({ handled: true });
    expect(statePatches()).toStrictEqual([{ lastIntent: intent }]);

    const [[{ to, text: reply, ...opts }]] = m.sendText.mock.calls;
    expect([to, opts]).toStrictEqual([WAID, SEND_OPTS]);
    expect(reply.length).toBeGreaterThan(0);
    expect(m.sendButtons.mock.calls).toStrictEqual([[{ to: WAID, bodyText: NEXT_BODY, buttons: NEXT_BUTTONS, ...SEND_OPTS }]]);

    const [savedReply, savedNext] = savedMessages();
    expect(savedReply).toMatchObject({ waId: WAID, text: reply });
    expect(savedReply.messageId).toBe(OUT_IDS.text);
    expect(savedNext).toMatchObject({ waId: WAID, text: `${NEXT_BODY}\n\nOpciones: Tengo dudas 📌 | Menú Inicial | Atención personal`, messageId: OUT_IDS.buttons, type: 'interactive' });
    expect(m.sendText.mock.invocationCallOrder[0]).toBeLessThan(m.sendButtons.mock.invocationCallOrder[0]);
  });
});
