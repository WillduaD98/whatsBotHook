// Línea base de spec-34 B2 (WD: "B, corregirlos"): lo que manda a Meta el envío base (texto, botones y lista; nació en
// services/whatsapp.service.ts y desde spec-34 vive en services/whatsappMessage.service.ts), que NO cambió al partir el
// archivo y pasar sus funciones a `*Input`. Lo observable y fijado: la URL de Graph (el número que recibió o
// PHONE_NUMBER_ID), el body exacto (destino normalizado 52 + 10), los encabezados con el token, el tiempo de espera y que
// un error de Graph sube tal cual. Cambio declarado de spec-34: devuelven el id del mensaje ya leído (no la respuesta
// cruda); si Meta no lo da, `undefined` y un aviso en el log con solo código y ruta de cada problema (spec-08, movido de
// messages.routes.test.ts). Las plantillas de cobranza y la subida de media ya están en
// whatsappTemplates.service.test.ts. sendImage y sendTemplateWeeklyTip no se fijan: se borran por código muerto (spec-34).
// Frontera aislada: axios y config/env (valores de prueba; nunca el .env real).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const boundary = vi.hoisted(() => ({ axiosPost: vi.fn() }));
vi.mock('axios', () => ({ default: { post: boundary.axiosPost } }));
vi.mock('../config/env.js', () => ({
  env: { WHATSAPP_TOKEN: 'test-whatsapp-token', PHONE_NUMBER_ID: 'test-phone-number-id', GRAPH_VERSION: 'v0.0' }
}));

import { sendButtons, sendList, sendText } from '../services/whatsappMessage.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

/** Teléfono como lo manda Meta (521 + 10) y como se le contesta (52 + 10). */
const WAID = '5215512345678';
const NORMALIZED_TO = '525512345678';
const DEFAULT_URL = 'https://graph.facebook.com/v0.0/test-phone-number-id/messages';
const SENDER_URL = 'https://graph.facebook.com/v0.0/sender-123/messages';
const HEADERS = { Authorization: 'Bearer test-whatsapp-token', 'Content-Type': 'application/json' };
const GRAPH_RESPONSE = { messaging_product: 'whatsapp', messages: [{ id: 'wamid.S' }] };

beforeEach(() => {
  boundary.axiosPost.mockReset();
  boundary.axiosPost.mockResolvedValue({ data: GRAPH_RESPONSE });
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendText', () => {
  it('número por defecto, destino normalizado, texto tal cual, 10 s; devuelve el id del mensaje', async () => {
    const result = await sendText({ to: WAID, text: '¡Hola! 👋\nTu pago quedó.' });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      DEFAULT_URL,
      { messaging_product: 'whatsapp', to: NORMALIZED_TO, type: 'text', text: { body: '¡Hola! 👋\nTu pago quedó.' } },
      { headers: HEADERS, timeout: 10000 }
    ]]);
    expect(result).toBe('wamid.S');
  });

  it('con el número del negocio que recibió → su URL; un destino 52 + 10 va igual', async () => {
    await sendText({ to: NORMALIZED_TO, text: 'x', senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls[0]?.slice(0, 2)).toStrictEqual([
      SENDER_URL,
      { messaging_product: 'whatsapp', to: NORMALIZED_TO, type: 'text', text: { body: 'x' } }
    ]);
  });

  it('senderPhoneNumberId undefined → el de siempre', async () => {
    await sendText({ to: WAID, text: 'x', senderPhoneNumberId: undefined });
    expect(boundary.axiosPost.mock.calls[0]?.[0]).toBe(DEFAULT_URL);
  });

  it('Graph falla → el error sube tal cual', async () => {
    boundary.axiosPost.mockRejectedValue(new Error('Graph 400'));
    await expect(sendText({ to: WAID, text: 'x' })).rejects.toThrow('Graph 400');
  });

  it.each([
    ['sin messages', {}, [{ code: 'invalid_type', path: 'messages' }]],
    ['messages vacío', { messages: [] }, [{ code: 'too_small', path: 'messages' }]],
    ['id que no es texto', { messages: [{ id: 5215512345678 }] }, [{ code: 'invalid_type', path: 'messages.0.id' }]]
  ])('Meta responde %s → devuelve undefined y el log avisa solo con código y ruta (sin teléfono ni texto)', async (_label, metaReply, issues) => {
    boundary.axiosPost.mockResolvedValue({ data: metaReply });
    expect(await sendText({ to: WAID, text: 'texto-privado' })).toBeUndefined();
    const warnings = loggedLinesAt({ level: 'warn' });
    expect(warnings.map((line) => [line.module, line.issues])).toStrictEqual([['whatsapp-send', issues]]);
    expect(JSON.stringify(warnings)).not.toContain('texto-privado');
    expect(JSON.stringify(warnings)).not.toContain('5512345678');
  });
});

describe('sendButtons', () => {
  const BUTTONS = [{ id: 'PAGOS', title: '💳 Pagos' }, { id: 'CLIENTE_SOY', title: '👤 Soy cliente' }, { id: 'OTRO', title: 'Otro' }];

  it('interactivo de botones: cuerpo, hasta 3 respuestas con id y título; 10 s; devuelve el id del mensaje', async () => {
    const result = await sendButtons({ to: WAID, bodyText: '¿En qué te ayudo?', buttons: BUTTONS, senderPhoneNumberId: 'sender-123' });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      SENDER_URL,
      {
        messaging_product: 'whatsapp',
        to: NORMALIZED_TO,
        type: 'interactive',
        interactive: {
          type: 'button',
          body: { text: '¿En qué te ayudo?' },
          action: {
            buttons: [
              { type: 'reply', reply: { id: 'PAGOS', title: '💳 Pagos' } },
              { type: 'reply', reply: { id: 'CLIENTE_SOY', title: '👤 Soy cliente' } },
              { type: 'reply', reply: { id: 'OTRO', title: 'Otro' } }
            ]
          }
        }
      },
      { headers: HEADERS, timeout: 10000 }
    ]]);
    expect(result).toBe('wamid.S');
  });

  it.each([
    ['ningún botón', []],
    ['4 botones', [...BUTTONS, { id: 'CUARTO', title: 'Cuarto' }]]
  ])('%s → error "sendButtons requires 1..3 buttons" sin llamar a Meta', async (_label, buttons) => {
    await expect(sendButtons({ to: WAID, bodyText: 'x', buttons })).rejects.toThrow('sendButtons requires 1..3 buttons');
    expect(boundary.axiosPost).not.toHaveBeenCalled();
  });
});

describe('sendList', () => {
  it('lista interactiva: cuerpo, botón, sección con título y filas (con y sin descripción); 10 s', async () => {
    const result = await sendList({
      to: WAID,
      list: {
        bodyText: '¿En cuántas semanas?',
        buttonText: 'Ver plazos',
        sectionTitle: ' Plazos ',
        rows: [{ id: 'TERM_8', title: '8 semanas', description: '$750 por semana' }, { id: 'TERM_12', title: '12 semanas' }]
      }
    });
    expect(boundary.axiosPost.mock.calls).toStrictEqual([[
      DEFAULT_URL,
      {
        messaging_product: 'whatsapp',
        to: NORMALIZED_TO,
        type: 'interactive',
        interactive: {
          type: 'list',
          body: { text: '¿En cuántas semanas?' },
          action: {
            button: 'Ver plazos',
            sections: [{ title: 'Plazos', rows: [{ id: 'TERM_8', title: '8 semanas', description: '$750 por semana' }, { id: 'TERM_12', title: '12 semanas' }] }]
          }
        }
      },
      { headers: HEADERS, timeout: 10000 }
    ]]);
    expect(result).toBe('wamid.S');
  });
});
