// Tests de mappers/incomingText.mapper.ts (spec-02 Fase 2): señales del texto de un mensaje entrante.
// Esperados desde las reglas del inventario (docs/onboarding/spec-02-inventario.md §2, P8) y de la Fase 1c
// (spec-02-procesar-mensaje-entrante.md: "regresar" solo como orden). Funciones puras. spec-08: los casos de baja y
// suscripción salieron con la suscripción (decisión de WD 2026-12-03).
// spec-03b: las normalizaciones (toCompactText / toExitCandidate, que aceptan texto crudo) viven en utils/normalize.ts
// y sus casos están en normalize.test.ts; aquí se usan solo para armar la entrada como lo hace la escalera.
import { describe, it, expect } from 'vitest';
import {
  isReturnToMenuCommand,
  matchCampaignKeyword,
  readTextSignals
} from '../mappers/incomingText.mapper';
import type { TextInput } from '../shared/text.types';
import type { IncomingContent, IncomingTextSignals } from '../types/incomingMessage.types';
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
  it('"Menú": candidatos sin acento, sin privacidad ni palabra de campaña (y sin señales de suscripción, spec-08)', () => {
    expect(signalsOf({ text: 'Menú' })).toStrictEqual({
      menuCandidate: 'menu', menuCandidateCompact: 'menu', exitCandidate: 'menu', acceptedPrivacy: false, campaignKeyword: null
    });
  });

  it('el compacto solo quita lo que no es [a-z0-9]; exitCandidate además cambia letras y repeticiones', () => {
    const signals = signalsOf({ text: 'Vaaa ZZ!' });
    expect(signals.menuCandidate).toBe('vaaa zz!');
    expect(signals.menuCandidateCompact).toBe('vaaazz');
    expect(signals.exitCandidate).toBe('bas');
  });
});

describe('readTextSignals · aviso de privacidad (P8)', () => {
  it('botón del bot PV_ACEPTO → aceptó', () => {
    const content = contentOf({ text: 'Acepto', overrides: { type: 'interactive', interactiveBtnId: 'PV_ACEPTO', interactiveBtnTitle: 'Acepto' } });
    expect(readTextSignals({ content, campaignCatalog: SEEDED_CAMPAIGN_CATALOG }).acceptedPrivacy).toBe(true);
  });

  it('botón de plantilla con PV_ACEPTO → no cuenta (solo interactive)', () => {
    const content = contentOf({ text: 'PV_ACEPTO', overrides: { type: 'button', interactiveBtnId: 'PV_ACEPTO' } });
    expect(readTextSignals({ content, campaignCatalog: SEEDED_CAMPAIGN_CATALOG }).acceptedPrivacy).toBe(false);
  });

  it('otro botón o texto "PV_ACEPTO" → no aceptó', () => {
    const navButton = contentOf({ text: 'Menú', overrides: { type: 'interactive', interactiveBtnId: 'NAV_MENU' } });
    expect(readTextSignals({ content: navButton, campaignCatalog: SEEDED_CAMPAIGN_CATALOG }).acceptedPrivacy).toBe(false);
    expect(signalsOf({ text: 'PV_ACEPTO' }).acceptedPrivacy).toBe(false);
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

  it.each(['quiero hablar con un asesor', 'aplicar credito', 'quiero aplicar a un crédito', 'retomar', 'informacion', 'Información', 'hola', ''])(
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

  it('readTextSignals llena campaignKeyword con el catálogo de campaña', () => {
    expect(signalsOf({ text: 'Surtir!' }).campaignKeyword).toBe('SURTIR');
    expect(signalsOf({ text: 'quiero hablar con un asesor' }).campaignKeyword).toBeNull();
  });
});
