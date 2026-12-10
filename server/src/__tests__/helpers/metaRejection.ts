// Rechazos reales de axios con el cuerpo de error que manda la Graph API de Meta, para los tests de envío (piloto,
// recordatorios). Antes vivían en piloto.services.test.ts; se comparten desde spec-40 para no duplicarlos. Solo arma
// datos; no importa código de la app.
import { AxiosError, AxiosHeaders } from 'axios';
import type { MetaRejectionBodyInput, MetaRejectionInput } from './clienteModule.types.js';

/** Rechazo real de axios con el cuerpo que arme el caso, aunque no tenga la forma de Graph. */
export function metaRejectionWithBody(input: MetaRejectionBodyInput): AxiosError {
  return new AxiosError('Request failed with status code 400', 'ERR_BAD_REQUEST', undefined, undefined, {
    data: input.data,
    status: 400,
    statusText: 'Bad Request',
    headers: {},
    config: { headers: new AxiosHeaders() }
  });
}

/** Rechazo real de axios con el cuerpo de error que manda Graph (code y message). */
export function metaRejection(input: MetaRejectionInput): AxiosError {
  return metaRejectionWithBody({ data: { error: { code: input.code, message: input.message } } });
}

/** Un envío que nunca tuvo respuesta de Meta (timeout): error de axios sin `response`. */
export function metaTimeout(): AxiosError {
  return new AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED');
}
