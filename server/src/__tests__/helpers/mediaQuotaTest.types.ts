// Types de la BD falsa de inboundMediaQuota.service.test.ts (spec-48 M6): los mensajes con su peso y la conversación
// con la fecha del último aviso del tope diario.

/** Un mensaje guardado: entrante con su peso, entrante rechazado por el tope (sin peso) o saliente. */
export type QuotaMessageDoc = {
  waId: string;
  direction: 'incoming' | 'outgoing';
  createdAt: Date;
  mediaBytes?: number;
  mediaRejected?: 'DAILY_QUOTA';
  text?: string;
  messageId?: string;
};

/** El `$match` de la suma de lo guardado en las últimas 24 h. */
export type QuotaMessageMatch = {
  waId: { $in: string[] };
  direction: string;
  createdAt: { $gt: Date };
  mediaBytes: { $gt: number };
};

/** El pipeline de la suma: el `$match` y el `$group` del total. */
export type QuotaMessagePipeline = [{ $match: QuotaMessageMatch }, object];

/** La conversación del número con la fecha del último aviso (sin poner = nunca se le avisó). */
export type QuotaConversationDoc = {
  waId: string;
  mediaQuotaNoticeAt?: Date | null;
  lastMessageAt?: Date;
};

/** Filtro de `Conversation.updateOne`: el número y, para reclamar el aviso, `$or` sin aviso o con aviso vencido. */
export type QuotaConversationFilter = {
  waId: string;
  $or?: [{ mediaQuotaNoticeAt: null }, { mediaQuotaNoticeAt: { $lte: Date } }];
};

/** Lo que escribe `Conversation.updateOne`. */
export type QuotaConversationUpdate = {
  $set: Partial<QuotaConversationDoc>;
};

/** La BD falsa del caso. */
export type MediaQuotaDb = {
  messages: QuotaMessageDoc[];
  conversations: QuotaConversationDoc[];
};

/** Entrada de `givenIncomingFile`: un archivo guardado de ese número, hace cuánto y cuánto pesa. */
export type GivenIncomingFileInput = {
  waId: string;
  ageMs: number;
  mediaBytes: number;
};

/** Entrada de `matchesQuota`: el mensaje guardado y el `$match` de la suma. */
export type QuotaMatchInput = {
  doc: QuotaMessageDoc;
  match: QuotaMessageMatch;
};

/** Entrada de `claimable`: la conversación y el filtro con que se reclama el aviso. */
export type QuotaClaimInput = {
  doc: QuotaConversationDoc;
  filter: QuotaConversationFilter;
};
