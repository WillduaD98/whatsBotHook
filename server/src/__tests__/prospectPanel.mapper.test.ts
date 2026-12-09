// Tests puros de los campos de la solicitud que comparten "Solicitudes por confirmar" (GET /api/prospects) y la ficha
// del embudo (spec-31): `toProspectApplicationFields` (mappers/prospectPanel.mapper.ts), sin BD. Esperados desde
// spec-31 ("en la misma forma que ya manda GET /api/prospects") y spec-12 (minimización, §18): el id en texto, el
// nombre completo o null, las marcas tal cual, cada archivo solo con `mediaUrl` y `kind` (nunca su huella), el
// comprobante o null, y la hora del último mensaje del cliente en ISO o null.
import { Types } from 'mongoose';
import { describe, expect, it } from 'vitest';
import { toProspectApplicationFields } from '../mappers/prospectPanel.mapper.js';
import type { ProspectApplicationFieldsInput } from '../types/prospectPanel.types.js';

const APPLICATION_ID = '64b7f0c2a1b2c3d4e5f63101';

describe('toProspectApplicationFields · la solicitud como sale al panel', () => {
  it('solicitud completa → id en texto, nombre, marcas, archivos sin huella y la hora en ISO', () => {
    const prospect: ProspectApplicationFieldsInput['prospect'] = {
      _id: new Types.ObjectId(APPLICATION_ID),
      fullName: 'María López Hernández',
      flags: ['FOTO_REPETIDA'],
      businessPhotos: [
        { mediaUrl: '/uploads/fachada.jpg', hash: 'hash-fachada', kind: 'jpeg' },
        { mediaUrl: '/uploads/adentro.png', hash: 'hash-adentro', kind: 'png' }
      ],
      addressProof: { mediaUrl: '/uploads/comprobante.pdf', kind: 'pdf' }
    };
    expect(toProspectApplicationFields({ prospect, lastUserInteractionAt: new Date('2026-12-09T15:30:00.000Z') })).toStrictEqual({
      id: APPLICATION_ID,
      fullName: 'María López Hernández',
      flags: ['FOTO_REPETIDA'],
      businessPhotos: [{ mediaUrl: '/uploads/fachada.jpg', kind: 'jpeg' }, { mediaUrl: '/uploads/adentro.png', kind: 'png' }],
      addressProof: { mediaUrl: '/uploads/comprobante.pdf', kind: 'pdf' },
      lastUserInteractionAt: '2026-12-09T15:30:00.000Z'
    });
  });

  it.each([
    { label: 'null', lastUserInteractionAt: null },
    { label: 'undefined (nunca escribió)', lastUserInteractionAt: undefined }
  ])('sin nombre, fotos ni comprobante, y hora $label → null, [] y null', ({ lastUserInteractionAt }) => {
    const prospect = { _id: new Types.ObjectId(APPLICATION_ID), flags: [], businessPhotos: [] };
    expect(toProspectApplicationFields({ prospect, lastUserInteractionAt })).toStrictEqual({
      id: APPLICATION_ID, fullName: null, flags: [], businessPhotos: [], addressProof: null, lastUserInteractionAt: null
    });
  });
});
