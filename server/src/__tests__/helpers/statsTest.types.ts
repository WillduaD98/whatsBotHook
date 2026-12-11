// Types de los tests de Estadísticas (spec-49 M7: tope del detalle). Solo types (§2).

/** Conversación guardada en la BD falsa de stats.prospects.test.ts: lo que Mongo devolvería con `.lean()` (puede faltar). */
export type FakeStatsConversation = {
  waId: string;
  stage?: string;
  lastIntent?: string;
  verificationStatus?: string;
  lastUserInteractionAt: Date;
  createdAt: Date;
  updatedAt: Date;
};

/** Entrada de `givenConversations` (stats.prospects.test.ts): cuántas conversaciones guardar, una por minuto. */
export type GivenStatsConversationsInput = {
  count: number;
};
