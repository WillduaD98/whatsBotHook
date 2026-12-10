// Prospectos cerrados por el bot que vuelven a escribir (spec-43 Parte B, puro): el texto de su cierre, qué cuenta como
// conversación de cliente, si sus medios se guardan, y el filtro del tope de 24 h (utils/claimWindow). Esperados desde
// el spec (Parte B 2 y 3, "Precisión de WD", "Decisiones con el inventario de Tests" y los textos aprobados que ya
// existen; SIN_NEGOCIO = outcome SALIO_VOY_A_EMPEZAR, confirmado por el Arquitecto):
// - cada outcome cerrado por el bot → el texto con que se cerró; NO_ACEPTO_AVISO con un medio → su texto propio;
// - los demás outcomes (en curso, por confirmar, con una persona, bloqueado) → ningún texto de cierre;
// - medios: sin prospecto se guardan; de un cerrado por el bot, no; en curso sin el aviso aceptado, no; con él, sí;
// - el tope: la fecha nunca se puso o ya pasaron las 24 h (o justo 24 h).
import { describe, expect, it } from 'vitest';
import { closedReplyTextOf, isClientConversation, mediaStorageAllowed } from '../mappers/closedProspect.mapper.js';
import { claimableSinceFilter } from '../utils/claimWindow.js';

const NO_COVERAGE = 'Gracias por escribirnos. 🙏 Por ahora no tenemos cobertura en tu zona.';
const NO_COVERAGE_ZONE = 'Gracias por escribirnos. 🙏 Por ahora no llegamos hasta la zona de tu negocio.';
const FEW_OPEN_DAYS =
  'Gracias por tu interés 🙌. Por ahora nuestros créditos son para negocios que abren al menos de lunes a viernes. ' +
  'Si más adelante tu negocio abre más días, escríbenos y con gusto te atendemos.';
const PRIVACY_REJECTED = 'Sin tu autorización no podemos continuar. Si cambias de opinión, escríbenos.';
const PRIVACY_REJECTED_MEDIA =
  'Por favor no nos mandes fotos ni documentos 🙏. Sin tu autorización del aviso de privacidad no podemos hacer tu ' +
  'proceso, por eso no los guardamos. Si cambias de opinión, escribe *Solicitud*.';
const NOT_YET_IN_BUSINESS = 'Solo atendemos negocios con local establecido. una disculpa :(.';
// spec-44: el texto aprobado por WD para "No cumplió condiciones" (el mismo del aviso del panel).
const NOT_ELIGIBLE =
  'Gracias por tu interés en Tanda Ya! 🙏 Revisamos tu solicitud y por el momento no podemos ofrecerte un crédito. ' +
  'Si más adelante cambia la situación de tu negocio, escríbenos y con gusto la revisamos de nuevo.';

describe('closedReplyTextOf · el texto con que se cerró', () => {
  it.each([
    { outcome: 'SIN_COBERTURA_ESTADO', sentMedia: false, text: NO_COVERAGE },
    { outcome: 'SIN_COBERTURA_CIUDAD', sentMedia: true, text: NO_COVERAGE },
    { outcome: 'SIN_COBERTURA_ZONA', sentMedia: false, text: NO_COVERAGE_ZONE },
    { outcome: 'ABRE_POCOS_DIAS', sentMedia: true, text: FEW_OPEN_DAYS },
    { outcome: 'SALIO_VOY_A_EMPEZAR', sentMedia: false, text: NOT_YET_IN_BUSINESS },
    { outcome: 'NO_ACEPTO_AVISO', sentMedia: false, text: PRIVACY_REJECTED },
    { outcome: 'NO_ACEPTO_AVISO', sentMedia: true, text: PRIVACY_REJECTED_MEDIA },
    { outcome: 'NO_CUMPLE_CONDICIONES', sentMedia: false, text: NOT_ELIGIBLE },
    { outcome: 'NO_CUMPLE_CONDICIONES', sentMedia: true, text: NOT_ELIGIBLE }
  ] as const)('$outcome (medio: $sentMedia) → su texto', ({ outcome, sentMedia, text }) => {
    expect(closedReplyTextOf({ outcome, sentMedia })).toBe(text);
  });

  it.each(['EN_CURSO', 'POR_CONFIRMAR', 'CITA_CONFIRMADA', 'PASO_A_PERSONA', 'BLOQUEADO'] as const)('%s → ningún texto de cierre (null)', (outcome) => {
    expect(closedReplyTextOf({ outcome, sentMedia: true })).toBeNull();
  });
});

describe('isClientConversation · lo que se ve de un cliente en su conversación', () => {
  it.each([
    { stage: 'start', clienteVerificado: true, expected: true },
    { stage: 'CLIENTE:MENU', clienteVerificado: false, expected: true },
    { stage: 'RENOVACION:MONTO', clienteVerificado: false, expected: true },
    { stage: 'start', clienteVerificado: false, expected: false },
    { stage: 'FAQ_MENU', clienteVerificado: false, expected: false }
  ])('stage $stage, verificado $clienteVerificado → $expected', ({ stage, clienteVerificado, expected }) => {
    expect(isClientConversation({ stage, clienteVerificado })).toBe(expected);
  });
});

describe('mediaStorageAllowed · si los medios de quien no es cliente se guardan', () => {
  it.each([
    { label: 'sin prospecto', prospect: null, expected: true },
    { label: 'cerrado por el bot (NO_ACEPTO_AVISO)', prospect: { outcome: 'NO_ACEPTO_AVISO' as const }, expected: false },
    { label: 'cerrado por el bot (ABRE_POCOS_DIAS)', prospect: { outcome: 'ABRE_POCOS_DIAS' as const }, expected: false },
    { label: 'cerrado por el panel (NO_CUMPLE_CONDICIONES, spec-44)', prospect: { outcome: 'NO_CUMPLE_CONDICIONES' as const }, expected: false },
    { label: 'en curso sin el aviso aceptado', prospect: { outcome: 'EN_CURSO' as const }, expected: false },
    { label: 'en curso con el aviso aceptado', prospect: { outcome: 'EN_CURSO' as const, privacyAcceptedAt: new Date('2026-12-01T10:00:00.000Z') }, expected: true },
    { label: 'por confirmar', prospect: { outcome: 'POR_CONFIRMAR' as const }, expected: true },
    { label: 'con una persona', prospect: { outcome: 'PASO_A_PERSONA' as const }, expected: true }
  ])('$label → $expected', ({ prospect, expected }) => {
    expect(mediaStorageAllowed({ prospect })).toBe(expected);
  });
});

describe('claimableSinceFilter · el tope de 24 h', () => {
  it('nunca se puso o hace 24 h o más → el filtro con la fecha límite exacta', () => {
    const now = new Date('2026-12-10T18:00:00.000Z');
    expect(claimableSinceFilter({ field: 'closedReplyAt', now, intervalMs: 24 * 60 * 60 * 1000 })).toStrictEqual({
      $or: [{ closedReplyAt: null }, { closedReplyAt: { $lte: new Date('2026-12-09T18:00:00.000Z') } }]
    });
  });
});
