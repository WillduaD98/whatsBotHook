// Archivos que "manda" el prospecto en la parte 2 (spec-12, proyecto vitest "prospectos"): rutas privadas ya
// descargadas y su contenido en disco (firmas reales: JPEG, PNG, PDF y un texto que no es imagen), con las 3 fotos del
// negocio como quedan guardadas (ruta, huella calculada aparte y tipo).
import type { ProspectPhoto } from '../../types/prospect.types.js';
import { COUNTER_HASH, FACADE_HASH, INSIDE_HASH } from './prospectSeeds.js';

const JPEG_HEAD = [0xff, 0xd8, 0xff, 0xe0];
/** Foto de la fachada. */
export const FACADE_URL = '/uploads/fachada.jpg';
/** Foto de adentro del negocio. */
export const INSIDE_URL = '/uploads/adentro.jpg';
/** Foto desde detrás del mostrador. */
export const COUNTER_URL = '/uploads/mostrador.jpg';
/** Comprobante en imagen (PNG por su firma, aunque el nombre diga .jpg). */
export const PROOF_URL = '/uploads/comprobante.jpg';
/** Comprobante en PDF. */
export const PDF_URL = '/uploads/comprobante.pdf';
/** Un archivo de texto (no es imagen ni PDF). */
export const TEXT_URL = '/uploads/notas.txt';

/** Lo que hay en disco: las 3 fotos (JPEG), un comprobante PNG, uno PDF y un archivo de texto. */
export const PROSPECT_FILES = {
  [FACADE_URL]: Buffer.concat([Buffer.from(JPEG_HEAD), Buffer.from('fachada')]),
  [INSIDE_URL]: Buffer.concat([Buffer.from(JPEG_HEAD), Buffer.from('adentro')]),
  [COUNTER_URL]: Buffer.concat([Buffer.from(JPEG_HEAD), Buffer.from('mostrador')]),
  [PROOF_URL]: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
  [PDF_URL]: Buffer.from('%PDF-1.7\n%recibo de luz'),
  [TEXT_URL]: Buffer.from('esto no es una imagen')
};

/** La foto de la fachada como queda guardada. */
export const FACADE: ProspectPhoto = { mediaUrl: FACADE_URL, hash: FACADE_HASH, kind: 'jpeg' };
/** La foto de adentro como queda guardada. */
export const INSIDE: ProspectPhoto = { mediaUrl: INSIDE_URL, hash: INSIDE_HASH, kind: 'jpeg' };
/** La foto del mostrador como queda guardada. */
export const COUNTER: ProspectPhoto = { mediaUrl: COUNTER_URL, hash: COUNTER_HASH, kind: 'jpeg' };
