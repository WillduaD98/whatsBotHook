// El 409 de "carga de créditos en curso" en las rutas del panel que escriben por número de crédito (spec-56 E1b-1,
// middleware/creditsUploadLock.ts), sobre los routers REALES con requireAuth (proyecto "clientes", marca en
// helpers/systemFlagStore.ts). Esperados del spec ("Notas del Revisor" 3, "Más escritores durante la carga" y su borde
// de marca vencida, "Bordes de E1b" 4, texto aprobado por WD):
// - con la marca vigente, cada ruta de escritura responde 409 con el texto literal y su código, sin llegar a la ruta;
// - con la marca vencida o sin marca, la ruta sigue como hoy (no 409; lo de hoy lo cubren sus propios tests);
// - las lecturas de la Cartera y la vista previa siguen abiertas; sin token, primero el 401;
// - si la marca no se puede leer → 500 con el mensaje seguro.
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// Las rutas de la Cartera leen y escriben la cartera y los días inhábiles: sus BD falsas de siempre (como sus propios
// tests), para que una petición que pasa el 409 llegue a su ruta sin colgarse.
const board = await vi.hoisted(async () => import('./helpers/creditPaymentMocks.js'));
vi.mock('../models/CreditPayment.js', () => board.fakeCreditPaymentModule);
const days = await vi.hoisted(async () => import('./helpers/nonWorkingDayStore.js'));
vi.mock('../models/NonWorkingDayOverride.js', () => days.fakeNonWorkingDayModule);

import { apiRequest } from './helpers/apiRequest.js';
import { testEnv } from './helpers/clienteModuleMocks.js';
import './helpers/clienteQuietReset.js';
import { useFreshAppPerCase } from './helpers/freshAppServer.js';
import { parseJson } from './helpers/json.js';
import type { PanelRequestInput } from './helpers/panelRoutes.types.js';
import { failSystemFlagRead, givenSystemFlag } from './helpers/systemFlagStore.js';
import type { UploadInProgressInput } from './helpers/systemFlagStoreTest.types.js';

beforeEach(() => {
  board.resetCreditPaymentDb();
  days.resetNonWorkingDays();
});

const IN_PROGRESS = { message: 'Hay una carga de créditos en curso. Espera unos minutos e intenta de nuevo.', code: 'CARGA_EN_CURSO' };
const PROOF_ID = '64b7f0c2a1b2c3d4e5f60718';

const testServer = useFreshAppPerCase({
  loadRouters: async () => [
    (await import('../routes/api/portfolio.routes.js')).portfolioRouter,
    (await import('../routes/api/credits.routes.js')).creditsRouter,
    (await import('../routes/api/paymentProof.routes.js')).paymentProofRouter,
    (await import('../routes/api/messages.routes.js')).messagesRouter,
    (await import('../routes/api/piloto.routes.js')).pilotoRouter
  ]
});

/** Petición con un token válido del panel (o sin token si `authorization` es null). */
function request(input: PanelRequestInput) {
  const token = jwt.sign({ sub: 'panel-tester' }, testEnv.JWT_SECRET, { expiresIn: '5m' });
  const authorization = input.authorization === undefined ? `Bearer ${token}` : input.authorization;
  return apiRequest({ ...input, baseUrl: testServer.baseUrl, authorization });
}

/** Otra carga tiene la marca: vigente 10 min más, o vencida hace 1 s. */
function givenUploadInProgress(input: UploadInProgressInput): void {
  const expiresAt = new Date(Date.now() + (input.active ? 10 * 60_000 : -1_000));
  givenSystemFlag({ flag: { key: 'CREDITS_UPLOAD', ownerId: 'otra-carga', expiresAt } });
}

/** Las rutas de escritura que llevan el 409 (Cartera, carga del CSV, comprobantes, citas y envíos desde el chat). */
const WRITE_ROUTES: PanelRequestInput[] = [
  { method: 'POST', path: '/portfolio/non-working-days', json: { day: '2026-12-24' } },
  { method: 'DELETE', path: '/portfolio/non-working-days/2026-12-24' },
  { method: 'POST', path: '/portfolio/1234/physical-payment', json: { dueDay: '2026-12-07', paidOn: '2026-12-08', amount: 750 } },
  { method: 'PATCH', path: '/portfolio/1234/amount', json: { dueDay: '2026-12-07', amount: 750 } },
  { method: 'POST', path: '/portfolio/1234/reminder', json: { dueDay: '2026-12-07' } },
  { method: 'PATCH', path: '/portfolio/1234/phone', json: { waId: '525512345678' } },
  { method: 'PUT', path: '/portfolio/1234/agreement', json: {} },
  { method: 'PUT', path: '/portfolio/1234/reminder-benefit', json: {} },
  { method: 'POST', path: '/credits/upload', json: {} },
  { method: 'PATCH', path: `/payment-proofs/${PROOF_ID}`, json: { status: 'validado', monto: 750 } },
  { method: 'PATCH', path: `/piloto/citas/${PROOF_ID}/status`, json: {} },
  { method: 'PATCH', path: `/piloto/citas/${PROOF_ID}/date`, json: {} },
  { method: 'POST', path: '/chats/5215512345678/payment-reminder', json: { tipo: 'hoy' } },
  { method: 'POST', path: '/chats/5215512345678/piloto-template', json: {} }
];

describe('rutas de escritura · carga de créditos en curso', () => {
  it.each(WRITE_ROUTES)('$method $path con la marca vigente → 409 con el texto de WD', async (route) => {
    givenUploadInProgress({ active: true });
    const res = await request(route);
    expect([res.status, parseJson(res.text)]).toStrictEqual([409, IN_PROGRESS]);
  });

  it.each(WRITE_ROUTES)('$method $path con la marca vencida → no 409 (sigue como hoy)', async (route) => {
    givenUploadInProgress({ active: false });
    expect((await request(route)).status).not.toBe(409);
  });

  it.each(WRITE_ROUTES)('$method $path sin marca → no 409', async (route) => {
    expect((await request(route)).status).not.toBe(409);
  });
});

describe('lo que sigue abierto y el orden', () => {
  it.each([
    { method: 'GET', path: '/portfolio?tab=today' },
    { method: 'POST', path: '/credits/upload/preview', json: {} }
  ] satisfies PanelRequestInput[])('$method $path con la marca vigente → no 409 (no escribe)', async (route) => {
    givenUploadInProgress({ active: true });
    expect((await request(route)).status).not.toBe(409);
  });

  it('sin token y con la marca vigente → primero el 401', async () => {
    givenUploadInProgress({ active: true });
    expect((await request({ method: 'POST', path: '/portfolio/1234/reminder', json: {}, authorization: null })).status).toBe(401);
  });

  it('la marca no se puede leer → 500 con el mensaje seguro', async () => {
    failSystemFlagRead({ error: new Error('connection lost') });
    const res = await request({ method: 'POST', path: '/portfolio/1234/reminder', json: { dueDay: '2026-12-07' } });
    expect([res.status, parseJson(res.text)]).toStrictEqual([500, { message: 'Error interno del servidor' }]);
  });
});
