// Caracterización de POST /api/chats/:waId/payment-reminder (controllers/messages.controller.ts, sendPaymentReminder)
// ANTES de rehacer el archivo (spec-08 paso 1a.1), por HTTP con el router y requireAuth reales. Frontera falsa:
// setup/clientes.setup.ts; context.service corre real. Comportamiento actual que se fija:
// - `tipo` (sin distinguir mayúsculas ni espacios): antes, hoy, atraso, atraso2, atrasolargo (el panel siempre lo
//   manda; "antes" es el recordatorio previo). Rareza r3 + bordes Zod (WD 2026-12-03, esperados declarados, EN ROJO hasta
//   el paso del Implementador): tipo ausente, vacío o desconocido → 400 "Unknown reminder type" sin mandar ni guardar
//   nada (antes "sin tipo" y el desconocido se mandaban como "antes").
// - Campos obligatorios por tipo (texto sin espacios a los lados; vacío o solo espacios cuenta como faltante):
//   antes → nombre, fecha, monto, clabe, referencia · hoy → monto, clabe, referencia · atraso → clabe, referencia ·
//   atraso2 y atrasolargo → nombre, clabe, referencia. Faltan → 400 "Missing fields: …" en ese orden, sin mandar nada.
//   Un dato que llega como objeto o lista cuenta como faltante (bordes Zod, WD). Un body que es lista en lugar de objeto →
//   400 "Missing fields: tipo" (WD). Ningún 400 repite lo que mandó el usuario.
// - Completo: se manda la plantilla del tipo con esas variables y se guarda en el historial la vista previa (texto
//   literal de cada plantilla) como `template`, con { template, tipo, variables } y el messageId de Meta.
//   Rareza r1 (WD 2026-12-03, esperado declarado, EN ROJO hasta el paso del Implementador): el texto de atrasolargo
//   pierde el punto de más del final (antes "COMUNÍCATE HOY.*.").
// - DTO (spec-08 D10; EN ROJO hasta el paso del Implementador): la respuesta es el mensaje guardado como MessageDto
//   (id, waId, direction, text, type, metadata, status, createdAt ISO; sin _id, __v, updatedAt ni messageId).
// - Meta falla → 500 con mensaje genérico. (Lo que se escribe en el log no se fija: rareza r2, regla §22.)
// spec-40 punto 12 (cambio declarado): el controller pasa a asyncHandler; el 500 sale del errorHandler.
import { describe, expect, it } from 'vitest';
import { clienteMocks as m, OUT_IDS, persistMessagesAs, savedMessages } from './helpers/clienteModuleMocks.js';
import { loggedLinesAt } from './helpers/loggedLines.js';
import { metaRejectionWithBody, metaTimeout } from './helpers/metaRejection.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';
import type { HttpText } from './helpers/broadcastTest.types.js';
import type { PaymentReminderPostInput } from './helpers/panelRoutes.types.js';

/** Marca dentro de lo que manda el usuario: ninguna respuesta 400 debe repetirla (WD, bordes Zod). */
const USER_MARKER = 'USER-VALUE-MARKER';

const PANEL_WAID = '5215512345678';
const SAVED_WAID = '525512345678';

/** Datos completos de un crédito como los llena el asesor en el panel (ficticios). */
const NOMBRE = 'Ana';
const FECHA = '15/12/2026';
const MONTO = '1,250';
const CLABE = '012345678901234567';
const REFERENCIA = 'REF-0042';

/** POST del recordatorio con ese body. */
function postReminder(input: PaymentReminderPostInput): Promise<HttpText> {
  return panelRequest({ method: 'POST', path: `/chats/${PANEL_WAID}/payment-reminder`, json: input.body });
}

const PREVIEW_ANTES =
  `Hola ${NOMBRE} 🙂 Te comparto los datos para realizar tu pago:\n` +
  `🗓️ Fecha de pago: ${FECHA}\n` +
  `💰 Monto: $${MONTO}\n` +
  `🏦 CLABE interbancaria: ${CLABE}\n` +
  `🔢 Número de concepto: ${REFERENCIA}`;

const PREVIEW_HOY =
  `Hola 😊 Te recordamos que *HOY* corresponde realizar tu pago.\n\n` +
  `💰 *Monto:* $${MONTO}\n` +
  `🏦 *CLABE:* ${CLABE}\n` +
  `🔢 *Número de concepto:* ${REFERENCIA}\n\n` +
  `Te agradecemos realizarlo el día de hoy para evitar recargos por atraso. Si ya realizaste tu pago, puedes hacer caso omiso a este mensaje. ¡Muchas gracias! 🙌`;

const PREVIEW_ATRASO =
  `Hola 😊 Vemos que tu pago presenta algunos *días de atraso* y queremos ayudarte a regularizarlo de la mejor manera. Recuerda que *día con día* tu pago genera *comisiones por pago tardío*.\n\n` +
  `🏦 *CLABE:* ${CLABE}\n` +
  `🔢 *Número de concepto:* ${REFERENCIA}\n\n` +
  `📲 Antes de realizar tu pago, *llámanos al 4777180504*. Contamos con opciones de negociación para clientes con atraso y podrías recibir una *bonificación o descuento* en la comisión generada.\n\n` +
  `¡Con gusto te ayudamos a encontrar la mejor opción! 😊`;

const PREVIEW_ATRASO2 =
  `Hola ${NOMBRE}, tu crédito presenta *2 días de atraso* y aún no recibimos tu pago.\n\n` +
  `⚠️ Esto ya genera *comisiones por pago tardío que aumentan cada día*. De continuar, tu cuenta pasará a *cobranza formal* y se reportará a las *sociedades de información crediticia*, afectando tu historial y tu acceso a crédito futuro.\n\n` +
  `Todavía estás a tiempo de resolverlo hoy:\n` +
  `🏦 *CLABE:* ${CLABE}\n` +
  `🔢 *Número de concepto:* ${REFERENCIA}\n\n` +
  `📲 *Comunícate HOY al 4777180504* para regularizar tu pago o acordar una solución. Queremos ayudarte a evitar que llegue a esa etapa.`;

const PREVIEW_ATRASOLARGO =
  `🚨 *TU ATRASO SIGUE GENERANDO INTERESES*\n\n` +
  `Hola ${NOMBRE}.\n\n` +
  `⚠️ *ES URGENTE QUE TE COMUNIQUES HOY.* Tu atraso *genera intereses moratorios día con día* y puede afectar el comportamiento de tu cuenta y *tu historial crediticio*.\n\n` +
  `Podemos revisar tu caso y *NEGOCIAR UNA REDUCCIÓN DE LOS INTERESES MORATORIOS GENERADOS* si te comunicas con nosotros.\n\n` +
  `💳 *CLABE:* ${CLABE}\n` +
  `🔢 *NÚMERO DE CONCEPTO:* ${REFERENCIA}\n\n` +
  `📞 *477 718 0504*\n\n` +
  `*NO DEJES PASAR MÁS DÍAS. COMUNÍCATE HOY.*\n\n`;

describe('campos obligatorios por tipo → 400 "Missing fields" sin mandar nada', () => {
  it.each([
    ['antes', { tipo: 'antes' }, 'nombre, fecha, monto, clabe, referencia'],
    ['hoy', { tipo: 'hoy' }, 'monto, clabe, referencia'],
    ['atraso', { tipo: 'atraso' }, 'clabe, referencia'],
    ['atraso2', { tipo: 'atraso2' }, 'nombre, clabe, referencia'],
    ['atrasolargo', { tipo: 'atrasolargo' }, 'nombre, clabe, referencia'],
    ['antes con solo nombre', { tipo: 'antes', nombre: NOMBRE }, 'fecha, monto, clabe, referencia'],
    ['hoy con monto de puros espacios', { tipo: 'hoy', monto: '   ', clabe: CLABE, referencia: REFERENCIA }, 'monto'],
    ['atraso con la clabe como objeto (bordes Zod)', { tipo: 'atraso', clabe: { valor: USER_MARKER }, referencia: REFERENCIA }, 'clabe'],
    ['atraso con la referencia como lista (bordes Zod)', { tipo: 'atraso', clabe: CLABE, referencia: [USER_MARKER] }, 'referencia']
  ])('%s', async (_label, body, missing) => {
    const result = await postReminder({ body });
    expect(result).toStrictEqual({ status: 400, text: JSON.stringify({ message: `Missing fields: ${missing}` }) });
    expect(result.text).not.toContain(USER_MARKER);
    expect(m.messageCreate).not.toHaveBeenCalled();
    expect(m.sendTemplate).not.toHaveBeenCalled();
  });
});

describe('datos completos → manda la plantilla del tipo y guarda la vista previa', () => {
  it('antes: recordatorio_de_pago1 con nombre, fecha, monto, clabe y referencia', async () => {
    persistMessagesAs({ id: '64b7f0c2a1b2c3d4e5f60912', createdAt: new Date('2026-12-03T18:32:00.000Z') });
    const variables = { nombre: NOMBRE, fecha: FECHA, monto: MONTO, clabe: CLABE, referencia: REFERENCIA };
    const result = await postReminder({ body: { tipo: 'antes', ...variables } });
    expect(result.status).toBe(200);
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: PANEL_WAID, template: { name: 'recordatorio_de_pago1', bodyParams: [NOMBRE, FECHA, MONTO, CLABE, REFERENCIA] } }]]);
    expect(savedMessages()).toEqual([expect.objectContaining({
      waId: SAVED_WAID, text: PREVIEW_ANTES, messageId: OUT_IDS.template, type: 'template',
      metadata: { template: 'recordatorio_de_pago1', tipo: 'antes', variables }
    })]);
  });

  it('responde el recordatorio guardado como DTO (spec-08)', async () => {
    persistMessagesAs({ id: '64b7f0c2a1b2c3d4e5f60911', createdAt: new Date('2026-12-03T18:31:00.000Z') });
    const variables = { clabe: CLABE, referencia: REFERENCIA };
    const result = await postReminder({ body: { tipo: 'atraso', ...variables } });
    expect(parseJson(result.text)).toStrictEqual({
      id: '64b7f0c2a1b2c3d4e5f60911', waId: SAVED_WAID, direction: 'outgoing', text: PREVIEW_ATRASO, type: 'template',
      metadata: { template: 'pago_atrasado', tipo: 'atraso', variables }, status: 'sent', location: null, deliveryError: null, createdAt: '2026-12-03T18:31:00.000Z'
    });
  });

  it('hoy: recordatorio_hoy_es_tu_pago con monto, clabe y referencia', async () => {
    const variables = { monto: MONTO, clabe: CLABE, referencia: REFERENCIA };
    await postReminder({ body: { tipo: 'hoy', nombre: NOMBRE, ...variables } });
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: PANEL_WAID, template: { name: 'recordatorio_hoy_es_tu_pago', bodyParams: [MONTO, CLABE, REFERENCIA] } }]]);
    expect(savedMessages()).toEqual([expect.objectContaining({
      text: PREVIEW_HOY, type: 'template', metadata: { template: 'recordatorio_hoy_es_tu_pago', tipo: 'hoy', variables }
    })]);
  });

  it('atraso: pago_atrasado con clabe y referencia', async () => {
    const variables = { clabe: CLABE, referencia: REFERENCIA };
    await postReminder({ body: { tipo: 'atraso', ...variables } });
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: PANEL_WAID, template: { name: 'pago_atrasado', bodyParams: [CLABE, REFERENCIA] } }]]);
    expect(savedMessages()).toEqual([expect.objectContaining({
      text: PREVIEW_ATRASO, type: 'template', metadata: { template: 'pago_atrasado', tipo: 'atraso', variables }
    })]);
  });

  it('atraso2: regulariza_tu_pago con nombre, clabe y referencia', async () => {
    const variables = { nombre: NOMBRE, clabe: CLABE, referencia: REFERENCIA };
    await postReminder({ body: { tipo: 'atraso2', ...variables } });
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: PANEL_WAID, template: { name: 'regulariza_tu_pago', bodyParams: [NOMBRE, CLABE, REFERENCIA] } }]]);
    expect(savedMessages()).toEqual([expect.objectContaining({
      text: PREVIEW_ATRASO2, type: 'template', metadata: { template: 'regulariza_tu_pago', tipo: 'atraso2', variables }
    })]);
  });

  it('atrasolargo: pago_atrasado_cobranza con nombre, clabe y referencia (rareza r1: sin el punto de más al final)', async () => {
    const variables = { nombre: NOMBRE, clabe: CLABE, referencia: REFERENCIA };
    await postReminder({ body: { tipo: 'atrasolargo', ...variables } });
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: PANEL_WAID, template: { name: 'pago_atrasado_cobranza', bodyParams: [NOMBRE, CLABE, REFERENCIA] } }]]);
    expect(savedMessages()).toEqual([expect.objectContaining({
      text: PREVIEW_ATRASOLARGO, type: 'template', metadata: { template: 'pago_atrasado_cobranza', tipo: 'atrasolargo', variables }
    })]);
  });

  it('el tipo no distingue mayúsculas ni espacios: " HOY " → recordatorio del día de pago', async () => {
    await postReminder({ body: { tipo: ' HOY ', monto: MONTO, clabe: CLABE, referencia: REFERENCIA } });
    expect(m.sendTemplate.mock.calls.map(([sent]) => sent.template.name)).toStrictEqual(['recordatorio_hoy_es_tu_pago']);
  });

  it('los datos se mandan sin espacios a los lados', async () => {
    await postReminder({ body: { tipo: 'atraso', clabe: `  ${CLABE} `, referencia: ` ${REFERENCIA}` } });
    expect(m.sendTemplate.mock.calls).toStrictEqual([[{ to: PANEL_WAID, template: { name: 'pago_atrasado', bodyParams: [CLABE, REFERENCIA] } }]]);
  });

  it('body como lista en lugar de objeto → 400 "Missing fields: tipo" sin mandar nada (WD 2026-12-03)', async () => {
    const result = await postReminder({ body: [USER_MARKER] });
    expect(result).toStrictEqual({ status: 400, text: JSON.stringify({ message: 'Missing fields: tipo' }) });
    expect(result.text).not.toContain(USER_MARKER);
    expect(m.messageCreate).not.toHaveBeenCalled();
  });

  // Esperado cambiado (declarado, WD 2026-12-03): antes "sin tipo" y un tipo desconocido se mandaban como "antes".
  it.each([
    ['sin tipo', {}],
    ['tipo vacío', { tipo: '' }],
    ['tipo desconocido', { tipo: USER_MARKER }],
    ['tipo como objeto', { tipo: { valor: USER_MARKER } }]
  ])('%s → 400 "Unknown reminder type", sin mandar ninguna plantilla ni guardar nada (r3 y bordes Zod, WD)', async (_label, tipoPart) => {
    const variables = { nombre: NOMBRE, fecha: FECHA, monto: MONTO, clabe: CLABE, referencia: REFERENCIA };
    const result = await postReminder({ body: { ...tipoPart, ...variables } });
    expect(result).toStrictEqual({ status: 400, text: JSON.stringify({ message: 'Unknown reminder type' }) });
    expect(result.text).not.toContain(USER_MARKER);
    expect(m.sendTemplate).not.toHaveBeenCalled();
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
});

describe('fallas', () => {
  it('Meta falla al mandar la plantilla → 500 con mensaje genérico y no se guarda nada', async () => {
    m.sendTemplate.mockRejectedValue(new Error('Meta caído'));
    expect(await postReminder({ body: { tipo: 'atraso', clabe: CLABE, referencia: REFERENCIA } })).toStrictEqual({
      status: 500,
      text: JSON.stringify({ message: 'Error interno del servidor' })
    });
    expect(m.messageCreate).not.toHaveBeenCalled();
  });

  // spec-40 (Parte B (a), "Decisiones con el inventario de Tests" 2, decisión 3 y punto 4; texto aprobado por WD).
  it('Meta lo rechaza (body de Graph con code) → 502 META_SEND_FAILED con su code y título; queda el mensaje "failed" con su error', async () => {
    const graphError = {
      code: 131026, message: 'Message undeliverable', error_user_title: 'No se pudo entregar', error_subcode: 2494010,
      error_data: { details: 'Receiver is incapable of receiving this message' }
    };
    m.sendTemplate.mockRejectedValue(metaRejectionWithBody({ data: { error: graphError } }));
    const result = await postReminder({ body: { tipo: 'atraso', clabe: CLABE, referencia: REFERENCIA } });
    expect([result.status, parseJson(result.text)]).toStrictEqual([502, {
      message: 'WhatsApp no aceptó el mensaje · 131026: No se pudo entregar', code: 'META_SEND_FAILED', metaCode: 131026, metaTitle: 'No se pudo entregar'
    }]);
    expect(savedMessages()).toEqual([expect.objectContaining({
      waId: SAVED_WAID, type: 'template', status: 'failed',
      deliveryError: { code: 131026, title: 'No se pudo entregar', details: 'Receiver is incapable of receiving this message' }
    })]);
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns.map(({ metaCode, metaSubcode }) => ({ metaCode, metaSubcode }))).toStrictEqual([{ metaCode: 131026, metaSubcode: 2494010 }]);
    expect(JSON.stringify(warns)).not.toMatch(/5512345678|Receiver is incapable|REF-0042/);
  });

  it('sin error_user_title → el título es el message de Graph', async () => {
    m.sendTemplate.mockRejectedValue(metaRejectionWithBody({ data: { error: { code: 132001, message: 'Template name does not exist' } } }));
    const result = await postReminder({ body: { tipo: 'atraso', clabe: CLABE, referencia: REFERENCIA } });
    expect(parseJson(result.text)).toMatchObject({ metaCode: 132001, metaTitle: 'Template name does not exist' });
  });

  it('sin respuesta de Meta (timeout) → el 500 genérico de hoy y no se guarda nada (no se sabe si llegó)', async () => {
    m.sendTemplate.mockRejectedValue(metaTimeout());
    const result = await postReminder({ body: { tipo: 'atraso', clabe: CLABE, referencia: REFERENCIA } });
    expect([result.status, result.text]).toStrictEqual([500, JSON.stringify({ message: 'Error interno del servidor' })]);
    expect(m.messageCreate).not.toHaveBeenCalled();
  });
});
