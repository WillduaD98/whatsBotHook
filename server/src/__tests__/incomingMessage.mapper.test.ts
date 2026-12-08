// Tests de mappers/incomingMessage.mapper.ts (spec-02 Fase 2): cómo se entiende un mensaje de WhatsApp.
// Los esperados salen de las reglas del inventario (docs/onboarding/spec-02-inventario.md §2, P1–P7) y del código
// original de webhookController.ts (HEAD), no de correr el mapper. Funciones puras: sin mocks.
import { describe, it, expect } from 'vitest';
import {
  parseInboundMessage,
  readIncomingContent,
  imageExtension,
  documentExtension,
  mediaDownloadFor,
  buildMediaFilename,
  savedIncomingText,
  buildIncomingMessageRecord,
  toConversationSnapshot,
  asksForInformation,
  isInBotFlow
} from '../mappers/incomingMessage.mapper';
import type { IncomingContent } from '../types/incomingMessage.types';
import type { UnknownValueInput } from '../shared/unknownReaders.types';

/** Contenido de un mensaje de texto simple; cada test cambia solo lo que le importa. */
function contentOf(overrides: Partial<IncomingContent>): IncomingContent {
  return { type: 'text', text: '', interactiveBtnId: undefined, interactiveBtnTitle: undefined, mimeType: undefined, caption: undefined, ...overrides };
}

/** Lee el contenido de un mensaje crudo de Meta (parseo + lectura), como lo hace el orquestador. */
function contentFromRaw(input: UnknownValueInput): IncomingContent {
  return readIncomingContent(parseInboundMessage(input));
}

describe('parseInboundMessage · lectura tolerante del mensaje crudo', () => {
  it('mensaje de texto: toma type y text.body; lo demás queda undefined', () => {
    expect(parseInboundMessage({ value: { type: 'text', text: { body: 'hola' } } })).toStrictEqual({
      type: 'text', textBody: 'hola', button: undefined, interactiveReply: undefined,
      image: undefined, document: undefined, location: undefined
    });
  });

  it.each([null, undefined, 'texto suelto', 42, true, ['a']])('entrada sin forma de objeto (%s) → todo undefined, sin lanzar', (raw) => {
    expect(parseInboundMessage({ value: raw })).toStrictEqual({
      type: undefined, textBody: undefined, button: undefined, interactiveReply: undefined,
      image: undefined, document: undefined, location: undefined
    });
  });

  it('un número en un campo de texto se convierte a texto', () => {
    const message = parseInboundMessage({ value: { type: 'text', text: { body: 8000 } } });
    expect(message.textBody).toBe('8000');
  });

  it('objeto, null o booleano en un campo de texto → undefined', () => {
    const message = parseInboundMessage({ value: { type: {}, text: { body: null }, button: { payload: true, text: 'Pagar' } } });
    expect(message.type).toBeUndefined();
    expect(message.textBody).toBeUndefined();
    expect(message.button).toStrictEqual({ payload: undefined, text: 'Pagar' });
  });

  it('interactive: usa button_reply si viene', () => {
    const message = parseInboundMessage({ value: {
      type: 'interactive',
      interactive: { button_reply: { id: 'MENU_FAQ', title: 'Tengo dudas' }, list_reply: { id: 'OTRO', title: 'Otro' } }
    } });
    expect(message.interactiveReply).toStrictEqual({ id: 'MENU_FAQ', title: 'Tengo dudas' });
  });

  it('interactive sin button_reply: usa list_reply', () => {
    const message = parseInboundMessage({ value: { type: 'interactive', interactive: { list_reply: { id: 'FILA_1', title: 'Fila 1' } } } });
    expect(message.interactiveReply).toStrictEqual({ id: 'FILA_1', title: 'Fila 1' });
  });

  it('foto y documento: mime_type, caption y filename pasan a camelCase', () => {
    const message = parseInboundMessage({ value: {
      type: 'image',
      image: { id: 'img-1', mime_type: 'image/png', caption: 'mi pago' },
      document: { id: 'doc-1', mime_type: 'application/pdf', filename: 'recibo.pdf' }
    } });
    expect(message.image).toStrictEqual({ id: 'img-1', mimeType: 'image/png', caption: 'mi pago', filename: undefined });
    expect(message.document).toStrictEqual({ id: 'doc-1', mimeType: 'application/pdf', caption: undefined, filename: 'recibo.pdf' });
  });

  it('ubicación: coordenadas convertidas con Number (P0); si no es objeto → undefined', () => {
    expect(parseInboundMessage({ value: { type: 'location', location: { latitude: '19.43', longitude: -99.13 } } }).location)
      .toStrictEqual({ latitude: 19.43, longitude: -99.13 });
    expect(parseInboundMessage({ value: { type: 'location', location: 'CDMX' } }).location).toBeUndefined();
  });
});

describe('readIncomingContent · P1 texto', () => {
  it('quita espacios del texto y, sin type, el tipo es "text"', () => {
    expect(contentFromRaw({ value: { text: { body: '  hola  ' } } })).toStrictEqual(contentOf({ text: 'hola' }));
  });
});

describe('readIncomingContent · P2 botón de plantilla sin texto', () => {
  it('texto e id = payload; título = texto del botón', () => {
    const content = contentFromRaw({ value: { type: 'button', button: { payload: 'PAGAR', text: ' Pagar ahora ' } } });
    expect(content).toStrictEqual(contentOf({ type: 'button', text: 'PAGAR', interactiveBtnId: 'PAGAR', interactiveBtnTitle: 'Pagar ahora' }));
  });

  it('sin payload: el texto del botón es texto, id y título', () => {
    const content = contentFromRaw({ value: { type: 'button', button: { text: 'Recibir consejo' } } });
    expect(content).toStrictEqual(contentOf({
      type: 'button', text: 'Recibir consejo', interactiveBtnId: 'Recibir consejo', interactiveBtnTitle: 'Recibir consejo'
    }));
  });

  it('sin botón: texto vacío, sin id ni título', () => {
    expect(contentFromRaw({ value: { type: 'button' } })).toStrictEqual(contentOf({ type: 'button' }));
  });

  it('si ya trae texto, el botón no se lee', () => {
    const content = contentFromRaw({ value: { type: 'button', text: { body: 'hola' }, button: { payload: 'PAGAR' } } });
    expect(content).toStrictEqual(contentOf({ type: 'button', text: 'hola' }));
  });
});

describe('readIncomingContent · P3 botón o lista del bot sin texto', () => {
  it('id y título de la respuesta; el texto es el título (sin espacios de más)', () => {
    const content = contentFromRaw({ value: { type: 'interactive', interactive: { button_reply: { id: ' MENU_FAQ ', title: ' Tengo dudas 📌 ' } } } });
    expect(content).toStrictEqual(contentOf({
      type: 'interactive', text: 'Tengo dudas 📌', interactiveBtnId: 'MENU_FAQ', interactiveBtnTitle: 'Tengo dudas 📌'
    }));
  });

  it('sin título: el texto es el id', () => {
    const content = contentFromRaw({ value: { type: 'interactive', interactive: { list_reply: { id: 'NAV_MENU' } } } });
    expect(content).toStrictEqual(contentOf({ type: 'interactive', text: 'NAV_MENU', interactiveBtnId: 'NAV_MENU' }));
  });
});

describe('readIncomingContent · P4 foto y P5 documento', () => {
  it('foto con caption: el caption reemplaza al texto y se guardan mimeType/caption', () => {
    const content = contentFromRaw({ value: { type: 'image', text: { body: 'otro' }, image: { id: 'img-1', mime_type: 'image/jpeg', caption: 'mi pago' } } });
    expect(content).toStrictEqual(contentOf({ type: 'image', text: 'mi pago', mimeType: 'image/jpeg', caption: 'mi pago' }));
  });

  it('foto sin caption: el texto queda como estaba', () => {
    const content = contentFromRaw({ value: { type: 'image', image: { id: 'img-1', mime_type: 'image/png' } } });
    expect(content).toStrictEqual(contentOf({ type: 'image', mimeType: 'image/png' }));
  });

  it('documento sin texto: el nombre original es texto y caption', () => {
    const content = contentFromRaw({ value: { type: 'document', document: { id: 'doc-1', mime_type: 'application/pdf', filename: 'recibo.pdf' } } });
    expect(content).toStrictEqual(contentOf({ type: 'document', text: 'recibo.pdf', mimeType: 'application/pdf', caption: 'recibo.pdf' }));
  });

  it('documento con texto: el texto se conserva; el nombre solo va a caption', () => {
    const content = contentFromRaw({ value: { type: 'document', text: { body: 'mi recibo' }, document: { filename: 'recibo.pdf' } } });
    expect(content).toStrictEqual(contentOf({ type: 'document', text: 'mi recibo', caption: 'recibo.pdf' }));
  });

  it('el adjunto solo cuenta si coincide con el tipo del mensaje', () => {
    const content = contentFromRaw({ value: { type: 'document', image: { id: 'img-1', mime_type: 'image/png', caption: 'foto' } } });
    expect(content).toStrictEqual(contentOf({ type: 'document' }));
  });
});

describe('imageExtension (P4)', () => {
  it.each([
    ['image/png', 'png'],
    ['image/jpeg', 'jpeg'],
    ['image', 'jpg'],
    [undefined, 'jpg']
  ])('MIME %s → %s', (mimeType, expected) => {
    expect(imageExtension({ mimeType })).toBe(expected);
  });
});

describe('documentExtension (P5)', () => {
  it.each<[string | undefined, string | undefined, string]>([
    ['Recibo.PDF', 'application/pdf', 'pdf'],
    ['respaldo.tar.gz', 'application/gzip', 'gz'],
    ['foto.JP-G', undefined, 'jpg'],
    ['recibo', 'application/pdf', 'pdf'],
    ['recibo.', 'application/pdf', 'pdf'],
    [undefined, 'text/csv', 'csv'],
    [undefined, undefined, 'bin'],
    // El nombre gana aunque su extensión quede vacía al limpiarla: no se cae al MIME, queda "bin".
    ['archivo.@@', 'application/pdf', 'bin']
  ])('nombre %s, MIME %s → %s', (filename, mimeType, expected) => {
    expect(documentExtension({ filename, mimeType })).toBe(expected);
  });
});

describe('mediaDownloadFor (P4–P5)', () => {
  it('foto con id → se baja con la extensión del MIME', () => {
    const message = parseInboundMessage({ value: { type: 'image', image: { id: 'img-1', mime_type: 'image/png' } } });
    expect(mediaDownloadFor({ message, type: 'image' })).toStrictEqual({ kind: 'image', mediaId: 'img-1', extension: 'png' });
  });

  it('documento con id → se baja con la extensión del nombre', () => {
    const message = parseInboundMessage({ value: { type: 'document', document: { id: 'doc-1', filename: 'Recibo.PDF', mime_type: 'application/pdf' } } });
    expect(mediaDownloadFor({ message, type: 'document' })).toStrictEqual({ kind: 'document', mediaId: 'doc-1', extension: 'pdf' });
  });

  it.each<[string, unknown, string]>([
    ['foto sin id', { image: { mime_type: 'image/png' } }, 'image'],
    ['documento sin id', { document: { filename: 'recibo.pdf' } }, 'document'],
    ['texto', { text: { body: 'hola' } }, 'text'],
    ['tipo foto con documento adjunto', { document: { id: 'doc-1' } }, 'image']
  ])('%s → no se baja nada', (_caso, raw, type) => {
    expect(mediaDownloadFor({ message: parseInboundMessage({ value: raw }), type })).toBeNull();
  });
});

describe('buildMediaFilename', () => {
  it('arma <waId>-<timestamp>-<mediaId>.<ext>', () => {
    expect(buildMediaFilename({ waId: '525512345678', mediaId: 'img-1', extension: 'jpg', timestamp: 1700000000000 })).toBe('525512345678-1700000000000-img-1.jpg');
  });
});

describe('savedIncomingText (P7)', () => {
  it('botón del bot con título distinto del id → "Botón: <título> (<id>)"', () => {
    const content = contentOf({ type: 'interactive', text: 'Tengo dudas 📌', interactiveBtnId: 'MENU_FAQ', interactiveBtnTitle: 'Tengo dudas 📌' });
    expect(savedIncomingText(content)).toBe('Botón: Tengo dudas 📌 (MENU_FAQ)');
  });

  it('botón con título igual al id → "Botón: <título>"', () => {
    const content = contentOf({ type: 'button', text: 'Pagar', interactiveBtnId: 'Pagar', interactiveBtnTitle: 'Pagar' });
    expect(savedIncomingText(content)).toBe('Botón: Pagar');
  });

  it('botón sin título → "Botón: <id>"', () => {
    const content = contentOf({ type: 'interactive', text: 'NAV_MENU', interactiveBtnId: 'NAV_MENU' });
    expect(savedIncomingText(content)).toBe('Botón: NAV_MENU');
  });

  it('botón sin id → se guarda el texto', () => {
    expect(savedIncomingText(contentOf({ type: 'button', text: 'algo' }))).toBe('algo');
  });

  it('mensaje que no es botón → se guarda el texto aunque traiga id', () => {
    expect(savedIncomingText(contentOf({ text: 'hola', interactiveBtnId: 'X' }))).toBe('hola');
  });
});

describe('buildIncomingMessageRecord (P7)', () => {
  it('incluye messageId, mediaUrl, mimeType y caption cuando existen', () => {
    const content = contentOf({ type: 'image', text: 'mi pago', mimeType: 'image/jpeg', caption: 'mi pago' });
    expect(buildIncomingMessageRecord({ waId: '525512345678', messageId: 'wamid.1', content, mediaUrl: '/uploads/a.jpeg' })).toStrictEqual({
      waId: '525512345678', text: 'mi pago', type: 'image', messageId: 'wamid.1', mediaUrl: '/uploads/a.jpeg', mimeType: 'image/jpeg', caption: 'mi pago'
    });
  });

  it('sin opcionales: solo waId, texto y tipo (las claves no existen)', () => {
    const record = buildIncomingMessageRecord({ waId: '525512345678', messageId: undefined, content: contentOf({ text: 'hola' }), mediaUrl: undefined });
    expect(record).toStrictEqual({ waId: '525512345678', text: 'hola', type: 'text' });
  });

  it('un botón se guarda con el texto "Botón: …"', () => {
    const content = contentOf({ type: 'interactive', text: 'Menú', interactiveBtnId: 'NAV_MENU', interactiveBtnTitle: 'Menú' });
    expect(buildIncomingMessageRecord({ waId: '525512345678', messageId: 'wamid.1', content, mediaUrl: undefined }).text)
      .toBe('Botón: Menú (NAV_MENU)');
  });
});

// spec-08 (cambio declarado): el snapshot ya no lleva subscriptionOfferPending, aunque una conversación vieja en BD
// todavía lo tenga.
describe('toConversationSnapshot (P6)', () => {
  it('sin conversación → etapa "start", intención vacía, sin slots', () => {
    expect(toConversationSnapshot({ conversation: null })).toStrictEqual({ stage: 'start', lastIntent: '', slots: undefined, attentionStatus: null });
    expect(toConversationSnapshot({ conversation: undefined })).toStrictEqual({ stage: 'start', lastIntent: '', slots: undefined, attentionStatus: null });
  });

  it('con conversación → copia stage, lastIntent y slots; una oferta de suscripción vieja en BD se ignora', () => {
    const conversation = { stage: 'CLIENTE:MENU', lastIntent: 'PAGOS', slots: { numeroCredito: '123' }, subscriptionOfferPending: true };
    expect(toConversationSnapshot({ conversation })).toStrictEqual({
      stage: 'CLIENTE:MENU', lastIntent: 'PAGOS', slots: { numeroCredito: '123' }, attentionStatus: null
    });
  });

  it('etapa vacía → "start"; slots que no son objeto → undefined', () => {
    const conversation = { stage: '', lastIntent: '', slots: 'roto' };
    expect(toConversationSnapshot({ conversation })).toStrictEqual({ stage: 'start', lastIntent: '', slots: undefined, attentionStatus: null });
  });

  // spec-14 A4a: la foto lleva el estado de la solicitud de atención personalizada (o null si no hay).
  it.each(['ASKING_NAME', 'WRITING', 'QUEUED'] as const)('con solicitud de atención en %s → attentionStatus %s', (status) => {
    const conversation = { stage: 'ASESOR', lastIntent: 'ATENCION', slots: {}, attention: { status, reasonMessages: 1 } };
    expect(toConversationSnapshot({ conversation }).attentionStatus).toBe(status);
  });

  it('sin solicitud (attention null, como queda por default) → attentionStatus null', () => {
    const conversation = { stage: 'start', lastIntent: '', slots: {}, attention: null };
    expect(toConversationSnapshot({ conversation }).attentionStatus).toBeNull();
  });
});

// spec-11/12: el único flujo del bot con preguntas es el de prospectos (stage exacto "PROSPECTO"); la pre-solicitud vieja
// se borró en spec-12 (paso 1).
describe('isInBotFlow', () => {
  it.each([
    ['PROSPECTO', true],
    ['prospecto', false],
    ['PROSPECTO:STATE', false],
    ['start', false],
    ['CLIENTE:MENU', false],
    ['ASESOR', false]
  ])('etapa %s → %s', (stage, expected) => {
    expect(isInBotFlow({ stage })).toBe(expected);
  });
});

// spec-11: "información" entra al flujo de prospectos (E27). Recibe el texto ya en forma `menuCandidate` (minúsculas,
// sin acentos).
describe('asksForInformation', () => {
  it.each([
    ['quiero informacion', true],
    ['informacion', true],
    ['mas informacion por favor', true],
    ['hola', false],
    ['info', false]
  ])('%j → %s', (text, expected) => {
    expect(asksForInformation({ text })).toBe(expected);
  });
});
