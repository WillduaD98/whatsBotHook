// Tests del envío de "pedir ubicación" (spec-11, T7/T7b, opción C aprobada por WD): `sendLocationRequest` arma el
// mensaje interactivo `location_request_message` de WhatsApp y `postWhatsAppMessage` lo manda a Graph con el número
// del negocio que recibió (o el de siempre), el destino normalizado, el token y un tiempo de espera de 10 s
// (WHATSAPP_SEND_TIMEOUT_MS, esperado literal). `sendLocationRequestAndLog` además lo guarda en el historial como
// interactivo. Frontera aislada en este archivo: axios (Graph) y context.service (historial). Entorno: app.setup.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sendLocationRequestAndLog } from '../flows/prospectLocationRequest.flow.js';
import { sendLocationRequest } from '../services/whatsappMessage.service.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

const boundary = vi.hoisted(() => ({ axiosPost: vi.fn(), saveOutgoingMessage: vi.fn() }));
vi.mock('axios', () => ({ default: { post: boundary.axiosPost } }));
vi.mock('../services/context.service.js', () => ({ saveOutgoingMessage: boundary.saveOutgoingMessage }));

/** Teléfono del prospecto como lo manda Meta (521 + 10 dígitos) y como se le contesta (52 + 10 dígitos). */
const WAID = '5214771234567';
const NORMALIZED_TO = '524771234567';
const BODY = 'Para seguir necesitamos la ubicación de tu negocio 📍. Toca el botón de abajo.';

/** Lo que se manda a Graph: destino normalizado + el mensaje de "pedir ubicación". */
const EXPECTED_PAYLOAD = {
  messaging_product: 'whatsapp',
  to: NORMALIZED_TO,
  type: 'interactive',
  interactive: { type: 'location_request_message', body: { text: BODY }, action: { name: 'send_location' } }
};
/** Token del entorno de prueba (app.setup.ts) y tiempo de espera de 10 s. */
const EXPECTED_CONFIG = {
  headers: { Authorization: 'Bearer test-whatsapp-token', 'Content-Type': 'application/json' },
  timeout: 10000
};

beforeEach(() => {
  boundary.axiosPost.mockReset();
  boundary.axiosPost.mockResolvedValue({ data: { messaging_product: 'whatsapp', messages: [{ id: 'wamid.LOC' }] } });
  boundary.saveOutgoingMessage.mockReset();
  boundary.saveOutgoingMessage.mockResolvedValue(undefined);
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

// vitest 4 (spec-39): sin restaurar, cada `vi.spyOn` del caso siguiente reusa el mismo espía y sus llamadas se
// acumulan (los logs de un caso aparecían en otro). Solo se restauran los espías; los `vi.fn` se reinician arriba.
afterEach(() => {
  vi.restoreAllMocks();
});

describe('sendLocationRequest', () => {
  it('desde el número del negocio que recibió → Graph de ese número, payload y config literales; devuelve el id', async () => {
    const id = await sendLocationRequest({ to: WAID, senderPhoneNumberId: 'biz-phone-777', body: BODY });
    expect(boundary.axiosPost).toHaveBeenCalledTimes(1);
    expect(boundary.axiosPost).toHaveBeenCalledWith('https://graph.facebook.com/v0.0/biz-phone-777/messages', EXPECTED_PAYLOAD, EXPECTED_CONFIG);
    expect(id).toBe('wamid.LOC');
  });

  it('sin número del negocio → el de siempre (PHONE_NUMBER_ID)', async () => {
    await sendLocationRequest({ to: WAID, senderPhoneNumberId: undefined, body: BODY });
    expect(boundary.axiosPost).toHaveBeenCalledWith('https://graph.facebook.com/v0.0/test-phone-number-id/messages', EXPECTED_PAYLOAD, EXPECTED_CONFIG);
  });

  it('Meta responde sin id → devuelve undefined y deja un warn sin teléfono ni texto', async () => {
    boundary.axiosPost.mockResolvedValue({ data: { contacts: [{ wa_id: WAID }] } });
    const id = await sendLocationRequest({ to: WAID, senderPhoneNumberId: undefined, body: BODY });
    expect(id).toBeUndefined();
    const warns = loggedLinesAt({ level: 'warn' });
    expect(warns).toHaveLength(1);
    const line = JSON.stringify(warns[0]);
    expect(line).not.toContain(WAID);
    expect(line).not.toContain(NORMALIZED_TO);
    expect(line).not.toContain('ubicación de tu negocio');
  });

  it('Graph falla (red o 4xx/5xx) → el error sube tal cual (falla nuestra, §9)', async () => {
    const graphError = new Error('Request failed with status code 500');
    boundary.axiosPost.mockRejectedValue(graphError);
    await expect(sendLocationRequest({ to: WAID, senderPhoneNumberId: undefined, body: BODY })).rejects.toBe(graphError);
  });
});

describe('sendLocationRequestAndLog', () => {
  it('manda el botón y lo guarda en el historial como interactivo con el id de Meta', async () => {
    await sendLocationRequestAndLog({ waId: WAID, body: BODY, opts: { senderPhoneNumberId: 'biz-phone-777' } });
    expect(boundary.axiosPost).toHaveBeenCalledWith('https://graph.facebook.com/v0.0/biz-phone-777/messages', EXPECTED_PAYLOAD, EXPECTED_CONFIG);
    expect(boundary.saveOutgoingMessage).toHaveBeenCalledWith({ waId: WAID, text: BODY, type: 'interactive', messageId: 'wamid.LOC' });
  });

  it('sin id de Meta → se guarda sin messageId (el historial le pone uno propio)', async () => {
    boundary.axiosPost.mockResolvedValue({ data: {} });
    await sendLocationRequestAndLog({ waId: WAID, body: BODY, opts: {} });
    expect(boundary.saveOutgoingMessage).toHaveBeenCalledWith({ waId: WAID, text: BODY, type: 'interactive' });
  });

  it('si el envío falla, no se guarda nada en el historial', async () => {
    boundary.axiosPost.mockRejectedValue(new Error('timeout of 10000ms exceeded'));
    await expect(sendLocationRequestAndLog({ waId: WAID, body: BODY, opts: {} })).rejects.toThrow('timeout of 10000ms exceeded');
    expect(boundary.saveOutgoingMessage).not.toHaveBeenCalled();
  });
});
