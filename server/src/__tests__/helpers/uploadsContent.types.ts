// Types de los tests de la revisión de contenido de los uploads del panel (uploads.content.test.ts). Solo types (§2).
import type { HttpText } from './broadcastTest.types.js';

/** Un archivo del multipart: campo del formulario, bytes reales, MIME declarado y nombre original. */
export type UploadPart = {
  field: string;
  bytes: Buffer;
  mimetype: string;
  filename: string;
};

/** Entrada de `upload`: la ruta de prueba (una por middleware) y los archivos que se mandan. */
export type UploadRequestInput = {
  route: string;
  parts: UploadPart[];
};

/** Entrada de `expectRejected`: la respuesta y el mensaje de rechazo que corresponde a ese upload. */
export type UploadRejectedInput = {
  result: HttpText;
  message: string;
};

/** Entrada de `expectAccepted`: la respuesta que debió llegar al handler. */
export type UploadAcceptedInput = {
  result: HttpText;
};

/** Entrada de `sizedFile`: la cabecera real del tipo, el tamaño total en bytes y el byte de relleno. */
export type SizedFileInput = {
  header: Buffer;
  bytes: number;
  fill: number;
};
