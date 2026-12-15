// GET /api/piloto/citas/:id/renewal-quote (spec-55 E3b-2, "Cuota y primer pago en el formulario" y "Ajustes a la
// cotización"): la cuota y el primer pago del crédito nuevo, de solo lectura, sobre el router REAL del piloto con
// requireAuth (proyecto "clientes"; la cita en helpers/renewalAppointmentStore.ts y el perfil con su límite y plazos en
// el catálogo falso). Esperados del spec:
// - sin sesión → 401; cita que no existe → 404 "La cita ya no existe."; query mal formada → 400 DATOS_INVALIDOS;
// - desembolso en sábado o domingo → 400; monto sobre el límite o plazo que no es suyo → los 400 de la captura;
// - con datos válidos → solo { weeklyPayment, firstPaymentDay }: la cuota con la tasa de la cita ($8,000 a 8 semanas al
//   2.5 % → $1,200) y el primer pago = desembolso + 7 recorrido a hábil (un festivo se recorre igual que al capturar);
// - en cualquier estado de la cita (es de solo lectura).
// El tope de su contador propio queda pendiente de WD: no se fija aquí.
import { Types } from 'mongoose';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clienteMocks as m, withCatalog } from './helpers/clienteModuleMocks.js';
import { parseJson } from './helpers/json.js';
import { panelRequest } from './helpers/panelRoutesHarness.js';
import { findAppointmentById, givenAppointment, resetAppointments } from './helpers/renewalAppointmentStore.js';
import type { QuoteQueryInput } from './helpers/renewalAppointmentTest.types.js';

const ID = '6720f0a1b2c3d4e5f6a7b8c9';
const PROFILE = { waId: '525512345678', activo: true, numeroCredito: '10483', limite: 10000, plazos: [4, 8, 12], nivel: 2, racha: 0 };

/** Pide la cotización de la cita con esa query. */
function quote(input: QuoteQueryInput) {
  const path = `/piloto/citas/${input.id ?? ID}/renewal-quote?${input.query}`;
  return panelRequest(input.authorization === undefined ? { method: 'GET', path } : { method: 'GET', path, authorization: input.authorization });
}

beforeEach(() => {
  resetAppointments();
  m.renovacionCitaFindById.mockImplementation(findAppointmentById);
  withCatalog({ clientes: [PROFILE] });
});

afterEach(() => {
  resetAppointments();
});

describe('GET /api/piloto/citas/:id/renewal-quote', () => {
  it('$8,000 a 8 semanas desembolsado el mié 16 → solo la cuota (1200) y el primer pago (mié 23)', async () => {
    givenAppointment({ appointment: { _id: new Types.ObjectId(ID) } });
    const res = await quote({ query: 'amount=8000&termWeeks=8&disbursementDay=2026-12-16' });
    expect([res.status, parseJson(res.text)]).toStrictEqual([200, { weeklyPayment: 1200, firstPaymentDay: '2026-12-23' }]);
  });

  it.each([
    { label: 'vie 18 → +7 es Navidad → lun 28', day: '2026-12-18', first: '2026-12-28' },
    { label: 'desembolso en festivo (vie 25) se acepta → +7 es 1 de enero → lun 4', day: '2026-12-25', first: '2027-01-04' }
  ])('$label', async ({ day, first }) => {
    givenAppointment({ appointment: { _id: new Types.ObjectId(ID), status: 'renovado', renewalApplied: true } });
    const res = await quote({ query: `amount=8000&termWeeks=8&disbursementDay=${day}` });
    expect([res.status, parseJson(res.text)]).toStrictEqual([200, { weeklyPayment: 1200, firstPaymentDay: first }]);
  });

  it.each([
    { label: 'sábado', query: 'amount=8000&termWeeks=8&disbursementDay=2026-12-19', body: { message: 'La fecha de desembolso tiene que ser de lunes a viernes', code: 'DESEMBOLSO_FIN_DE_SEMANA' } },
    { label: 'monto sobre el límite', query: 'amount=10001&termWeeks=8&disbursementDay=2026-12-16', body: { message: 'El monto pasa del límite del cliente. Cámbialo primero en Créditos.', code: 'MONTO_FUERA_DE_LIMITE' } },
    { label: 'plazo que no es suyo', query: 'amount=8000&termWeeks=16&disbursementDay=2026-12-16', body: { message: 'Ese plazo no está entre los plazos del cliente. Cámbialos primero en Créditos.', code: 'PLAZO_NO_PERMITIDO' } },
    { label: 'sin monto', query: 'termWeeks=8&disbursementDay=2026-12-16', body: { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' } },
    { label: 'una llave de más', query: 'amount=8000&termWeeks=8&disbursementDay=2026-12-16&x=1', body: { message: 'Revisa los datos e intenta de nuevo.', code: 'DATOS_INVALIDOS' } }
  ])('$label → 400 $body.code', async ({ query, body }) => {
    givenAppointment({ appointment: { _id: new Types.ObjectId(ID) } });
    const res = await quote({ query });
    expect([res.status, parseJson(res.text)]).toStrictEqual([400, body]);
  });

  it('cita que no existe → 404 "La cita ya no existe."', async () => {
    const res = await quote({ query: 'amount=8000&termWeeks=8&disbursementDay=2026-12-16' });
    expect([res.status, parseJson(res.text)]).toStrictEqual([404, { message: 'La cita ya no existe.', code: 'CITA_NO_ENCONTRADA' }]);
  });

  it('sin sesión → 401', async () => {
    expect((await quote({ query: 'amount=8000&termWeeks=8&disbursementDay=2026-12-16', authorization: null })).status).toBe(401);
  });
});
