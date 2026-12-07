// Tests puros de utils/schemaIssues.ts (spec-08, decisión A de WD): un error de Zod se reduce a lo que se puede loguear,
// { code, path } por problema (ruta unida con "."; vacía si el problema es del valor completo). Regla dura (§18, §22):
// NUNCA sale el `message` de Zod ni el valor recibido, que pueden traer teléfonos o textos del cliente.
import { z } from 'zod';
import { describe, expect, it } from 'vitest';
import { toSchemaIssueFields } from '../utils/schemaIssues.js';

/** Valor del cliente que jamás debe aparecer en lo que se loguea. */
const CLIENT_VALUE = '5215512345678-VALOR-DEL-CLIENTE';

/** Respuesta de un envío como la espera el bot: messages[].id. */
const sendResponseSchema = z.object({ messages: z.array(z.object({ id: z.string().min(1) })).min(1) });

describe('toSchemaIssueFields', () => {
  it('campo anidado con tipo equivocado → su código y la ruta unida con "."', () => {
    const parsed = sendResponseSchema.safeParse({ messages: [{ id: 5215512345678 }] });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(toSchemaIssueFields({ error: parsed.error })).toStrictEqual([{ code: 'invalid_type', path: 'messages.0.id' }]);
  });

  it('varios problemas → uno por cada uno, en el orden del schema', () => {
    const schema = z.object({ waId: z.string(), text: z.string().max(3) });
    const parsed = schema.safeParse({ waId: { valor: CLIENT_VALUE }, text: CLIENT_VALUE });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(toSchemaIssueFields({ error: parsed.error })).toStrictEqual([
      { code: 'invalid_type', path: 'waId' },
      { code: 'too_big', path: 'text' }
    ]);
  });

  it('el valor completo no es lo esperado → ruta vacía', () => {
    const parsed = sendResponseSchema.safeParse(CLIENT_VALUE);
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    expect(toSchemaIssueFields({ error: parsed.error })).toStrictEqual([{ code: 'invalid_type', path: '' }]);
  });

  it('nunca trae el message de Zod ni el valor recibido', () => {
    const schema = z.object({ text: z.string().max(3), tipo: z.enum(['hoy', 'antes']) });
    const parsed = schema.safeParse({ text: CLIENT_VALUE, tipo: CLIENT_VALUE });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const fields = toSchemaIssueFields({ error: parsed.error });
    const logged = JSON.stringify(fields);
    expect(logged).not.toContain(CLIENT_VALUE);
    for (const issue of parsed.error.issues) expect(logged).not.toContain(issue.message);
    expect(fields.every((field) => Object.keys(field).join(',') === 'code,path')).toBe(true);
  });
});
