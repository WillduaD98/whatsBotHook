// Servicio de waId: normaliza números y extrae waId desde el cuerpo del webhook
// Evita duplicación de lógica en rutas/controladores y mejora la reutilización

import { normalizeTo } from "../utils/normalize.js";

// normalizeTo vive en utils/normalize.ts (spec-01 0e); se re-exporta para no cambiar a quien lo importa de aquí.
export { normalizeTo } from "../utils/normalize.js";

// Extrae y normaliza el waId desde el cuerpo estándar del webhook de WhatsApp
export function waIdFromBody(req: any): string {
  const value = req?.body?.entry?.[0]?.changes?.[0]?.value;
  const msg = value?.messages?.[0];
  const status = value?.statuses?.[0];
  const id = String(msg?.from || status?.recipient_id || "unknown");
  return normalizeTo(id);
}
