// Firma de Meta para los tests que llegan a POST /webhook por la app real (verifyMetaSignature real): la usan
// app.webhook.test.ts y asyncHandler.test.ts.
import crypto from 'crypto';
import type { MetaSignatureInput } from './appTest.types.js';

/** HMAC-SHA256 del raw body en el formato del header de Meta (`sha256=<hex>`). */
export function sign(input: MetaSignatureInput): string {
  return `sha256=${crypto.createHmac('sha256', input.secret).update(input.body).digest('hex')}`;
}
