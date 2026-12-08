// Tests de mappers/incomingText.mapper.ts (spec-02 Fase 2): señales del texto de un mensaje entrante.
// Esperados desde las reglas del inventario (docs/onboarding/spec-02-inventario.md §2, P8) y de la Fase 1c
// (spec-02-procesar-mensaje-entrante.md: "regresar" solo como orden). Funciones puras. spec-08: los casos de baja y
// suscripción salieron con la suscripción (decisión de WD 2026-12-03).
// spec-03b: las normalizaciones (toCompactText / toExitCandidate, que aceptan texto crudo) viven en utils/normalize.ts
// y sus casos están en normalize.test.ts; aquí se usan solo para armar la entrada como lo hace la escalera.
import { describe, it, expect } from 'vitest';
import {
  isResumeCommand,
  isReturnToMenuCommand,
  isSoloPrefixText,
  isTakenByEarlierRule,
  matchCampaignKeyword,
  readTextSignals,
  toTextForms
} from '../mappers/incomingText.mapper';
import type { TextInput } from '../types/text.types';
import type { IncomingTextSignals } from '../types/incomingMessage.types';
import type { IncomingContent } from '../types/whatsapp.types';
import { toCompactText, toExitCandidate } from '../utils/normalize';
import type { TestContentInput } from './helpers/incomingMessage.types';
import { SEEDED_CAMPAIGN_CATALOG } from './helpers/incomingMessageMocks';

/** Contenido de un mensaje con ese texto; `overrides` para botones. */
function contentOf(input: TestContentInput): IncomingContent {
  return {
    type: 'text', text: input.text, interactiveBtnId: undefined, interactiveBtnTitle: undefined, mimeType: undefined, caption: undefined,
    ...input.overrides
  };
}

/** Señales de un mensaje de texto simple, contra el catálogo sembrado (spec-06: el catálogo entra por parámetro). */
function signalsOf(input: TextInput): IncomingTextSignals {
  return readTextSignals({ content: contentOf(input), campaignCatalog: SEEDED_CAMPAIGN_CATALOG });
}

describe('isReturnToMenuCommand (Fase 1c, E17)', () => {
  it.each([
    '0', 'regresa', 'regresar', 'regreso', 'regresame', 'regresaralmenu', 'regresarinicio', 'regresaralinicio', 'regresomenu',
    // Fase 2b: la compactación junta letras repetidas ("regresa al" → "regresal") y "a" suelta ("regresar a menú").
    'regresalmenu', 'regresalinicio', 'regresaramenu'
  ])('exitCandidate %j → es orden de volver al menú', (exitCandidate) => {
    expect(isReturnToMenuCommand({ text: exitCandidate })).toBe(true);
  });

  it.each(['meregresaronelpago', 'regresaron', 'regresarmenuya', '10', 'menu', ''])(
    'exitCandidate %j → no es orden de volver al menú',
    (exitCandidate) => {
      expect(isReturnToMenuCommand({ text: exitCandidate })).toBe(false);
    }
  );

  it.each([
    ['regresar al menú', true], ['Regrésame', true], ['REGRESAR', true], ['0', true], ['me regresaron el pago', false],
    ['regresa al menú', true], ['Regresa al inicio', true], ['regresar a menú', true]
  ])(
    'texto %j → %s',
    (text, expected) => {
      expect(isReturnToMenuCommand({ text: toExitCandidate({ text }) })).toBe(expected);
    }
  );
});

describe('readTextSignals · candidatos', () => {
  // spec-08 (cambio declarado, EN ROJO hasta el paso del Implementador): las señales de suscripción y baja salen.
  // spec-13 (corrección aprobada por WD 2026-12-07, "si a las dos"): sale la señal `acceptedPrivacy`, que nadie leía.
  it('"Menú": candidatos sin acento, sin palabra de campaña (y sin señales de suscripción, spec-08, ni de privacidad, spec-13)', () => {
    expect(signalsOf({ text: 'Menú' })).toStrictEqual({
      menuCandidate: 'menu', menuCandidateCompact: 'menu', exitCandidate: 'menu', campaignKeyword: null
    });
  });

  it('el compacto solo quita lo que no es [a-z0-9]; exitCandidate además cambia letras y repeticiones', () => {
    const signals = signalsOf({ text: 'Vaaa ZZ!' });
    expect(signals.menuCandidate).toBe('vaaa zz!');
    expect(signals.menuCandidateCompact).toBe('vaaazz');
    expect(signals.exitCandidate).toBe('bas');
  });
});

// spec-03 tarea 0: el mensaje COMPLETO compactado (minúsculas, sin acentos, solo letras/números) contra el catálogo;
// devuelve la palabra del catálogo (MAYÚSCULAS). Frases que solo la contienen no cuentan.
describe('matchCampaignKeyword (spec-03)', () => {
  it.each([
    ['SURTIR', 'SURTIR'], ['Surtir', 'SURTIR'], ['SURTIR!', 'SURTIR'], ['surtír', 'SURTIR'],
    [' aplicar ', 'APLICAR'], ['Aplicar.', 'APLICAR'], ['¡APLICAR!', 'APLICAR'],
    ['ASESOR', 'ASESOR'], ['asesór', 'ASESOR'], ['Asesor?', 'ASESOR'],
    ['APLICO', 'APLICO'], ['Aplico', 'APLICO'], ['aplicó!', 'APLICO']
  ])('%j → %j', (text, expected) => {
    expect(matchCampaignKeyword({ compactText: toCompactText({ text }), catalog: SEEDED_CAMPAIGN_CATALOG })).toBe(expected);
  });

  it.each([
    'quiero hablar con un asesor', 'aplicar credito', 'quiero aplicar a un crédito', 'retomar', 'informacion', 'Información', 'hola', '',
    // spec-13 (WD 2026-12-07): "como aplicar" / "¿cómo aplico?" nunca cuentan como APLICAR / APLICO (frase exacta, no "contiene").
    'como aplicar', '¿cómo aplico?',
    // spec-13: el mensaje que prellena el anuncio no coincide con ninguna palabra del catálogo sembrado.
    '¡Hola! Quiero APLICAR para un Crédito TandaYa'
  ])(
    '%j → null (no es el mensaje exacto de una palabra de campaña)',
    (text) => {
      expect(matchCampaignKeyword({ compactText: toCompactText({ text }), catalog: SEEDED_CAMPAIGN_CATALOG })).toBeNull();
    }
  );

  it('el catálogo entra por parámetro (tarea 0b): solo reconoce lo que trae ese catálogo', () => {
    expect(matchCampaignKeyword({ compactText: 'promo', catalog: ['PROMO'] })).toBe('PROMO');
    expect(matchCampaignKeyword({ compactText: 'surtir', catalog: ['PROMO'] })).toBeNull();
    expect(matchCampaignKeyword({ compactText: 'surtir', catalog: [] })).toBeNull();
  });

  // spec-13 (WD 2026-12-07): con la llave de una frase en el catálogo, coincide solo el mensaje completo.
  it.each([
    ['¡Hola! Quiero APLICAR para un Crédito TandaYa', 'HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA'],
    ['hola quiero aplicar para un credito tandaya', 'HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA'],
    ['¿cómo aplico?', null],
    ['como aplicar', null],
    ['Buenas, ¡Hola! Quiero APLICAR para un Crédito TandaYa', null]
  ])('frase en el catálogo: %j → %j', (text, expected) => {
    const catalog = [...SEEDED_CAMPAIGN_CATALOG, 'HOLAQUIEROAPLICARPARAUNCREDITOTANDAYA'];
    expect(matchCampaignKeyword({ compactText: toCompactText({ text }), catalog })).toBe(expected);
  });

  it('readTextSignals llena campaignKeyword con el catálogo de campaña', () => {
    expect(signalsOf({ text: 'Surtir!' }).campaignKeyword).toBe('SURTIR');
    expect(signalsOf({ text: 'quiero hablar con un asesor' }).campaignKeyword).toBeNull();
  });
});

// spec-13: piezas que la escalera ya usaba en línea (E16, E26) y que ahora comparte con el alta de frases de campaña.
describe('isResumeCommand (E16: "retomar" en cualquier parte, forma exitCandidate)', () => {
  it.each([
    ['retomar', true], ['quiero retomar', true], ['Retomar mi solicitud', true], ['retoma', false], ['hola', false]
  ])('%j → %j', (text, expected) => {
    expect(isResumeCommand({ text: toExitCandidate({ text }) })).toBe(expected);
  });
});

describe('isSoloPrefixText (E26: empieza con "solo" y es más largo que "solo" sola)', () => {
  it.each([
    ['solo informes', true], ['Solo quiero saber', true], ['solo', false], ['soloquiero', false], ['consolo', false]
  ])('%j → %j', (text, expected) => {
    expect(isSoloPrefixText({ text: text.toLowerCase() })).toBe(expected);
  });
});

describe('toTextForms · las formas con que la escalera compara el texto', () => {
  // menuCandidate = stripAccents (utils/normalize.ts: minúsculas, sin acentos, conserva signos y espacios internos).
  it('"¡Hola! Quiero  Crédito" → menuCandidate en minúsculas sin acentos, compacto y forma de salida', () => {
    const forms = toTextForms({ text: '¡Hola! Quiero  Crédito' });
    expect(forms.menuCandidate).toBe('¡hola! quiero  credito');
    expect(forms.menuCandidateCompact).toBe('holaquierocredito');
    expect(forms).toStrictEqual({ ...forms, exitCandidate: toExitCandidate({ text: forms.menuCandidate }) });
  });
});

// spec-13 P2 (aprobado por WD 2026-12-07): una frase así la atendería antes otra regla del bot (E11, E15, E16, E17, E25,
// E26), así que no puede ser de campaña.
describe('isTakenByEarlierRule', () => {
  it.each([
    ['renovar', 'E11 renovar'],
    ['Quiero ser cliente', 'E15 cliente'],
    ['quiero retomar', 'E16 retomar'],
    ['Regresar al menú', 'E17 regresar al menú'],
    ['0', 'E17 atajo 0'],
    ['12345', 'E25 solo números'],
    ['Solo informes', 'E26 "solo…"']
  ])('%j (%s) → true', (text) => {
    expect(isTakenByEarlierRule({ text })).toBe(true);
  });

  it.each(['¡Hola! Quiero APLICAR para un Crédito TandaYa', 'SURTIR YA', 'no soy cliente aún', 'renovar mi crédito', 'promo 2026'])(
    '%j → false (ninguna regla anterior la toma)',
    (text) => {
      expect(isTakenByEarlierRule({ text })).toBe(false);
    }
  );
});
