// Tests puros de utils/normalize.ts (spec-01 Tarea 0e). Sin I/O ni mocks. El esperado sale de la regla de cada helper:
// - normalizeText: minúsculas, sin acentos, letras repetidas a máximo 2, signos → espacio, espacios colapsados + trim.
// - normalizeCreditNumber: solo dígitos (spec-05 E1: recibe TextInput). Un valor crudo que no es texto (número,
//   null/undefined) ya no entra por la firma: lo convierte el setter de numeroCredito de los modelos → "" si falta.
// - normalizeTo: "521" + 10 dígitos (13 en total) → "52" + esos 10; cualquier otro valor, igual.
// Además: los services de origen re-exportan la MISMA función (los importadores legado no cambian).
// spec-03b (normalizaciones del bot, antes en mappers/incomingText.mapper.ts; sus casos se movieron aquí sin cambio):
// - stripAccents: trim + minúsculas + sin acentos; signos y espacios internos se quedan (inventario P8).
// - toCompactText: minúsculas, sin acentos, solo [a-z0-9]; acepta texto crudo (paso 2a: aplica stripAccents).
// - toExitCandidate también acepta texto crudo (paso 2a).
// - toSpacelessKey: normalizeText y sin espacios (claves de botón de plantilla).
// - toCsvHeaderKey: stripAccents y sin espacios, "_" ni "-" (encabezados del CSV de créditos).
// - toExitCandidate: compacto + z→s, v→b, cualquier carácter repetido a uno (P8).
// - removeWhitespace: quita todo espacio en blanco.
// spec-06 E1b: keepLowercaseAlphanumeric (antes regex privada de documentExtension) deja solo [a-z0-9], sin bajar
//   mayúsculas ni quitar acentos ("jp-g" → "jpg", "PDF" → "").
import { describe, expect, it } from 'vitest';
import {
  keepLowercaseAlphanumeric,
  normalizeCreditNumber,
  normalizeText,
  normalizeTo,
  removeWhitespace,
  stripAccents,
  toCompactText,
  toCsvHeaderKey,
  toExitCandidate,
  toSpacelessKey,
  splitListCell,
  splitWords
} from '../utils/normalize.js';
import { ClienteCredito } from '../models/ClienteCredito.js';
import { Credit } from '../models/Credit.js';
import { normalizeText as routerNormalizeText } from '../services/router.service.js';
import { normalizeTo as waidNormalizeTo } from '../services/waid.service.js';

describe('normalizeText · acentos', () => {
  it.each([
    ['café', 'cafe'],
    ['PAGUÉ', 'pague'],
    ['pingüino', 'pinguino'],
    ['Ñandú', 'nandu'],
    ['àèìòù âêîôû', 'aeiou aeiou']
  ])('%j → %j (se quita el acento y se queda la letra)', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it('marcas combinantes sueltas en los bordes del rango U+0300–U+036F también se quitan', () => {
    expect(normalizeText('àbͯc')).toBe('abc');
  });
});

describe('normalizeText · letras repetidas', () => {
  it.each([
    ['holaaaa', 'holaa'],
    ['HOLAAAA', 'holaa'],
    ['siiiii nooooo', 'sii noo'],
    ['holááá', 'holaa']
  ])('%j → %j (3 o más iguales quedan en 2)', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it('2 letras iguales se quedan; los dígitos repetidos NO se reducen (la regla es solo para letras)', () => {
    expect(normalizeText('llamar')).toBe('llamar');
    expect(normalizeText('10000')).toBe('10000');
  });
});

describe('normalizeText · signos y espacios', () => {
  it.each([
    ['¿Qué tal?', 'que tal'],
    ['hola,mundo', 'hola mundo'],
    ['Ya PAGUÉ ✅', 'ya pague'],
    ['$8,000', '8 000'],
    ['  Hola   Mundo  ', 'hola mundo'],
    ['hola\tmundo\n', 'hola mundo']
  ])('%j → %j', (input, expected) => {
    expect(normalizeText(input)).toBe(expected);
  });

  it.each(['', '   ', '!!! ✅ ¿?'])('%j (vacío, solo espacios o solo signos) → ""', (input) => {
    expect(normalizeText(input)).toBe('');
  });
});

describe('stripAccents (P8: minúsculas y sin acentos; antes toMenuCandidate)', () => {
  it.each([
    ['  Hola  ', 'hola'],
    ['MENÚ', 'menu'],
    ['Información', 'informacion'],
    ['pingüino', 'pinguino'],
    ['Ñandú', 'nandu'],
    // Solo quita acentos: los signos se quedan (los quita exitCandidate).
    ['¡Sí!', '¡si!'],
    ['', '']
  ])('%j → %j', (text, expected) => {
    expect(stripAccents({ text })).toBe(expected);
  });

  it('los espacios internos se conservan (solo se recortan los bordes)', () => {
    expect(stripAccents({ text: '  Quiero  Información ' })).toBe('quiero  informacion');
  });
});

describe('toCompactText (solo [a-z0-9])', () => {
  it.each([
    ['si, quiero!', 'siquiero'],
    ['regresar al menu', 'regresaralmenu'],
    ['vaaa zz!', 'vaaazz'],
    ['$8,000', '8000'],
    ['hola\tmundo\n', 'holamundo'],
    ['¡!? ✅', ''],
    ['', '']
  ])('%j → %j (no cambia letras ni repeticiones)', (text, expected) => {
    expect(toCompactText({ text })).toBe(expected);
  });
});

// spec-03b paso 2a: toCompactText aplica stripAccents por dentro → acepta texto crudo (antes era toCompactKey).
describe('toCompactText · texto crudo (mayúsculas, acentos)', () => {
  it.each([
    ['SURTIR', 'surtir'],
    ['¡Súrtir!', 'surtir'],
    ['  Aplicó. ', 'aplico'],
    ['Quiero Información', 'quieroinformacion'],
    ['Ñandú 2', 'nandu2'],
    ['Vaaa ZZ!', 'vaaazz'],
    ['¡!? ✅', ''],
    ['', '']
  ])('%j → %j (no cambia letras ni repeticiones)', (text, expected) => {
    expect(toCompactText({ text })).toBe(expected);
  });

  it.each(['¡Súrtir!', 'Quiero Información', '  Aplicó. '])('%j: crudo y ya pasado por stripAccents dan lo mismo', (text) => {
    expect(toCompactText({ text })).toBe(toCompactText({ text: stripAccents({ text }) }));
  });
});

describe('toExitCandidate · texto crudo (mayúsculas, acentos)', () => {
  it.each([
    ['Regresar al Menú', 'regresaralmenu'],
    ['REGRÉSAME', 'regresame'],
    ['Desuzcríbanme', 'desuscribanme'],
    ['¡VAMOS!', 'bamos']
  ])('%j → %j', (text, expected) => {
    expect(toExitCandidate({ text })).toBe(expected);
  });

  it.each(['Regresa al Menú', 'Señor Vázquez', 'HOLAAA!!'])('%j: crudo y ya pasado por stripAccents dan lo mismo', (text) => {
    expect(toExitCandidate({ text })).toBe(toExitCandidate({ text: stripAccents({ text }) }));
  });
});

describe('toSpacelessKey (normalizeText y sin espacios: claves de botón)', () => {
  it.each([
    ['Ya pagué ✅', 'yapague'],
    ['ya pague', 'yapague'],
    ['¿Para qué sirve mi racha?', 'paraquesirvemiracha'],
    ['Pásame los datos de pago', 'pasamelosdatosdepago'],
    ['holaaaa  mundo', 'holaamundo'],
    ['', '']
  ])('%j → %j', (text, expected) => {
    expect(toSpacelessKey({ text })).toBe(expected);
  });
});

describe('toCsvHeaderKey (encabezado CSV: sin acentos, minúsculas, sin espacios/_/-)', () => {
  it.each(['Número Crédito', ' numero_credito ', 'NUMEROCREDITO', 'numero-credito', 'Numero  _-Credito'])(
    '%j → "numerocredito"',
    (text) => {
      expect(toCsvHeaderKey({ text })).toBe('numerocredito');
    }
  );

  it('otros signos (puntos, paréntesis) se conservan: solo se quitan espacios, "_" y "-"', () => {
    expect(toCsvHeaderKey({ text: 'Monto (MXN).' })).toBe('monto(mxn).');
  });
});

describe('toExitCandidate (P8: solo [a-z0-9], z→s, v→b, letras repetidas a una)', () => {
  it.each([
    ['regresar al menu', 'regresaralmenu'],
    ['quiero darme de baja', 'quierodarmedebaja'],
    ['vamos', 'bamos'],
    ['zapato', 'sapato'],
    ['holaaa!!', 'hola'],
    ['llamar', 'lamar'],
    ['00', '0'],
    ['desuzcribir', 'desuscribir']
  ])('%j → %j', (menuCandidate, expected) => {
    expect(toExitCandidate({ text: menuCandidate })).toBe(expected);
  });

  it.each([['regresa al menu', 'regresalmenu'], ['zz vv', 'sb'], ['', '']])('%j → %j', (menuCandidate, expected) => {
    expect(toExitCandidate({ text: menuCandidate })).toBe(expected);
  });
});

describe('removeWhitespace (quita todo espacio en blanco)', () => {
  it.each([
    ['santa maria', 'santamaria'],
    ['  san  juan  ', 'sanjuan'],
    ['la\tcolonia\nnueva', 'lacolonianueva'],
    ['Ñandú, 2', 'Ñandú,2'],
    ['', '']
  ])('%j → %j (no toca letras, acentos ni signos)', (text, expected) => {
    expect(removeWhitespace({ text })).toBe(expected);
  });
});

describe('normalizeCreditNumber · solo dígitos', () => {
  it.each([
    [' 12-34 a5', '12345'],
    ['CR-000123', '000123'],
    ['abc', ''],
    ['', '']
  ])('%j → %j (los ceros a la izquierda se conservan: es texto, no número)', (text, expected) => {
    expect(normalizeCreditNumber({ text })).toBe(expected);
  });
});

// Los casos de valor crudo (número, null/undefined) que antes probaba normalizeCreditNumber pasan al setter de los
// modelos, que es por donde hoy entra un valor sin tipo (spec-05 E1). Sin BD: solo se construye el documento.
describe('setter de numeroCredito en los modelos (Credit, ClienteCredito)', () => {
  it.each([
    [12345, '12345'],
    ['CR-000.123', '000123'],
    [null, ''],
    [undefined, '']
  ])('%j → %j', (numeroCredito, expected) => {
    expect(new Credit({ numeroCredito }).numeroCredito).toBe(expected);
    expect(new ClienteCredito({ numeroCredito }).numeroCredito).toBe(expected);
  });
});

describe('normalizeTo · 521 + 10 dígitos → 52…', () => {
  it('"5215512345678" (521 + 10 dígitos) → "525512345678"', () => {
    expect(normalizeTo('5215512345678')).toBe('525512345678');
  });

  it.each([
    ['525512345678', 'ya normalizado (52 + 10)'],
    ['52155123456', '521 con 11 dígitos'],
    ['521551234567890', '521 con 15 dígitos'],
    ['5225512345678', '13 dígitos que no empiezan con 521'],
    ['15512345678', 'otro país'],
    ['', 'vacío']
  ])('%j (%s) → sin cambio', (input) => {
    expect(normalizeTo(input)).toBe(input);
  });
});

describe('re-export desde los services de origen (importadores legado sin cambios)', () => {
  // spec-05 E1: credit.service ya no re-exporta normalizeCreditNumber (sus importadores usan utils/normalize).
  it('router.service y waid.service exponen la MISMA función de utils/normalize', () => {
    expect(routerNormalizeText).toBe(normalizeText);
    expect(waidNormalizeTo).toBe(normalizeTo);
  });
});

// spec-05: palabras de un texto (nombre a confirmar) y valores de una celda de lista del CSV del piloto (plazos).
describe('splitWords', () => {
  it.each([
    ['  ana  maría ', ['ana', 'maría']],
    ['Ana\tMaría\nRuiz', ['Ana', 'María', 'Ruiz']],
    ['', []],
    ['   ', []]
  ])('%j → %j', (text, expected) => {
    expect(splitWords({ text })).toEqual(expected);
  });
});

describe('splitListCell (separadores | ; , o espacio)', () => {
  it.each([
    ['4|8|12', ['4', '8', '12']],
    ['12;4 8|4', ['12', '4', '8', '4']],
    ['4, 8', ['4', '8']],
    ['', []]
  ])('%j → %j', (text, expected) => {
    expect(splitListCell({ text })).toEqual(expected);
  });
});

describe('keepLowercaseAlphanumeric (spec-06 E1b: extensión de documento)', () => {
  it.each([
    ['jp-g', 'jpg'],
    ['tar.gz', 'targz'],
    ['mp4', 'mp4'],
    ['PDF', ''],
    ['pdf ', 'pdf'],
    ['@@', ''],
    ['ñandú', 'and'],
    ['', '']
  ])('%j → %j', (text, expected) => {
    expect(keepLowercaseAlphanumeric({ text })).toBe(expected);
  });
});
