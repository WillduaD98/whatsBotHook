// La captura del crédito nuevo al marcar "Renovado" por primera vez (spec-55 E3b-2, renewalAppointmentStatus.service +
// renewalCapture.service), sobre la BD falsa con transacciones (helpers/creditNumberMigrationStore.ts y
// helpers/renewalCaptureStore.ts, proyecto "numeroCliente"). Esperados del spec ("Alcance completo de E3b", "Bordes de
// E3b", "Riesgo y condiciones del Revisor", "WD (2026-12-15)", H1 de E3b-2):
// - en UNA transacción: la cita (Renovado, marca, cn, monto, plazo, cuota), el crédito nuevo (cn, con NumeroCliente,
//   nombre, CLABE, referencia y teléfono del viejo, activo), su cartera (primer pago = desembolso + 7 recorrido a hábil,
//   cuota, 0 de plazo y balance = cuota × plazo), el perfil (+1/+1 y apunta al cn) y el viejo en activo:false; o nada;
// - cuota con la tasa de la cita; desembolso de lunes a viernes (festivo incluido); monto ≤ límite del cliente y plazo
//   entre los suyos; cn de 4 a 10 dígitos y libre (ni crédito, ni NumeroCliente de otro, ni cartera, ni el propio cv);
// - sin NumeroCliente, el viejo, el nuevo y el perfil reciben el del viejo (su número), y el CSV posterior "cv, cn"
//   sale ACTUALIZAR;
// - un segundo "Renovado" no hace nada; deshacer y volver a "Renovado" → +1/+1 sin crédito nuevo ni tocar la racha.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { previewClientNumberCsv } from '../services/clientNumberPreview.service.js';
import { changeAppointmentStatus } from '../services/renewalAppointmentStatus.service.js';
import { docsOf, failOn, fakeClienteCreditoModule, givenDocs, sessions } from './helpers/creditNumberMigrationStore.js';
import type { CaptureChangeInput, RenewalCaptureFixture, RenewalCaptureFixtureInput } from './helpers/creditNumberMigrationTest.types.js';

const ID = '6720f0a1b2c3d4e5f6a7b8c9';
const WAID = '525512345678';
const NOW = new Date('2026-12-15T18:00:00.000Z');
/** La cita la agendó el bot el día anterior (el modelo guarda sus fechas). */
const CREATED = new Date('2026-12-14T18:00:00.000Z');
/** $8,000 a 8 semanas al 2.5 % (tabla del negocio): cuota $1,200. */
const CAPTURE: RenewalCaptureFixture = { creditNumber: '7777', disbursementDay: '2026-12-16', amount: 8000, termWeeks: 8 };

/** La cita del bot (confirmada), su crédito viejo 1234 liquidado y su perfil activo (nivel 2, 1 renovación, racha 5). */
function givenRenewal(input: RenewalCaptureFixtureInput): void {
  givenDocs({ model: 'RenewalAppointment', docs: [{ _id: ID, waId: WAID, numeroCredito: '1234', monto: 8000, plazoSemanas: 8, tasaSemanal: 0.025, cuotaSemanal: 1200, status: 'cita_confirmada', renewalApplied: false, capturedCreditNumber: null, fechaCita: '2026-12-15', createdAt: CREATED, updatedAt: CREATED }] });
  givenDocs({ model: 'Credit', docs: [{ numeroCredito: '1234', nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1', waId: WAID, activo: true, ...input.oldCredit }] });
  givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '1234', settledAt: new Date('2026-12-10T18:00:00.000Z') }] });
  givenDocs({ model: 'ClienteCredito', docs: [{ waId: WAID, activo: true, numeroCredito: '1234', nivel: 2, renovaciones: 1, limite: 10000, plazos: [4, 8, 12], ...input.profile }] });
}

/** Marca "Renovado" (con su captura, si la trae) o cambia a otro estado. */
function changeTo(input: CaptureChangeInput) {
  return changeAppointmentStatus({ id: ID, status: input.status, ...(input.capture && { capture: input.capture }) });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

describe('la captura, todo junto', () => {
  it('cita en Renovado con cn y lo desembolsado; crédito 7777; su cartera; perfil +1/+1 en 7777; el viejo inactivo', async () => {
    givenRenewal({ oldCredit: { numeroCliente: '0123' }, profile: { numeroCliente: '0123' } });
    const dto = await changeTo({ status: 'renovado', capture: CAPTURE });
    expect(dto).toMatchObject({ id: ID, status: 'renovado' });
    expect(docsOf({ model: 'RenewalAppointment' })).toMatchObject([{ status: 'renovado', renewalApplied: true, capturedCreditNumber: '7777', monto: 8000, plazoSemanas: 8, cuotaSemanal: 1200 }]);
    expect(docsOf({ model: 'Credit' })).toStrictEqual([
      { numeroCredito: '1234', numeroCliente: '0123', nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1', waId: WAID, activo: false },
      { numeroCredito: '7777', numeroCliente: '0123', nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1', waId: WAID, activo: true }
    ]);
    expect(docsOf({ model: 'CreditPayment' })[1]).toStrictEqual({
      numeroCredito: '7777', scheduledDay: '2026-12-23', dueDay: '2026-12-23', originalAmount: 1200,
      progressBase: { totalPayments: 8, paymentsMade: 0, balance: 9600, loadedAt: NOW }
    });
    expect(docsOf({ model: 'ClienteCredito' })).toMatchObject([{ numeroCredito: '7777', numeroCliente: '0123', nivel: 3, renovaciones: 2 }]);
    expect(sessions.map((session) => session.ended)).toStrictEqual([true]);
  });

  it('$5,000 a 12 semanas → cuota 541.67 y balance 6500.04 (cuota × plazo)', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: { ...CAPTURE, amount: 5000, termWeeks: 12 } });
    expect(docsOf({ model: 'CreditPayment' })[1]).toMatchObject({ originalAmount: 541.67, progressBase: { totalPayments: 12, balance: 6500.04 } });
  });

  it.each([
    { label: 'vie 18 → +7 es Navidad (25) → lun 28', disbursementDay: '2026-12-18', first: '2026-12-28' },
    { label: 'el desembolso en festivo entre semana (vie 25) se acepta → +7 es 1 de enero → lun 4', disbursementDay: '2026-12-25', first: '2027-01-04' }
  ])('primer pago: $label', async ({ disbursementDay, first }) => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: { ...CAPTURE, disbursementDay } });
    expect(docsOf({ model: 'CreditPayment' })[1]).toMatchObject({ scheduledDay: first, dueDay: first });
  });
});

describe('lo que se rechaza (y nada cambia)', () => {
  /** Lo guardado, para comparar antes y después de un rechazo. */
  const snapshot = () => (['RenewalAppointment', 'Credit', 'CreditPayment', 'ClienteCredito'] as const).map((model) => docsOf({ model }));

  it.each([
    { label: 'desembolso en sábado', capture: { ...CAPTURE, disbursementDay: '2026-12-19' }, error: { status: 400, code: 'DESEMBOLSO_FIN_DE_SEMANA', message: 'La fecha de desembolso tiene que ser de lunes a viernes' } },
    { label: 'desembolso en domingo', capture: { ...CAPTURE, disbursementDay: '2026-12-20' }, error: { status: 400, code: 'DESEMBOLSO_FIN_DE_SEMANA', message: 'La fecha de desembolso tiene que ser de lunes a viernes' } },
    { label: 'cn de 3 dígitos', capture: { ...CAPTURE, creditNumber: '777' }, error: { status: 400, code: 'NUMERO_CREDITO_INVALIDO', message: 'NumeroCredito inválido (solo números, de 4 a 10)' } },
    { label: 'cn con guion', capture: { ...CAPTURE, creditNumber: '77-77' }, error: { status: 400, code: 'NUMERO_CREDITO_INVALIDO', message: 'NumeroCredito inválido (solo números, de 4 a 10)' } },
    { label: 'cn igual al cv', capture: { ...CAPTURE, creditNumber: '1234' }, error: { status: 409, code: 'NUMERO_CREDITO_EXISTE', message: 'Ese NumeroCredito ya existe' } },
    { label: 'monto sobre el límite (10,001)', capture: { ...CAPTURE, amount: 10001 }, error: { status: 400, code: 'MONTO_FUERA_DE_LIMITE', message: 'El monto pasa del límite del cliente. Cámbialo primero en Créditos.' } },
    { label: 'plazo que no es suyo (16)', capture: { ...CAPTURE, termWeeks: 16 as const }, error: { status: 400, code: 'PLAZO_NO_PERMITIDO', message: 'Ese plazo no está entre los plazos del cliente. Cámbialos primero en Créditos.' } }
  ])('$label → $error.code', async ({ capture, error }) => {
    givenRenewal({ oldCredit: {}, profile: {} });
    const before = snapshot();
    await expect(changeTo({ status: 'renovado', capture })).rejects.toMatchObject(error);
    expect(snapshot()).toStrictEqual(before);
  });

  it.each([
    { label: 'ya es un crédito', seed: () => givenDocs({ model: 'Credit', docs: [{ numeroCredito: '7777', numeroCliente: '9999', activo: true }] }) },
    { label: 'ya es el NumeroCliente de alguien más', seed: () => givenDocs({ model: 'Credit', docs: [{ numeroCredito: '8888', numeroCliente: '7777', activo: true }] }) },
    { label: 'ya es una cartera sin su crédito', seed: () => givenDocs({ model: 'CreditPayment', docs: [{ numeroCredito: '7777' }] }) }
  ])('cn $label → 409 "Ese NumeroCredito ya existe"', async ({ seed }) => {
    givenRenewal({ oldCredit: {}, profile: {} });
    seed();
    await expect(changeTo({ status: 'renovado', capture: CAPTURE })).rejects.toMatchObject({ status: 409, code: 'NUMERO_CREDITO_EXISTE', message: 'Ese NumeroCredito ya existe' });
  });

  it('el monto igual al límite (10,000) sí entra', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: { ...CAPTURE, amount: 10000 } });
    expect(docsOf({ model: 'RenewalAppointment' })).toMatchObject([{ monto: 10000, status: 'renovado' }]);
  });

  it('el perfil desaparece al escribir → 409 SIN_PERFIL_PILOTO y se deshace todo', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    const before = snapshot();
    fakeClienteCreditoModule.ClienteCredito.updateOne.mockResolvedValueOnce({ matchedCount: 0, modifiedCount: 0 });
    await expect(changeTo({ status: 'renovado', capture: CAPTURE })).rejects.toMatchObject({ status: 409, code: 'SIN_PERFIL_PILOTO' });
    expect(snapshot()).toStrictEqual(before);
  });

  it('truena al desactivar el viejo (el último paso) → sube el error y se deshace todo', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    const before = snapshot();
    failOn({ model: 'Credit', call: 1 });
    await expect(changeTo({ status: 'renovado', capture: CAPTURE })).rejects.toThrow('fallo inyectado');
    expect(snapshot()).toStrictEqual(before);
  });
});

describe('sin NumeroCliente (H1 de E3b-2)', () => {
  it('el viejo, el nuevo y el perfil reciben el número del viejo (1234) como NumeroCliente', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: CAPTURE });
    const numbers = docsOf({ model: 'Credit' }).map((doc) => [doc.numeroCredito, doc.numeroCliente, doc.activo]);
    expect([numbers, docsOf({ model: 'ClienteCredito' })[0]?.numeroCliente]).toStrictEqual([[['1234', '1234', false], ['7777', '1234', true]], '1234']);
  });

  it('el primer CSV nuevo con la fila "1234, 7777" sale ACTUALIZAR, sin rechazo', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: CAPTURE });
    // spec-60 (cambio de entrada declarado): la vista previa recibe el CSV preparado, con la fila real de cada renglón.
    const rows = [{ numeroCliente: '1234', numeroCredito: '7777', nombre: 'Ana Ruiz', clabe: 'C1', referencia: 'R1' }];
    const preview = await previewClientNumberCsv({ prepared: { rows, originalRowIndexes: [0], formatErrors: [] } });
    expect(preview).toMatchObject({ recibidos: 1, actualizados: 1, nuevos: 0, migrados: 0, omitidos: 0 });
  });
});

describe('repetir, deshacer y volver', () => {
  it('un segundo "Renovado" (con o sin captura) no hace nada: un solo crédito nuevo y un solo +1/+1', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: CAPTURE });
    await changeTo({ status: 'renovado', capture: { ...CAPTURE, creditNumber: '8888' } });
    await changeTo({ status: 'renovado' });
    expect([docsOf({ model: 'Credit' }).length, docsOf({ model: 'ClienteCredito' })[0]?.nivel]).toStrictEqual([2, 3]);
  });

  it('dos clics a la vez con el mismo cn → un solo crédito y un solo +1/+1, sin error', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await Promise.all([changeTo({ status: 'renovado', capture: CAPTURE }), changeTo({ status: 'renovado', capture: CAPTURE })]);
    expect([docsOf({ model: 'Credit' }).length, docsOf({ model: 'ClienteCredito' })[0]?.nivel]).toStrictEqual([2, 3]);
  });

  it('capturar → deshacer → volver a Renovado (el viejo ya inactivo): +1/+1 sin formulario ni crédito nuevo; la racha igual', async () => {
    givenRenewal({ oldCredit: {}, profile: { racha: 5 } });
    await changeTo({ status: 'renovado', capture: CAPTURE });
    await changeTo({ status: 'cita_confirmada' });
    const undone = docsOf({ model: 'ClienteCredito' })[0];
    await changeTo({ status: 'renovado' });
    const [profile] = docsOf({ model: 'ClienteCredito' });
    expect([undone?.nivel, profile?.nivel, profile?.renovaciones, profile?.racha, profile?.numeroCredito]).toStrictEqual([2, 3, 2, 5, '7777']);
    expect(docsOf({ model: 'Credit' }).map((doc) => [doc.numeroCredito, doc.activo])).toStrictEqual([['1234', false], ['7777', true]]);
  });

  it('volver a Renovado con una captura → 400 DATOS_INVALIDOS (ya tiene su crédito capturado)', async () => {
    givenRenewal({ oldCredit: {}, profile: {} });
    await changeTo({ status: 'renovado', capture: CAPTURE });
    await changeTo({ status: 'cita_confirmada' });
    await expect(changeTo({ status: 'renovado', capture: { ...CAPTURE, creditNumber: '8888' } })).rejects.toMatchObject({ status: 400, code: 'DATOS_INVALIDOS' });
  });
});
