// Schemas de Zod de lo que manda el servidor a la pantalla "Embudo" (spec-14): el tablero de una pestaña (con la
// solicitud de atención en sus tarjetas), la ficha de una persona (historial, "Datos del prospecto", su solicitud
// de crédito y su conversación) y la respuesta de "Mover a…". Sus types salen con `z.output` en types/funnel.types.ts y
// types/funnelDetail.types.ts.
// Las listas de etapas y motivos son las del servidor (shared/funnel.constants.ts): aquí solo sirven para revisar la
// respuesta y ponerles texto; qué movimientos se permiten lo decide el servidor (`allowedMoves`). Sin topes `.max()`:
// lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';
import { conversationDtoSchema } from './conversation.schema';
import { coverageKindSchema, geoPointSchema } from './coverage.schema';
import { businessAgeSchema, openDaysSchema, pendingProspectSchema } from './prospect.schema';

/** Etapas del prospecto, en el orden del tablero. */
export const funnelProspectStageSchema = z.enum([
  'NUEVO',
  'CALIFICANDO',
  'SOLICITUD_COMPLETA',
  'CITA_AGENDADA',
  'EN_ANALISIS',
  'APROBADO',
  'CREDITO_COLOCADO'
]);

/** Todas las etapas: las del prospecto y Perdido. */
export const funnelStageSchema = z.enum([...funnelProspectStageSchema.options, 'PERDIDO']);

/** Motivos de Perdido: los 4 del bot y los 3 que pone el equipo, en el orden de la pestaña Perdidos. */
export const funnelLostReasonSchema = z.enum([
  'SIN_COBERTURA',
  'SIN_NEGOCIO',
  'NO_ACEPTO_AVISO',
  'ABRE_POCOS_DIAS',
  'RECHAZADO_BURO',
  'DESISTIO',
  'NO_CONTESTA'
]);

/** Pestañas del tablero. */
export const funnelTabSchema = z.enum(['prospectos', 'perdidos', 'clientes', 'asesor']);

/** Clave de una columna: una etapa, un motivo de Perdido, los clientes cargados o la de asesor. */
export const funnelColumnKeySchema = z.enum([
  ...funnelStageSchema.options,
  ...funnelLostReasonSchema.options,
  'CLIENTES_CARGADOS',
  'ASESOR'
]);

/** Quién mueve normalmente una columna: el bot o el equipo desde el panel. */
export const funnelMoverSchema = z.enum(['BOT', 'PANEL']);

/** Quién hizo un cambio de etapa. */
export const funnelActorKindSchema = z.enum(['BOT', 'PANEL', 'MIGRACION']);

/** Pregunta del bot en la que va el prospecto (la clave; el texto lo pone el panel). */
export const prospectStepSchema = z.enum([
  'HAS_BUSINESS',
  'BUSINESS_AGE',
  'MAIN_ACTIVITY',
  'STATE',
  'OTHER_STATE',
  'CITY',
  'OTHER_CITY',
  'PRIVACY',
  'LOCATION',
  'AMOUNT',
  'TERM',
  'RESULT',
  'BUSINESS_DESCRIPTION',
  'OPEN_DAYS',
  'PHOTOS',
  'FULL_NAME',
  'ADDRESS_PROOF',
  'AWAITING_VISIT',
  'DONE'
]);

/**
 * Lo que contestó como prospecto: monto, plazo, zona, en qué pregunta va y día de la visita (`YYYY-MM-DD`); y su
 * ciudad y zona de cobertura con el punto de su negocio para "Ver en mapa" (spec-32).
 */
export const funnelProspectDetailSchema = z.object({
  amount: z.number().nullable(),
  termWeeks: z.number().nullable(),
  cityName: z.string().nullable(),
  businessDescription: z.string().nullable(),
  coverageKind: coverageKindSchema.nullable(),
  step: prospectStepSchema.nullable(),
  visitDate: z.string().nullable(),
  coverageCityName: z.string().nullable(),
  coverageZoneName: z.string().nullable(),
  businessLocation: geoPointSchema.nullable()
});

/** Estado de una solicitud de atención personalizada: escribiendo su motivo, en espera o sin contestar. */
export const funnelAttentionCardStatusSchema = z.enum(['WRITING', 'QUEUED', 'UNANSWERED']);

/**
 * Un mensaje sin responder (spec-14 A6c): su tipo, su texto o caption (null si no trae: foto, audio…) y cuándo llegó
 * (ISO). La etiqueta de lo que no es texto la pone el panel.
 */
export const funnelPendingMessageSchema = z.object({
  type: z.string(),
  text: z.string().nullable(),
  at: z.string()
});

/**
 * Mensajes sin responder de una conversación (spec-14 A6b/A6c): cuántos, desde cuándo (el más viejo, ISO), el más
 * nuevo (para la tarjeta) y, solo en la ficha, los más nuevos del más viejo al más nuevo.
 */
export const funnelAttentionPendingSchema = z.object({
  count: z.number().int().positive(),
  oldestAt: z.string(),
  last: funnelPendingMessageSchema.omit({ at: true }),
  messages: z.array(funnelPendingMessageSchema).optional()
});

/**
 * La solicitud de atención de una tarjeta (solo en la pestaña "Atención personalizada"): el id de la conversación
 * para "Atendido", nombre y motivo si los dio, desde cuándo espera (ISO), su estado y sus mensajes sin responder
 * (`null` si ya se le respondió).
 */
export const funnelAttentionCardSchema = z.object({
  conversationId: z.string(),
  name: z.string().nullable(),
  reason: z.string().nullable(),
  waitingSince: z.string(),
  status: funnelAttentionCardStatusSchema,
  pending: funnelAttentionPendingSchema.nullable()
});

/**
 * Quién mandó el último mensaje de la conversación y cuándo (ISO), en las tarjetas de "Solicitud completa" y "Cita
 * agendada" (spec-30); el servidor manda `null` en las demás y sin mensajes.
 */
export const funnelLastMessageSchema = z.object({
  from: z.enum(['CLIENT', 'US']),
  at: z.string()
});

/**
 * Una tarjeta del tablero. Sin persona en el embudo (`leadId` null) no tiene etapa ni movimientos; `conversationId`
 * es el de su conversación (null si nunca ha escrito); `attention` solo viene si está en "Atención personalizada";
 * `lastMessage`, solo en "Solicitud completa" y "Cita agendada" (spec-30).
 */
export const funnelCardSchema = z.object({
  leadId: z.string().nullable(),
  conversationId: z.string().nullable(),
  waId: z.string(),
  displayName: z.string().nullable(),
  creditName: z.string().nullable(),
  stage: funnelStageSchema.nullable(),
  lostReason: funnelLostReasonSchema.nullable(),
  stageEnteredAt: z.string().nullable(),
  stale: z.boolean(),
  allowedMoves: z.array(funnelStageSchema),
  campaignKeyword: z.string().nullable(),
  prospect: funnelProspectDetailSchema,
  attention: funnelAttentionCardSchema.nullable(),
  lastMessage: funnelLastMessageSchema.nullable()
});

/** Una columna: su clave, cuántas hay en total, quién la mueve y sus primeras tarjetas. */
export const funnelColumnSchema = z.object({
  key: funnelColumnKeySchema,
  count: z.number().int().nonnegative(),
  movedBy: funnelMoverSchema.nullable(),
  items: z.array(funnelCardSchema)
});

/** Respuesta de `GET /api/funnel?tab=…`: la pestaña, el contador de cada pestaña y sus columnas. */
export const funnelBoardSchema = z.object({
  tab: funnelTabSchema,
  tabCounts: z.object({
    prospectos: z.number().int().nonnegative(),
    perdidos: z.number().int().nonnegative(),
    clientes: z.number().int().nonnegative(),
    asesor: z.number().int().nonnegative()
  }),
  columns: z.array(funnelColumnSchema)
});

/** Un cambio del historial; `username` solo si lo movió el equipo. */
export const funnelStageChangeSchema = z.object({
  from: funnelStageSchema.nullable(),
  to: funnelStageSchema,
  lostReason: funnelLostReasonSchema.nullable(),
  actor: z.object({ kind: funnelActorKindSchema, username: z.string().nullable() }),
  at: z.string()
});

/**
 * "Datos del prospecto" (spec-14 A5): lo que contestó de su lugar, su negocio y su crédito; `null` lo que no
 * contestó. `businessLocation`: el punto de su negocio que mandó por WhatsApp; `outsideChosenCity`: si cayó fuera de la
 * ciudad que eligió (spec-28).
 */
export const funnelProspectAnswersSchema = z.object({
  stateName: z.string().nullable(),
  cityName: z.string().nullable(),
  hasBusiness: z.boolean().nullable(),
  businessDescription: z.string().nullable(),
  businessAge: businessAgeSchema.nullable(),
  isMainActivity: z.boolean().nullable(),
  openDays: openDaysSchema.nullable(),
  amount: z.number().nullable(),
  termWeeks: z.number().nullable(),
  weeklyPayment: z.number().nullable(),
  coverageKind: coverageKindSchema.nullable(),
  businessLocation: geoPointSchema.nullable(),
  outsideChosenCity: z.boolean()
});

/**
 * Un evento a Meta de la persona (spec-17 C1b): nombre, estado, cuándo (ISO), intentos de cuántos, el código guardado
 * con su explicación en español (la arma el servidor; el panel no repite la tabla) y, si Meta los mandó, su subcódigo
 * y su texto ya recortado (spec-29).
 */
export const metaEventDtoSchema = z.object({
  eventName: z.string(),
  status: z.enum(['PENDING', 'SENT', 'FAILED', 'EXPIRED']),
  at: z.string(),
  attempts: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  errorCode: z.string().nullable(),
  errorMeaning: z.string().nullable(),
  errorSubcode: z.number().int().nullable(),
  errorDetail: z.string().nullable()
});

/**
 * La solicitud en la ficha (spec-31): los mismos campos de "Solicitudes por confirmar" (sale de su schema, sin
 * repetirlos) y si se puede confirmar la cita (solo cuando está por confirmar).
 */
export const funnelApplicationSchema = pendingProspectSchema
  .pick({ id: true, fullName: true, flags: true, businessPhotos: true, addressProof: true, lastUserInteractionAt: true })
  .extend({ canConfirm: z.boolean() });

/**
 * Respuesta de la ficha (`GET /api/funnel/:id`, `GET /api/funnel/conversation/:conversationId`) y de `POST
 * /api/funnel/:id/move`: la tarjeta, su historial, "Datos del prospecto" y su solicitud (los dos null si nunca fue
 * prospecto), su conversación para el chat (null si no ha escrito) y sus eventos a Meta (siempre viene; `[]` si no hay).
 */
export const funnelLeadDetailSchema = z.object({
  card: funnelCardSchema,
  history: z.array(funnelStageChangeSchema),
  answers: funnelProspectAnswersSchema.nullable(),
  application: funnelApplicationSchema.nullable(),
  conversation: conversationDtoSchema.nullable(),
  metaEvents: z.array(metaEventDtoSchema)
});
