// Flujo de prospectos, parte 2 (spec-12 "Recorrido del bot"), segunda mitad: D1 nombre completo → D2 comprobante de
// domicilio → C1 (o C1-finde en día no hábil). Reglas que se fijan:
// - D1: texto libre con tope 120 (WD), recortado en silencio; vacío u otra cosa → se repite la pregunta.
// - D2: imagen o PDF por su firma real (no por lo que diga el archivo); otra cosa → D2-otra-cosa. Válido → POR_CONFIRMAR
//   con la fecha en que se mandó y C1 con el primer nombre; en sábado, domingo o festivo de México → C1-finde con el
//   próximo día hábil (texto aprobado por WD). Si otro mensaje ganó la escritura, no se manda nada.
// Las escrituras se revisan con el filtro y el update literales que declaró el Implementador (IMPL LISTO spec-12).
import { describe, expect, it } from 'vitest';
import { MAX_PROSPECT_FULL_NAME_LENGTH } from '../shared/limits.constants.js';
import { C1_MARIA, c1NonWorkingDayFor, D1_FULL_NAME, D2_ADDRESS_PROOF, D2_RETRY } from './helpers/prospectExpectedMessages.js';
import { PDF_URL, PROOF_URL, PROSPECT_FILES, TEXT_URL } from './helpers/prospectFiles.js';
import {
  expectAdvanced,
  expectNoWrite,
  givenFiles,
  givenNow,
  givenProspect,
  givenWriteReturns,
  sendMedia,
  sentInOrder,
  typeText
} from './helpers/prospectFlowHarness.js';
import { AT_ADDRESS_PROOF, AT_FULL_NAME, AWAITING_VISIT } from './helpers/prospectSeeds.js';

describe('D1 · nombre completo', () => {
  it('"  María López Hernández " → lo guarda sin espacios a las orillas y manda D2', async () => {
    givenProspect({ prospect: AT_FULL_NAME });
    givenWriteReturns({ prospect: AT_ADDRESS_PROOF });
    await typeText({ text: '  María López Hernández ' });
    expectAdvanced({ from: 'FULL_NAME', to: 'ADDRESS_PROOF', set: { fullName: 'María López Hernández' } });
    expect(sentInOrder()).toStrictEqual([D2_ADDRESS_PROOF]);
  });

  it('justo en el tope (120) se guarda igual; uno más se recorta a 120 en silencio', async () => {
    givenProspect({ prospect: AT_FULL_NAME });
    givenWriteReturns({ prospect: AT_ADDRESS_PROOF });
    await typeText({ text: `${'n'.repeat(MAX_PROSPECT_FULL_NAME_LENGTH)}X` });
    expectAdvanced({ from: 'FULL_NAME', to: 'ADDRESS_PROOF', set: { fullName: 'n'.repeat(120) } });
  });

  it.each([
    { label: 'solo espacios', send: () => typeText({ text: '  ' }) },
    { label: 'un documento', send: () => sendMedia({ type: 'document', mediaUrl: PDF_URL }) }
  ])('$label → se repite D1 y no se escribe', async ({ send }) => {
    givenProspect({ prospect: AT_FULL_NAME });
    await send();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([D1_FULL_NAME]);
  });
});

describe('D2 · comprobante de domicilio y C1', () => {
  it('imagen PNG en día hábil → POR_CONFIRMAR con la fecha en que se mandó y C1 con el primer nombre', async () => {
    givenNow({ iso: '2026-12-04T18:00:00.000Z' });
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    givenWriteReturns({ prospect: AWAITING_VISIT });
    const result = await sendMedia({ type: 'image', mediaUrl: PROOF_URL });
    expect(result).toStrictEqual({ handled: true });
    expectAdvanced({
      from: 'ADDRESS_PROOF',
      to: 'AWAITING_VISIT',
      set: { addressProof: { mediaUrl: PROOF_URL, kind: 'png' }, outcome: 'POR_CONFIRMAR', submittedAt: new Date('2026-12-04T18:00:00.000Z') }
    });
    expect(sentInOrder()).toStrictEqual([C1_MARIA]);
  });

  it('el saludo usa el primer nombre: "Ana María López" → "¡Gracias, Ana!" (spec-12 decisiones de WD punto 4)', async () => {
    givenNow({ iso: '2026-12-04T18:00:00.000Z' });
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: { ...AT_ADDRESS_PROOF, fullName: 'Ana María López' } });
    givenWriteReturns({ prospect: { ...AWAITING_VISIT, fullName: 'Ana María López' } });
    await sendMedia({ type: 'image', mediaUrl: PROOF_URL });
    expect(sentInOrder()).toStrictEqual([
      { kind: 'text', text: '✅ ¡Gracias, Ana! Recibimos tu solicitud. La revisamos y te confirmamos tu visita por aquí.' }
    ]);
  });

  it('documento PDF (por su firma) → también vale como comprobante', async () => {
    givenNow({ iso: '2026-12-04T18:00:00.000Z' });
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    givenWriteReturns({ prospect: AWAITING_VISIT });
    await sendMedia({ type: 'document', mediaUrl: PDF_URL });
    expectAdvanced({
      from: 'ADDRESS_PROOF',
      to: 'AWAITING_VISIT',
      set: { addressProof: { mediaUrl: PDF_URL, kind: 'pdf' }, outcome: 'POR_CONFIRMAR', submittedAt: new Date('2026-12-04T18:00:00.000Z') }
    });
    expect(sentInOrder()).toStrictEqual([C1_MARIA]);
  });

  it.each([
    { label: 'texto', send: () => typeText({ text: 'luego lo mando' }) },
    { label: 'un documento que por su firma es texto', send: () => sendMedia({ type: 'document', mediaUrl: TEXT_URL }) },
    { label: 'un archivo que ya no se pudo leer', send: () => sendMedia({ type: 'image', mediaUrl: '/uploads/borrada.jpg' }) }
  ])('$label → D2-otra-cosa y no avanza', async ({ send }) => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    await send();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([D2_RETRY]);
  });

  it('otro mensaje ya movió el paso (la escritura no encuentra ADDRESS_PROOF) → no se manda C1 otra vez', async () => {
    givenNow({ iso: '2026-12-04T18:00:00.000Z' });
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    givenWriteReturns({ prospect: null });
    await sendMedia({ type: 'image', mediaUrl: PROOF_URL });
    expect(sentInOrder()).toStrictEqual([]);
  });

  it('el viernes a las 23:59 en México (en UTC ya es sábado) sigue siendo día hábil → C1 normal', async () => {
    givenNow({ iso: '2026-12-05T05:59:00.000Z' });
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    givenWriteReturns({ prospect: AWAITING_VISIT });
    await sendMedia({ type: 'image', mediaUrl: PROOF_URL });
    expect(sentInOrder()).toStrictEqual([C1_MARIA]);
  });

  // Arquitecto (C1-finde aprobado por WD): termina en sábado, en festivo entre semana, en viernes festivo y en fin de
  // semana antes de un lunes festivo (→ martes, con fechas reales del calendario).
  it.each([
    { label: 'sábado 00:00 en México', now: '2026-12-05T06:00:00.000Z', next: 'lunes 7 de diciembre' },
    { label: 'domingo', now: '2026-12-06T18:00:00.000Z', next: 'lunes 7 de diciembre' },
    { label: 'tercer lunes de noviembre (festivo entre semana)', now: '2026-11-16T18:00:00.000Z', next: 'martes 17 de noviembre' },
    { label: 'Navidad en viernes', now: '2026-12-25T18:00:00.000Z', next: 'lunes 28 de diciembre' },
    { label: 'Viernes Santo', now: '2026-04-03T18:00:00.000Z', next: 'lunes 6 de abril' },
    { label: 'sábado antes del lunes de Revolución', now: '2026-11-14T18:00:00.000Z', next: 'martes 17 de noviembre' },
    { label: 'domingo antes del lunes de Revolución', now: '2026-11-15T18:00:00.000Z', next: 'martes 17 de noviembre' },
    { label: 'sábado antes del lunes de Constitución', now: '2026-01-31T18:00:00.000Z', next: 'martes 3 de febrero' },
    { label: 'sábado antes del lunes de Natalicio de Juárez', now: '2026-03-14T18:00:00.000Z', next: 'martes 17 de marzo' }
  ])('termina en $label → C1-finde con "$next"', async ({ now, next }) => {
    givenNow({ iso: now });
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_ADDRESS_PROOF });
    givenWriteReturns({ prospect: AWAITING_VISIT });
    await sendMedia({ type: 'image', mediaUrl: PROOF_URL });
    expect(sentInOrder()).toStrictEqual([c1NonWorkingDayFor({ nextBusinessDay: next })]);
  });
});
