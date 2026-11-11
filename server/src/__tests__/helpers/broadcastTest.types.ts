// Types de los tests HTTP de broadcast (spec-00-F1 T8a/T8c, spec-01 0c): una sola fuente para los helpers y los
// archivos de test (CLAUDE.md §2). Solo types.

/**
 * Fila de destinatario como la devuelve la BD falsa de `Conversation.find(...).select('waId').lean()`.
 * NO es `BroadcastRecipientLean` (types/broadcast.types.ts) a propósito: allí `waId` es obligatorio (sale del
 * schema), y los tests necesitan filas sin `waId` o con `waId` vacío para probar que el envío las salta.
 */
export type RecipientRow = { waId?: string };

/** Imagen que el test manda en el multipart (bytes reales + MIME declarado + nombre original). */
export type TestImage = { name: string; type: string; bytes: Buffer };

/** Un envío a Meta registrado por los colaboradores falsos, para revisar el orden por destinatario. */
export type SendEvent = { waId: string; kind: 'text' | 'image'; mediaId?: string };

/** Respuesta HTTP leída como texto: status + cuerpo crudo. */
export type HttpText = { status: number; text: string };

/** Cuerpo de respuesta JSON de un endpoint (objeto plano). */
export type JsonBody = Record<string, unknown>;
