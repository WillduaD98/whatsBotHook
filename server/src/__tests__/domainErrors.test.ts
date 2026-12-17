// Errores de dominio que salen al panel (CLAUDE.md §9): cada código con su status HTTP, su `code` y su mensaje seguro.
// Fija el comportamiento ANTES del arrastre de DomainError a `*Input` (spec-12, "Arrastre de DomainError", "No rompan
// nada"): en ese cambio solo puede cambiar la forma de construirlos, nunca estos esperados.
// Fuente de cada texto:
// - Cobertura: spec-10 "Decisiones de WD sobre bordes y textos" (literales aprobados).
// - Panel de solicitudes: spec-12 (textos aprobados por WD, incluido el 502 de la "Opcion A").
// - Media y piloto: no tienen texto escrito en un spec; se fija el que hoy ve el panel (media: también lo fija
//   media.routes.test.ts). DATOS_INVALIDOS del piloto: spec-12 ronda 4, aprobado por WD ("1, si").
import { describe, expect, it } from 'vitest';
import { CoverageError } from '../errors/CoverageErrores.js';
import { DomainError } from '../errors/DomainError.js';
import { MediaError } from '../errors/MediaErrores.js';
import { PilotoError } from '../errors/PilotoErrores.js';
import { ProspectNotifyFailedError, ProspectPanelError } from '../errors/ProspectPanelErrores.js';

describe('CoverageError (spec-10)', () => {
  it.each([
    { code: 'DATOS_INVALIDOS', status: 400, message: 'Revisa los datos e intenta de nuevo.' },
    { code: 'RADIO_FUERA_DE_RANGO', status: 400, message: 'El radio debe estar entre 100 metros y 30 km.' },
    { code: 'ESTADO_NO_ENCONTRADO', status: 404, message: 'No encontramos ese estado.' },
    { code: 'CIUDAD_NO_ENCONTRADA', status: 404, message: 'No encontramos esa ciudad.' },
    { code: 'ZONA_NO_ENCONTRADA', status: 404, message: 'No encontramos esa zona.' },
    { code: 'ESTADO_REPETIDO', status: 409, message: 'Ya existe un estado con ese nombre.' },
    { code: 'CIUDAD_REPETIDA', status: 409, message: 'Ya existe una ciudad con ese nombre.' },
    { code: 'ZONA_REPETIDA', status: 409, message: 'Ya existe una zona con ese nombre.' },
    { code: 'TOPE_ESTADOS_ACTIVOS', status: 409, message: 'Ya hay 9 estados activos; desactiva uno antes.' },
    { code: 'TOPE_CIUDADES_ACTIVAS', status: 409, message: 'Ya hay 9 ciudades activas en este estado; desactiva una antes.' }
  ] as const)('$code → $status "$message"', ({ code, status, message }) => {
    const error = new CoverageError({ coverageCode: code });
    expect(error).toBeInstanceOf(DomainError);
    expect({ name: error.name, status: error.status, code: error.code, message: error.message }).toStrictEqual({
      name: 'CoverageError',
      status,
      code,
      message
    });
  });
});

describe('MediaError', () => {
  it.each([
    { code: 'MEDIA_NOT_FOUND', status: 404, message: 'Archivo no encontrado' },
    { code: 'MEDIA_REDIRECT_REJECTED', status: 403, message: 'Redirección de media fuera de la allowlist' }
  ] as const)('$code → $status "$message"', ({ code, status, message }) => {
    const error = new MediaError({ mediaCode: code });
    expect(error).toBeInstanceOf(DomainError);
    expect({ name: error.name, status: error.status, code: error.code, message: error.message }).toStrictEqual({
      name: 'MediaError',
      status,
      code,
      message
    });
  });
});

describe('PilotoError', () => {
  it.each([
    { code: 'DATOS_INVALIDOS', status: 400, message: 'Revisa los datos e intenta de nuevo.' },
    {
      code: 'PLANTILLA_INVALIDA',
      status: 400,
      message: 'La plantilla no es del piloto (usa faltan_dos_dias_pago_racha, streak_alert, due_date_action o prox_credito_gancho)'
    },
    { code: 'CLIENTE_NO_EN_PILOTO', status: 404, message: 'Este número no está en el piloto: cárgalo en el CSV de Créditos con waId, limite y plazos' },
    {
      code: 'CREDITO_NO_ENCONTRADO',
      status: 404,
      message: 'El NumeroCredito de este cliente del piloto no existe en Créditos: cárgalo con nombre, CLABE y número de concepto'
    },
    { code: 'MONTO_INVALIDO', status: 400, message: 'Escribe el monto del pago (ej. 750)' },
    { code: 'FALTA_FECHA', status: 400, message: 'Escribe la fecha de vencimiento (ej. vie 30 oct)' },
    { code: 'FALTA_BENEFICIO', status: 400, message: 'Escribe el beneficio que puede desbloquear (ej. un límite más alto en tu próximo crédito)' },
    { code: 'BENEFICIO_INVALIDO', status: 400, message: 'El beneficio va en una sola línea, sin espacios de más y de máximo 60 caracteres' },
    {
      code: 'RENOVACION_NO_AUTORIZADA',
      status: 409,
      message: 'Este cliente tiene límite 0 (renovación no autorizada): no se le puede mandar el gancho de renovación'
    },
    // spec-55 E2 (cambio declarado): sin imagen única del gancho; FALTA_IMAGEN_GANCHO e IMAGEN_GANCHO_INVALIDA se van.
    // spec-55 E3a R2 (cambio declarado, texto aprobado por WD): ya no lista los estados.
    { code: 'STATUS_CITA_INVALIDO', status: 400, message: 'Estado de cita inválido.' },
    {
      code: 'META_VARIABLES_NO_COINCIDEN',
      status: 409,
      message: 'Meta rechazó la plantilla: sus variables (encabezado o cuerpo) no coinciden con las que mandamos'
    },
    {
      code: 'META_PLANTILLA_NO_EXISTE',
      status: 409,
      message: 'Meta no encuentra la plantilla: revisa que el nombre sea exacto, que esté aprobada y el idioma (es_MX)'
    },
    {
      code: 'META_TEXTO_MUY_LARGO',
      status: 409,
      message: 'Meta rechazó la plantilla: con los datos del cliente el texto se pasa del límite (el encabezado admite 60 caracteres)'
    },
    {
      code: 'META_PLANTILLA_PAUSADA',
      status: 409,
      message: 'Meta pausó o deshabilitó esta plantilla: revisa su estado en el administrador de plantillas'
    },
    { code: 'META_RECHAZO', status: 409, message: 'Meta rechazó el envío' }
  ] as const)('$code → $status', ({ code, status, message }) => {
    const error = new PilotoError({ pilotoCode: code });
    expect(error).toBeInstanceOf(DomainError);
    expect({ name: error.name, status: error.status, code: error.code, message: error.message }).toStrictEqual({
      name: 'PilotoError',
      status,
      code,
      message
    });
  });

  it('con el detalle de Meta, el mensaje lo agrega al final para que el operador sepa qué corregir', () => {
    const error = new PilotoError({ pilotoCode: 'META_RECHAZO', metaDetail: '#132000 number of parameters does not match' });
    expect({ status: error.status, code: error.code, message: error.message }).toStrictEqual({
      status: 409,
      code: 'META_RECHAZO',
      message: 'Meta rechazó el envío — Meta: #132000 number of parameters does not match'
    });
  });

  it('detalle vacío → solo el mensaje', () => {
    expect(new PilotoError({ pilotoCode: 'META_RECHAZO', metaDetail: '' }).message).toBe('Meta rechazó el envío');
  });
});

describe('ProspectPanelError y ProspectNotifyFailedError (spec-12)', () => {
  it.each([
    { code: 'DATOS_INVALIDOS', status: 400, message: 'Revisa los datos e intenta de nuevo.' },
    { code: 'DIA_PASADO', status: 400, message: 'Elige un día de hoy en adelante.' },
    { code: 'SOLICITUD_NO_ENCONTRADA', status: 404, message: 'No encontramos esa solicitud.' },
    { code: 'YA_ATENDIDA', status: 409, message: 'Esta solicitud ya fue atendida.' },
    { code: 'VENTANA_CERRADA', status: 409, message: 'Pasaron 24 horas desde su último mensaje; WhatsApp no deja escribirle.' }
  ] as const)('$code → $status "$message"', ({ code, status, message }) => {
    const error = new ProspectPanelError({ prospectPanelCode: code });
    expect(error).toBeInstanceOf(DomainError);
    expect({ name: error.name, status: error.status, code: error.code, message: error.message }).toStrictEqual({
      name: 'ProspectPanelError',
      status,
      code,
      message
    });
  });

  it('C2 no salió y la confirmación se deshizo → 502 PROSPECT_NOTIFY_FAILED con el texto aprobado', () => {
    const error = new ProspectNotifyFailedError();
    expect(error).toBeInstanceOf(DomainError);
    expect({ name: error.name, status: error.status, code: error.code, message: error.message }).toStrictEqual({
      name: 'ProspectNotifyFailedError',
      status: 502,
      code: 'PROSPECT_NOTIFY_FAILED',
      message: 'No pudimos avisarle al cliente por WhatsApp. La solicitud sigue pendiente; intenta confirmar de nuevo.'
    });
  });
});

// spec-55 E2 ("Respuestas de WD para E2", (4)): el gancho manual sin la imagen del nivel → 409 con el número del nivel;
// el motivo de la subida fallida, con su texto aprobado.
describe('PilotoError · la imagen del nivel del gancho (spec-55 E2)', () => {
  it('FALTA_IMAGEN_NIVEL del nivel 3 → 409 con el texto de WD', () => {
    const error = new PilotoError({ pilotoCode: 'FALTA_IMAGEN_NIVEL', levelNumber: 3 });
    expect({ status: error.status, code: error.code, message: error.message }).toStrictEqual({
      status: 409, code: 'FALTA_IMAGEN_NIVEL', message: 'Falta la imagen del nivel 3: súbela en 🔥 Piloto → Niveles del cliente antes de mandar el gancho.'
    });
  });

  // "Status del manual cuando falla la subida" (Arquitecto): 502, la falla es de Meta en medio, no del usuario.
  it('SUBIDA_IMAGEN_FALLO → 502 "No se pudo subir la imagen a WhatsApp"', () => {
    const error = new PilotoError({ pilotoCode: 'SUBIDA_IMAGEN_FALLO' });
    expect({ status: error.status, code: error.code, message: error.message }).toStrictEqual({
      status: 502, code: 'SUBIDA_IMAGEN_FALLO', message: 'No se pudo subir la imagen a WhatsApp'
    });
  });
});
