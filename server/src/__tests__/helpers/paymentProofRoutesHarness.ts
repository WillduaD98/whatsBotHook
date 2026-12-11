// Arnés HTTP de las rutas de comprobantes (`/api/payment-proofs*`, proyecto vitest "clientes"): monta el router REAL
// (requireAuth y asyncHandler reales, spec-18 "Quién validó") y el errorHandler de la app sobre express() en un puerto
// efímero. El token se firma en cada petición para `PROOF_PANEL_USER`. Se importa después de los mocks del setup.
import jwt from 'jsonwebtoken';
import type { HttpText } from './broadcastTest.types.js';
import type { DiscardProofInput } from './clienteModule.types.js';
import { testEnv } from './clienteModuleMocks.js';
import { useFreshAppPerCase } from './freshAppServer.js';
import type { HttpPatchInput, HttpQueryInput } from './httpTestServer.types.js';

/** Usuario del token de prueba: quién revisó sale de aquí, nunca del cuerpo. */
export const PROOF_PANEL_USER = 'panel-comprobantes';

/** El router REAL de comprobantes, recién cargado en cada caso (el limitador de intentos arranca vacío, spec-48). */
const testServer = useFreshAppPerCase({ loadRouters: async () => [(await import('../../routes/api/paymentProof.routes.js')).paymentProofRouter] });

/** Encabezado con un token válido de `PROOF_PANEL_USER`. */
function authorization(): string {
  return `Bearer ${jwt.sign({ sub: PROOF_PANEL_USER }, testEnv.JWT_SECRET, { expiresIn: '5m' })}`;
}

/** GET del listado con ese query string. */
export async function getProofs(input: HttpQueryInput): Promise<HttpText> {
  const res = await fetch(`${testServer.baseUrl}/api/payment-proofs?${input.query}`, { headers: { Authorization: authorization() } });
  return { status: res.status, text: await res.text() };
}

/** PATCH JSON de la revisión. */
export async function patchProof(input: HttpPatchInput): Promise<HttpText> {
  const res = await fetch(`${testServer.baseUrl}/api/payment-proofs/${input.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: authorization() },
    body: JSON.stringify(input.body)
  });
  return { status: res.status, text: await res.text() };
}

/** POST de "Descartar" (spec-40): body vacío por omisión; con `withoutToken`, sin el encabezado de sesión. */
export async function discardProof(input: DiscardProofInput): Promise<HttpText> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (!input.withoutToken) headers.Authorization = authorization();
  const res = await fetch(`${testServer.baseUrl}/api/payment-proofs/${input.id}/discard`, {
    method: 'POST',
    headers,
    body: JSON.stringify(input.body ?? {})
  });
  return { status: res.status, text: await res.text() };
}
