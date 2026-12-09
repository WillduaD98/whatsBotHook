// Datos compartidos por los tests de las rutas del chat del panel (messages.routes.test.ts y
// messages.templates.routes.test.ts; partidos en spec-28 sin duplicar la preparación). Movidos tal cual. Datos
// ficticios; solo constantes y el formulario del video, sin código de la app.
import type { VideoFormInput } from './panelRoutes.types.js';

/** waId como lo manda el panel (móvil mexicano con 521). */
export const PANEL_WAID = '5215512345678';
/** El mismo waId como queda en el historial (normalizado). */
export const SAVED_WAID = '525512345678';

/** `_id` que Mongo le pone al mensaje que guarda el panel (DTO, spec-08). */
export const SAVED_ID = '64b7f0c2a1b2c3d4e5f60910';
/** Fecha que Mongo le pone al mensaje que guarda el panel (DTO, spec-08). */
export const SAVED_AT = new Date('2026-12-03T18:30:00.000Z');

/** Caja `ftyp` real de un MP4 (marca isom): el middleware de video revisa el contenido, no solo el MIME. */
export const MP4_BYTES = Buffer.concat([Buffer.from([0x00, 0x00, 0x00, 0x18]), Buffer.from('ftypisom'), Buffer.from([0, 0, 2, 0]), Buffer.from('isomiso2')]);

/** Nombre original del video como lo manda el navegador. */
export const VIDEO_NAME = 'Como Pagar.mp4';

/** Formulario con el video del header como lo manda el panel (campo `headerVideo`). */
export function videoForm(input: VideoFormInput): FormData {
  const form = new FormData();
  form.append('headerVideo', new Blob([MP4_BYTES], { type: 'video/mp4' }), input.filename);
  return form;
}
