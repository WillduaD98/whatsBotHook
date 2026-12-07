// faq.mapper (spec-12 ronda 5f-2): piezas puras del menú de preguntas frecuentes. Reglas (spec-02-inventario E14 y el
// menú fijado en faq.flow.test): el menú tiene dos páginas, cada una con su stage FAQ_MENU:<página>; los 4 botones de
// tema responden su intención y los de página ("Más ➜", "⬅ Atrás") u otros botones no son tema.
import { describe, expect, it } from 'vitest';
import { faqMenuStage, faqTopicIntent } from '../mappers/faq.mapper.js';

describe('faqMenuStage', () => {
  it.each([
    { page: 1 as const, stage: 'FAQ_MENU:1' },
    { page: 2 as const, stage: 'FAQ_MENU:2' }
  ])('página $page → $stage', ({ page, stage }) => {
    expect(faqMenuStage({ page })).toBe(stage);
  });
});

describe('faqTopicIntent', () => {
  it.each([
    { interactiveBtnId: 'FAQ_REQ', intent: 'REQUISITOS' },
    { interactiveBtnId: 'FAQ_MONTOS', intent: 'MONTOS_PLAZOS' },
    { interactiveBtnId: 'FAQ_FUNC', intent: 'EXPLICACION' },
    { interactiveBtnId: 'FAQ_QUIEN', intent: 'CONFIANZA' }
  ])('$interactiveBtnId → $intent', ({ interactiveBtnId, intent }) => {
    expect(faqTopicIntent({ interactiveBtnId })).toBe(intent);
  });

  it.each(['FAQ_MAS', 'FAQ_ATRAS', 'NAV_MENU', 'NAV_FAQ', 'faq_req', ''])('%j no es un tema → null', (interactiveBtnId) => {
    expect(faqTopicIntent({ interactiveBtnId })).toBeNull();
  });

  it('sin botón (un texto) → null', () => {
    expect(faqTopicIntent({ interactiveBtnId: undefined })).toBeNull();
  });
});
