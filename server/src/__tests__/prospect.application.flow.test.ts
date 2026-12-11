// Flujo de prospectos, parte 2 (spec-12 "Recorrido del bot"), primera mitad: N1 qué vende → N2 días que abre → F1 las
// 3 fotos. Reglas que se fijan:
// - N1: texto libre con tope 300 (WD), recortado en silencio; vacío u otra cosa → se repite la pregunta.
// - N2: lista "Elegir días"; texto u opción que no es de la lista → "Elige una opción…" y la lista otra vez.
// - F1: cada imagen suma 1 con una escritura condicional (tope 3, sin repetir huella); no se responde a cada foto; con
//   la 3ª → D1. Texto u otra cosa antes de completar → F-faltan con el conteo real. La misma foto dos veces en la
//   misma solicitud no cuenta (silencio). Una 4ª foto se ignora. La misma imagen en OTRA solicitud → marca
//   FOTO_REPETIDA (no se rechaza). Un archivo que no es imagen de verdad (por su firma) no cuenta.
// spec-20 ("Aprobado por WD", "Diseño técnico", "Inventario", "Precisiones"): N2 con 6 opciones (las que descartan
// están en prospect.openDays.flow.test.ts); cada foto guardada escribe también `lastPhotoAt`; la repetida y el archivo
// que no es imagen (o un documento) se avisan de inmediato; una imagen que no pudimos leer → "Llevamos N de 3" y un
// warn; la 4ª sigue en silencio. El aviso de 1 minuto es del barrido (prospectPhotosSweep).
// Las escrituras se revisan con el filtro y el update literales que declaró el Implementador (IMPL LISTO spec-12). D1,
// D2 y C1 están en prospect.submit.flow.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH } from '../shared/limits.constants.js';
import type { ProspectLean } from '../types/prospect.types.js';
import {
  D1_FULL_NAME,
  F1_PHOTOS,
  N1_BUSINESS_DESCRIPTION,
  N2_OPEN_DAYS,
  PHOTO_NOT_IMAGE,
  PHOTO_REPEATED,
  photosMissingFor,
  USE_BUTTONS
} from './helpers/prospectExpectedMessages.js';
import { COUNTER, FACADE, FACADE_URL, INSIDE, INSIDE_URL, COUNTER_URL, PDF_URL, PROOF_URL, PROSPECT_FILES, TEXT_URL } from './helpers/prospectFiles.js';
import {
  expectAdvanced,
  expectNoWrite,
  givenFiles,
  givenProspect,
  givenWriteReturns,
  sendMedia,
  sentInOrder,
  tapButton,
  typeText
} from './helpers/prospectFlowHarness.js';
import { prospectMocks } from './helpers/prospectFlowMocks.js';
import { AT_BUSINESS_DESCRIPTION, AT_FULL_NAME, AT_OPEN_DAYS, AT_PHOTOS, FACADE_HASH, PROSPECT_WAID } from './helpers/prospectSeeds.js';
import type { PhotoPushedInput } from './helpers/prospectTest.types.js';
import { loggedLinesAt } from './helpers/loggedLines.js';

/** Los warn que dejó el caso (en stderr, espiado en cada caso). */
function warnLines(): object[] {
  return loggedLinesAt({ level: 'warn' });
}

beforeEach(() => {
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
});

afterEach(() => {
  vi.mocked(process.stderr.write).mockRestore();
});

/** En F1 con 1 foto (la fachada). */
const PHOTOS_1: ProspectLean = { ...AT_PHOTOS, businessPhotos: [FACADE] };
/** En F1 con 2 fotos (fachada y adentro). */
const PHOTOS_2: ProspectLean = { ...AT_PHOTOS, businessPhotos: [FACADE, INSIDE] };
/** La escritura de la 3ª foto: todavía en PHOTOS, ya con las 3. */
const PHOTOS_3: ProspectLean = { ...AT_PHOTOS, businessPhotos: [FACADE, INSIDE, COUNTER] };

/** Se intentó guardar la foto con su huella: solo si sigue en F1 y en curso, sin esa huella y con menos de 3 fotos. */
function expectPhotoPushed(input: PhotoPushedInput): void {
  const { photo } = input;
  expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledWith(
    {
      waId: PROSPECT_WAID,
      step: 'PHOTOS',
      outcome: 'EN_CURSO',
      'businessPhotos.hash': { $ne: photo.hash },
      'businessPhotos.2': { $exists: false }
    },
    { $push: { businessPhotos: photo }, $set: { lastPhotoAt: expect.any(Date) } },
    { returnDocument: 'after' }
  );
}

describe('N1 · qué vende', () => {
  it('"Abarrotes y refrescos" → lo guarda y manda N2 (lista "Elegir días")', async () => {
    givenProspect({ prospect: AT_BUSINESS_DESCRIPTION });
    givenWriteReturns({ prospect: AT_OPEN_DAYS });
    const result = await typeText({ text: '  Abarrotes y refrescos  ' });
    expect(result).toStrictEqual({ handled: true });
    expectAdvanced({ from: 'BUSINESS_DESCRIPTION', to: 'OPEN_DAYS', set: { businessDescription: 'Abarrotes y refrescos' } });
    expect(sentInOrder()).toStrictEqual([N2_OPEN_DAYS]);
  });

  it('justo en el tope (300) se guarda igual; uno más se recorta a 300 en silencio', async () => {
    givenProspect({ prospect: AT_BUSINESS_DESCRIPTION });
    givenWriteReturns({ prospect: AT_OPEN_DAYS });
    await typeText({ text: `${'v'.repeat(MAX_PROSPECT_BUSINESS_DESCRIPTION_LENGTH)}X` });
    expectAdvanced({ from: 'BUSINESS_DESCRIPTION', to: 'OPEN_DAYS', set: { businessDescription: 'v'.repeat(300) } });
  });

  it.each([
    { label: 'solo espacios', send: () => typeText({ text: '   ' }) },
    { label: 'una foto', send: () => sendMedia({ type: 'image', mediaUrl: FACADE_URL }) }
  ])('$label → se repite N1 (sin "Elige…") y no se escribe', async ({ send }) => {
    givenProspect({ prospect: AT_BUSINESS_DESCRIPTION });
    await send();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([N1_BUSINESS_DESCRIPTION]);
  });
});

describe('N2 · días que abre', () => {
  it.each([
    { id: 'PRS_DAYS_TODOS_LOS_DIAS', title: 'Todos los días', openDays: 'TODOS_LOS_DIAS' },
    { id: 'PRS_DAYS_LUNES_A_SABADO', title: 'Lunes a sábado', openDays: 'LUNES_A_SABADO' },
    { id: 'PRS_DAYS_LUNES_A_VIERNES', title: 'Lunes a viernes', openDays: 'LUNES_A_VIERNES' },
    { id: 'PRS_DAYS_CASI_TODOS_LOS_DIAS', title: 'Casi todos los días', openDays: 'CASI_TODOS_LOS_DIAS' }
  ] as const)('"$title" → guarda $openDays y manda F1', async ({ id, title, openDays }) => {
    givenProspect({ prospect: AT_OPEN_DAYS });
    givenWriteReturns({ prospect: { ...AT_PHOTOS, openDays } });
    await tapButton({ buttonId: id, title });
    expectAdvanced({ from: 'OPEN_DAYS', to: 'PHOTOS', set: { openDays } });
    expect(sentInOrder()).toStrictEqual([F1_PHOTOS]);
  });

  it.each([
    { label: 'escribe "lunes a sábado"', send: () => typeText({ text: 'lunes a sábado' }) },
    { label: 'un botón de otro paso', send: () => tapButton({ buttonId: 'PRS_TERM_8', title: '8 semanas' }) },
    // spec-20 "Inventario": un toque a "Otros días" de una lista vieja repite la lista nueva.
    { label: '"Otros días" de una lista vieja', send: () => tapButton({ buttonId: 'PRS_DAYS_OTROS_DIAS', title: 'Otros días' }) }
  ])('$label → "Elige una opción…" y N2 otra vez, sin escribir', async ({ send }) => {
    givenProspect({ prospect: AT_OPEN_DAYS });
    await send();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([USE_BUTTONS, N2_OPEN_DAYS]);
  });
});

describe('F1 · las 3 fotos, todas juntas', () => {
  it('ráfaga de 3 fotos distintas → cada una se guarda con su huella, sin respuesta por foto; con la 3ª → D1', async () => {
    givenFiles({ files: PROSPECT_FILES });
    prospectMocks.prospect.foundLean.mockResolvedValueOnce(AT_PHOTOS).mockResolvedValueOnce(PHOTOS_1).mockResolvedValueOnce(PHOTOS_2);
    givenWriteReturns({ prospect: PHOTOS_1 });
    givenWriteReturns({ prospect: PHOTOS_2 });
    givenWriteReturns({ prospect: PHOTOS_3 });
    givenWriteReturns({ prospect: AT_FULL_NAME });

    await sendMedia({ type: 'image', mediaUrl: FACADE_URL });
    await sendMedia({ type: 'image', mediaUrl: INSIDE_URL });
    await sendMedia({ type: 'image', mediaUrl: COUNTER_URL });

    expectPhotoPushed({ photo: FACADE });
    expectPhotoPushed({ photo: INSIDE });
    expectPhotoPushed({ photo: COUNTER });
    expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenLastCalledWith(
      { waId: PROSPECT_WAID, step: 'PHOTOS', outcome: 'EN_CURSO' },
      { $set: { step: 'FULL_NAME' }, $addToSet: { flags: { $each: [] } } },
      { returnDocument: 'after' }
    );
    expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledTimes(4);
    expect(prospectMocks.prospect.exists).toHaveBeenCalledWith({ waId: { $ne: PROSPECT_WAID }, 'businessPhotos.hash': FACADE_HASH });
    expect(prospectMocks.prospect.updateOne).not.toHaveBeenCalled();
    expect(sentInOrder()).toStrictEqual([D1_FULL_NAME]);
  });

  it('PNG o WebP también cuentan como foto (por su firma)', async () => {
    givenFiles({ files: { '/uploads/foto.png': PROSPECT_FILES[PROOF_URL] } });
    givenProspect({ prospect: AT_PHOTOS });
    givenWriteReturns({ prospect: { ...AT_PHOTOS, businessPhotos: [{ mediaUrl: '/uploads/foto.png', hash: 'x', kind: 'png' }] } });
    await sendMedia({ type: 'image', mediaUrl: '/uploads/foto.png' });
    expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ step: 'PHOTOS' }),
      { $push: { businessPhotos: { mediaUrl: '/uploads/foto.png', hash: expect.any(String), kind: 'png' } }, $set: { lastPhotoAt: expect.any(Date) } },
      { returnDocument: 'after' }
    );
    expect(sentInOrder()).toStrictEqual([]);
  });

  it('la misma foto dos veces (A, A) → la segunda no cuenta y se le avisa de inmediato que ya la había mandado', async () => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: PHOTOS_1 });
    // La huella de la fachada ya está: `businessPhotos.hash: { $ne }` no encuentra el documento → null.
    givenWriteReturns({ prospect: null });
    prospectMocks.prospect.exists.mockImplementation((filter: object) => Promise.resolve('businessPhotos.hash' in filter && 'step' in filter ? { _id: 'esta' } : null));
    const result = await sendMedia({ type: 'image', mediaUrl: FACADE_URL });
    expect(result).toStrictEqual({ handled: true });
    expectPhotoPushed({ photo: FACADE });
    expect(prospectMocks.prospect.exists).toHaveBeenCalledWith({ waId: PROSPECT_WAID, step: 'PHOTOS', outcome: 'EN_CURSO', 'businessPhotos.hash': FACADE_HASH });
    expect(prospectMocks.prospect.findOneAndUpdate).toHaveBeenCalledTimes(1);
    expect(prospectMocks.prospect.updateOne).not.toHaveBeenCalled();
    expect(sentInOrder()).toStrictEqual([PHOTO_REPEATED]);
  });

  it('A, A, B y luego escribe → F-faltan con el conteo real: "Llevamos 2 de 3"', async () => {
    givenProspect({ prospect: PHOTOS_2 });
    await typeText({ text: 'ya las mandé' });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([photosMissingFor({ received: 2 })]);
  });

  it.each([
    { label: 'texto sin ninguna foto', prospect: AT_PHOTOS, received: 0, send: () => typeText({ text: 'hola' }) },
    { label: 'texto con 1 foto', prospect: PHOTOS_1, received: 1, send: () => typeText({ text: '¿ya?' }) }
  ])('$label → F-faltan "Llevamos $received de 3", sin escribir', async ({ prospect, received, send }) => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect });
    await send();
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([photosMissingFor({ received })]);
  });

  it('la misma imagen ya está en OTRA solicitud → cuenta igual y se marca FOTO_REPETIDA, sin avisarle al prospecto', async () => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: AT_PHOTOS });
    givenWriteReturns({ prospect: PHOTOS_1 });
    prospectMocks.prospect.exists.mockImplementation(() => Promise.resolve({ _id: 'otra-solicitud' }));
    await sendMedia({ type: 'image', mediaUrl: FACADE_URL });
    expectPhotoPushed({ photo: FACADE });
    expect(prospectMocks.prospect.exists).toHaveBeenCalledWith({ waId: { $ne: PROSPECT_WAID }, 'businessPhotos.hash': FACADE_HASH });
    expect(prospectMocks.prospect.updateOne).toHaveBeenCalledWith({ waId: PROSPECT_WAID }, { $addToSet: { flags: 'FOTO_REPETIDA' } });
    expect(sentInOrder()).toStrictEqual([]);
  });

  it.each([
    { label: 'ya tiene 3 y sigue en F1 (la escritura no la acepta)', prospect: PHOTOS_3, write: true },
    { label: 'ya pasó a D1', prospect: AT_FULL_NAME, write: false }
  ])('una 4ª foto ($label) → se ignora en silencio', async ({ prospect, write }) => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect });
    const result = await sendMedia({ type: 'image', mediaUrl: '/uploads/fachada.jpg' });
    expect(result).toStrictEqual({ handled: true });
    if (write) expectPhotoPushed({ photo: FACADE });
    else expectNoWrite();
    expect(prospectMocks.prospect.updateOne).not.toHaveBeenCalled();
    expect(sentInOrder()).toStrictEqual([]);
  });

  // spec-20 "Precisiones": toda imagen que no pudimos leer (sin mediaUrl, o ilegible en disco) → "Llevamos N de 3" y un
  // warn sin PII (el cliente sabe cuántas llevamos y la vuelve a mandar).
  it.each([
    { label: 'una imagen que no se pudo bajar (sin mediaUrl)', mediaUrl: undefined },
    { label: 'una imagen que ya no se pudo leer del disco', mediaUrl: '/uploads/borrada.jpg' }
  ])('$label → F-faltan con el conteo y un warn, sin escribir', async ({ mediaUrl }) => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: PHOTOS_1 });
    await sendMedia({ type: 'image', mediaUrl });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([photosMissingFor({ received: 1 })]);
    expect(JSON.stringify(warnLines())).not.toContain(PROSPECT_WAID.slice(-10));
    expect(warnLines()).toHaveLength(1);
  });

  // spec-20 "Inventario" (3): un documento en F1 → "No pude abrir ese archivo…" (no "Llevamos N de 3").
  it('un documento (no es foto) → "No pude abrir ese archivo; mándalo como foto.", sin escribir', async () => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: PHOTOS_1 });
    await sendMedia({ type: 'document', mediaUrl: PDF_URL });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([PHOTO_NOT_IMAGE]);
  });

  it.each([
    { label: 'una "imagen" que por su firma es texto', mediaUrl: TEXT_URL },
    { label: 'una "imagen" que por su firma es PDF', mediaUrl: PDF_URL }
  ])('$label → no cuenta y se avisa "No pude abrir ese archivo…"', async ({ mediaUrl }) => {
    givenFiles({ files: PROSPECT_FILES });
    givenProspect({ prospect: PHOTOS_1 });
    await sendMedia({ type: 'image', mediaUrl });
    expect(prospectMocks.readProspectMedia).toHaveBeenCalledWith({ mediaUrl });
    expectNoWrite();
    expect(sentInOrder()).toStrictEqual([PHOTO_NOT_IMAGE]);
  });
});
