// Piezas puras y schema del aviso de fotos y del descarte por días (spec-20), sin BD. Esperados desde spec-20:
// - "Propuesta del Arquitecto" (textos aprobados en "Aprobado por WD"): "Recibí {N} de 3 fotos. Te falta {1 foto |
//   2 fotos}.".
// - "Aprobado por WD" y Diseño A: se descartan "Solo fines de semana" y "Ninguna de estas"; siguen los otros 4.
// - Diseño B e "Inventario: decisiones" (1): Prospect guarda `lastPhotoAt` y `photosNoticeCount`, con el índice
//   `{ step: 1, lastPhotoAt: 1 }` para el barrido.
import { describe, expect, it } from 'vitest';
import { isDisqualifyingOpenDays } from '../mappers/prospect.mapper.js';
import { buildPhotosNoticeText } from '../mappers/prospectApplicationMessages.mapper.js';
import { Prospect } from '../models/Prospect.js';

describe('buildPhotosNoticeText · el aviso del barrido', () => {
  it.each([
    [1, 'Recibí 1 de 3 fotos. Te falta 2 fotos.'],
    [2, 'Recibí 2 de 3 fotos. Te falta 1 foto.']
  ])('%j foto(s) → %j', (received, text) => {
    expect(buildPhotosNoticeText({ received })).toBe(text);
  });
});

describe('isDisqualifyingOpenDays · abre pocos días', () => {
  it.each(['SOLO_FINES_DE_SEMANA', 'NINGUNA'] as const)('%s → se descarta', (openDays) => {
    expect(isDisqualifyingOpenDays({ openDays })).toBe(true);
  });

  // OTROS_DIAS (legado) no entra: el type solo admite las 6 opciones que se ofrecen.
  it.each(['TODOS_LOS_DIAS', 'LUNES_A_SABADO', 'LUNES_A_VIERNES', 'CASI_TODOS_LOS_DIAS'] as const)('%s → sigue', (openDays) => {
    expect(isDisqualifyingOpenDays({ openDays })).toBe(false);
  });
});

describe('Prospect · campos e índice del aviso de fotos', () => {
  const { schema } = Prospect;

  it('lastPhotoAt (fecha) y photosNoticeCount (número), sin valor por defecto', () => {
    expect([schema.path('lastPhotoAt').instance, schema.path('photosNoticeCount').instance]).toStrictEqual(['Date', 'Number']);
    // spec-20 "Precisiones" (línea 122): sin default, faltan hasta que se escriben ("ausente o null").
    expect([schema.path('lastPhotoAt').options.default, schema.path('photosNoticeCount').options.default]).toStrictEqual([undefined, undefined]);
  });

  it('índice { step, lastPhotoAt } para el barrido', () => {
    expect(schema.indexes().map(([keys]) => keys)).toContainEqual({ step: 1, lastPhotoAt: 1 });
  });
});
