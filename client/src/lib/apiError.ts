// Error con nombre para lo que sí respondió el servidor (spec-56 E1b-3): distingue su texto, que se puede mostrar tal
// cual, de una falla de red o de otra cosa, que lleva el mensaje propio de la pantalla.
import type { ApiResponseErrorInput } from '../types/api.types';

/**
 * El servidor respondió con error (no 401) y este es su texto (p. ej. el 409 "carga en curso"). Extiende `Error`, así
 * que quien solo lee `e.message` de un `Error` sigue viendo lo mismo.
 */
export class ApiResponseError extends Error {
  constructor(input: ApiResponseErrorInput) {
    super(input.message);
    this.name = 'ApiResponseError';
  }
}
