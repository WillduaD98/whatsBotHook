// Línea base de spec-23 (IA en lugar de "no te entendí"): lo que hacen hoy las acciones a las que la IA va a dirigir.
// spec-48 rehízo el limitador (sus reglas se cuidan en rateLimiter.test.ts). Fijado como está hoy (sin fuente
// escrita: se captura el texto actual):
// - `buildReply` de las intenciones informativas a las que apuntan los destinos REQUISITOS, MONTOS_PLAZOS,
//   COMO_FUNCIONA (hoy EXPLICACION), CONFIANZA, HORARIOS y SUCURSAL.
// El resto (answerUnknown con su contador y la escalada al 3.º, "Datos para pagar", "Ya pagué", Atención, el menú
// principal y la entrada a prospectos) ya lo fijan incomingMessage.{text,unknown,buttons}, cliente.flow.* y attention.flow.
import { describe, expect, it } from 'vitest';
import { buildReply } from '../services/router.service.js';

describe('buildReply · los textos de hoy de las intenciones informativas', () => {
  it.each(['REQUISITOS', 'MONTOS_PLAZOS', 'EXPLICACION', 'CONFIANZA', 'HORARIOS', 'SUCURSAL'] as const)('%s → su texto de hoy', (intent) => {
    expect(buildReply({ intent })).toMatchSnapshot();
  });
});

