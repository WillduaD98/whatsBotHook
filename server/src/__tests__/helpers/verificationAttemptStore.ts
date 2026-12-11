// BD falsa de los intentos fallidos de verificación del flujo de cliente (spec-48 A4, `ClienteVerificationAttempt`) con
// la semántica de Mongo que usa clienteVerification.service: `create` guarda el intento y `countDocuments` cuenta los de
// las formas del teléfono (`waId: { $in }`) más nuevos que el inicio de la ventana (`at: { $gt }`). El `vi.mock` va en
// setup/clientes.setup.ts; cada caso arranca sin intentos. Este archivo NO importa código de la app.
import { vi } from 'vitest';
import type { FakeVerificationAttempt, FakeVerificationAttemptFilter } from './clienteModule.types.js';

/** Intentos fallidos guardados, en orden de creación. */
export const verificationAttempts: FakeVerificationAttempt[] = [];

/** `ClienteVerificationAttempt.create`: guarda el intento. */
const create = vi.fn((doc: FakeVerificationAttempt) => {
  verificationAttempts.push({ waId: doc.waId, at: doc.at });
  return Promise.resolve(doc);
});

/** `ClienteVerificationAttempt.countDocuments`: los del teléfono (cualquiera de sus formas) dentro de la ventana. */
const countDocuments = vi.fn((filter: FakeVerificationAttemptFilter) =>
  Promise.resolve(
    verificationAttempts.filter((attempt) => filter.waId.$in.includes(attempt.waId) && attempt.at.getTime() > filter.at.$gt.getTime()).length
  )
);

/** Módulo falso de models/ClienteVerificationAttempt.js. */
export const fakeVerificationAttemptModule = { ClienteVerificationAttempt: { create, countDocuments } };

/** Sin intentos guardados. */
export function resetVerificationAttempts(): void {
  verificationAttempts.length = 0;
  create.mockClear();
  countDocuments.mockClear();
}
