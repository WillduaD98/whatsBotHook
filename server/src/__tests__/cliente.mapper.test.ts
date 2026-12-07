// Tests puros de los mappers del flujo de cliente (spec-05 E3/E4): mappers/cliente.mapper.ts (lectura de
// slots.cliente y de la respuesta "¿Tu nombre es …?") y mappers/clienteMessages.mapper.ts (mensajes armados con
// datos), más withoutSlot (utils/slots.ts) y toSendPilotoTemplateInput (mappers/pilotoRequest.mapper.ts). Sin BD.
// Reglas:
// - slots.cliente: solo se conservan los campos conocidos con su tipo; la marca de reenvío solo si es `true` (#11).
// - Nombre: botón Sí/No, o escrito "sí"/"no" (sin acentos ni mayúsculas; #7); un botón con otro id no cuenta.
// - Avisos: desde el 2º intento llevan el teléfono si existe; el tope (#6) da teléfono y horario si existe.
import { describe, expect, it } from 'vitest';
import { clearReplacesPending, mergeClienteSlots, readClienteSlots, toNameAnswer } from '../mappers/cliente.mapper.js';
import {
  buildConfirmNameQuestion,
  buildMaxAttemptsMessage,
  buildMismatchMessage,
  buildNotFoundMessage,
  buildPaymentDataMessages
} from '../mappers/clienteMessages.mapper.js';
import { isHookImageMimeType, toSendPilotoTemplateInput } from '../mappers/pilotoRequest.mapper.js';
import { withoutSlot } from '../utils/slots.js';

const TEL = '55 1234 5678';
/** waId de prueba del panel (ya normalizado). */
const WAID_TEST = '525512345678';

describe('readClienteSlots', () => {
  it('conserva los campos conocidos con su tipo', () => {
    const cliente = { attempts: 2, numeroCredito: '000123', nombre: 'Ana', purpose: 'comprobante', replacesPending: true };
    expect(readClienteSlots({ slots: { otro: 1, cliente } })).toEqual(cliente);
  });

  it('descarta lo desconocido o con otro tipo (datos viejos o dañados)', () => {
    const cliente = { attempts: '2', numeroCredito: 123, nombre: null, purpose: 'otro', replacesPending: 'true', extra: 1 };
    expect(readClienteSlots({ slots: { cliente } })).toEqual({});
  });

  it.each([undefined, null, 'texto'])('slots.cliente %j → {}', (cliente) => {
    expect(readClienteSlots({ slots: { cliente } })).toEqual({});
  });
});

describe('clearReplacesPending / mergeClienteSlots / withoutSlot', () => {
  it('quita solo la marca de reenvío', () => {
    expect(clearReplacesPending({ attempts: 0, numeroCredito: '000123', purpose: 'comprobante', replacesPending: true })).toEqual({
      attempts: 0,
      numeroCredito: '000123',
      purpose: 'comprobante'
    });
  });

  it('reemplaza slots.cliente y conserva los slots de otros flujos', () => {
    expect(mergeClienteSlots({ baseSlots: { renovacion: { paso: 1 }, cliente: { attempts: 3 } }, cliente: { attempts: 0 } })).toEqual({
      renovacion: { paso: 1 },
      cliente: { attempts: 0 }
    });
  });

  it('withoutSlot quita la llave del flujo y conserva las demás', () => {
    expect(withoutSlot({ slots: { renovacion: { paso: 1 }, cliente: { attempts: 3 } }, key: 'cliente' })).toEqual({ renovacion: { paso: 1 } });
  });
});

describe('toNameAnswer (rareza #7)', () => {
  it.each([
    [{ type: 'interactive', text: 'Sí', interactiveBtnId: 'CLIENTE_NOMBRE_SI' }, 'SI'],
    [{ type: 'interactive', text: 'No', interactiveBtnId: 'CLIENTE_NOMBRE_NO' }, 'NO'],
    [{ type: 'text', text: 'sí', interactiveBtnId: undefined }, 'SI'],
    [{ type: 'text', text: ' SI ', interactiveBtnId: undefined }, 'SI'],
    [{ type: 'text', text: 'No', interactiveBtnId: undefined }, 'NO'],
    [{ type: 'text', text: 'sí soy yo', interactiveBtnId: undefined }, null],
    [{ type: 'text', text: 'nop', interactiveBtnId: undefined }, null],
    [{ type: 'interactive', text: 'sí', interactiveBtnId: 'OTRO' }, null]
  ])('%j → %j', (input, expected) => {
    expect(toNameAnswer(input)).toBe(expected);
  });
});

describe('mensajes del flujo de cliente', () => {
  it('pregunta de nombre', () => {
    expect(buildConfirmNameQuestion({ text: 'Ana M.' })).toBe('¿Tu nombre es Ana M.?');
  });

  it.each([
    [1, TEL, 'No encontramos ese número, verifícalo.', 'Ese número no corresponde, verifícalo.'],
    [2, '', 'No encontramos ese número, verifícalo.', 'Ese número no corresponde, verifícalo.'],
    [2, TEL, `No encontramos ese número, verifícalo o comunícate al ${TEL}.`, `Ese número no corresponde, verifícalo o comunícate al ${TEL}.`]
  ])('intento %i, tel %j → avisos', (attempts, contactTel, notFound, mismatch) => {
    expect(buildNotFoundMessage({ attempts, contactTel })).toBe(notFound);
    expect(buildMismatchMessage({ attempts, contactTel })).toBe(mismatch);
  });

  it.each([
    [
      TEL,
      `No pudimos encontrar tu número de crédito después de 3 intentos. Comunícate al ${TEL} de lunes a viernes de 8:30 a.m. a 5:30 p.m. y con gusto te ayudamos.`
    ],
    ['  ', 'No pudimos encontrar tu número de crédito después de 3 intentos.']
  ])('tope de intentos (rareza #6), tel %j → %j', (contactTel, expected) => {
    expect(buildMaxAttemptsMessage({ contactTel })).toBe(expected);
  });

  it('datos de pago: CLABE, referencia e instrucción por separado', () => {
    expect(buildPaymentDataMessages({ clabe: '0121', referencia: 'R1' })).toEqual([
      'Cuenta CLABE a depositar: 0121',
      'Número de referencia (concepto): R1',
      '📋 Copia la CLABE y la referencia para tu transferencia. Con estas tu puedes realizar tu transferencia.'
    ]);
  });
});

describe('toSendPilotoTemplateInput (lo que manda el panel del piloto)', () => {
  it('waId y plantilla recortados, campos que faltan → vacío, plantilla validada', () => {
    expect(toSendPilotoTemplateInput({ waId: ' 525512345678 ', body: { plantilla: ' streak_alert ', monto: '1500' } })).toEqual({
      waId: '525512345678',
      template: { name: 'streak_alert', amount: '1500', dueDate: '', benefit: '' }
    });
  });

  // spec-12 ronda 4, decisión B de WD: un campo que no es texto ya no se convierte con String(); da 400 DATOS_INVALIDOS.
  it.each([
    { label: 'monto número', waId: WAID_TEST, body: { plantilla: 'streak_alert', monto: 1500 } },
    { label: 'monto null', waId: WAID_TEST, body: { plantilla: 'streak_alert', monto: null } },
    { label: 'fecha objeto', waId: WAID_TEST, body: { plantilla: 'streak_alert', fecha: { dia: 30 } } },
    { label: 'beneficio lista', waId: WAID_TEST, body: { plantilla: 'faltan_dos_dias_pago_racha', beneficio: ['más plazo'] } },
    { label: 'plantilla número', waId: WAID_TEST, body: { plantilla: 1 } },
    { label: 'waId número', waId: 525512345678, body: { plantilla: 'streak_alert' } }
  ])('$label → 400 DATOS_INVALIDOS "Revisa los datos e intenta de nuevo."', ({ waId, body }) => {
    expect(() => toSendPilotoTemplateInput({ waId, body })).toThrow(
      expect.objectContaining({ code: 'DATOS_INVALIDOS', status: 400, message: 'Revisa los datos e intenta de nuevo.' })
    );
  });

  it('campos de texto del panel: pasan tal cual (sin recortar); solo el waId y la plantilla se recortan', () => {
    expect(
      toSendPilotoTemplateInput({
        waId: '525512345678',
        body: { plantilla: 'faltan_dos_dias_pago_racha', monto: ' 750 ', fecha: 'vie 30 oct', beneficio: 'un límite más alto' }
      })
    ).toStrictEqual({
      waId: '525512345678',
      template: { name: 'faltan_dos_dias_pago_racha', amount: ' 750 ', dueDate: 'vie 30 oct', benefit: 'un límite más alto' }
    });
  });

  it('sin waId en la ruta → waId vacío', () => {
    expect(toSendPilotoTemplateInput({ waId: undefined, body: { plantilla: 'due_date_action' } }).waId).toBe('');
  });

  it.each(['otra', ''])('plantilla %j → PilotoError PLANTILLA_INVALIDA (400)', (plantilla) => {
    expect(() => toSendPilotoTemplateInput({ waId: WAID_TEST, body: { plantilla } })).toThrow(
      expect.objectContaining({ code: 'PLANTILLA_INVALIDA', status: 400 })
    );
  });
});

// spec-12 ronda 5a: el formato de la imagen del gancho que sube el panel. Meta acepta JPG y PNG en el encabezado de una
// plantilla; nada más pasa, tampoco una llave heredada de objeto ("constructor", "toString") ni algo que no es texto.
describe('isHookImageMimeType (formato de la imagen del gancho)', () => {
  it.each(['image/jpeg', 'image/png'])('%s → sí', (value) => {
    expect(isHookImageMimeType(value)).toBe(true);
  });

  it.each(['image/webp', 'image/gif', 'image/jpg', 'video/mp4', '', 'constructor', 'toString', 'hasOwnProperty', undefined, null, 5])(
    '%j → no',
    (value) => {
      expect(isHookImageMimeType(value)).toBe(false);
    }
  );
});
