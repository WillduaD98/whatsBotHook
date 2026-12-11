// Schemas de Zod de lo que manda el servidor a la pantalla "Embudo" (spec-14): el tablero de una pestaña (con la
// solicitud de atención en sus tarjetas), la ficha de una persona (historial, "Datos del prospecto", su solicitud
// de crédito, su conversación y sus bloqueos), la respuesta de "Mover a…" y el aviso de morosos detectados (spec-35).
// Sus types salen con `z.output` en types/funnel.types.ts y types/funnelDetail.types.ts.
// Las listas de etapas y motivos son las del servidor (shared/funnel.constants.ts): aquí solo sirven para revisar la
// respuesta y ponerles texto; qué movimientos se permiten lo decide el servidor (`allowedMoves`). Sin topes `.max()`:
// lo que manda el servidor no se limita (CLAUDE.md §4).
import { z } from 'zod';
import { changeActorSchema, liveActorKindSchema } from './changeActor.schema';
import {
  autoBlockNoticeActionSchema,
  contactBlockAttentionSchema,
  contactBlockChangeSchema,
  contactBlockDtoSchema,
  contactBlockReasonSchema
} from './contactBlock.schema';
import { conversationDtoSchema } from './conversation.schema';
import { coverageKindSchema, geoPointSchema } from './coverage.schema';
import { businessAgeSchema, openDaysSchema, prospectApplicationFieldsSchema } from './prospect.schema';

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

/**
 * Motivos de Perdido que se pueden poner con "Mover a…", en el orden de sus columnas: los 4 del bot y los 4 que pone
 * el equipo ("No cumplió condiciones", spec-38). Es la lista del servidor (`FUNNEL_BOT_LOST_REASONS` y
 * `FUNNEL_PANEL_LOST_REASONS`); el panel la escribe solo aquí.
 */
export const funnelManualLostReasonSchema = z.enum([
  'SIN_COBERTURA',
  'SIN_NEGOCIO',
  'NO_ACEPTO_AVISO',
  'ABRE_POCOS_DIAS',
  'RECHAZADO_BURO',
  'NO_CUMPLE_CONDICIONES',
  'DESISTIO',
  'NO_CONTESTA'
]);

/**
 * Todos los motivos de Perdido, en el orden de la pestaña Perdidos: los de "Mover a…" y los 2 del bloqueo (spec-35),
 * que solo pone "Bloquear".
 */
export const funnelLostReasonSchema = z.enum([...funnelManualLostReasonSchema.options, ...contactBlockReasonSchema.options]);

/** Pestañas del tablero. */
export const funnelTabSchema = z.enum(['prospectos', 'perdidos', 'clientes', 'asesor']);

/** Clave de una columna: una etapa, un motivo de Perdido, los clientes cargados o la de asesor. */
export const funnelColumnKeySchema = z.enum([
  ...funnelStageSchema.options,
  ...funnelLostReasonSchema.options,
  'CLIENTES_CARGADOS',
  'ASESOR'
]);

/** Quién mueve normalmente una columna: el bot o el equipo desde el panel (las clases de quién mueve hoy). */
export const funnelMoverSchema = liveActorKindSchema;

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
 * La marca "Por confirmar" de la tarjeta (spec-36): solo viene si su solicitud está POR_CONFIRMAR y no está en
 * Perdido; trae su último mensaje (ISO, o `null` si no se sabe) para contar las 24 h.
 */
export const funnelPendingConfirmationSchema = z.object({
  lastUserInteractionAt: z.string().nullable()
});

/**
 * Una tarjeta del tablero. Sin persona en el embudo (`leadId` null) no tiene etapa ni movimientos; `conversationId`
 * es el de su conversación (null si nunca ha escrito); `attention` solo viene si está en "Atención personalizada";
 * `lastMessage`, solo en "Solicitud completa" y "Cita agendada" (spec-30); `block`, su bloqueo activo para el sello
 * rojo (spec-35; null si no está bloqueado); `blockAttention`, su marca de atención (moroso desbloqueado a mano; null
 * si no la tiene); `pendingConfirmation`, su marca "Por confirmar" (spec-36; null si no la lleva).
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
  lastMessage: funnelLastMessageSchema.nullable(),
  block: contactBlockDtoSchema.nullable(),
  blockAttention: contactBlockAttentionSchema.nullable(),
  pendingConfirmation: funnelPendingConfirmationSchema.nullable()
});

/** Una columna: su clave, cuántas hay en total, quién la mueve y sus primeras tarjetas. */
export const funnelColumnSchema = z.object({
  key: funnelColumnKeySchema,
  count: z.number().int().nonnegative(),
  movedBy: funnelMoverSchema.nullable(),
  items: z.array(funnelCardSchema)
});

/**
 * Respuesta de `GET /api/funnel?tab=…`: la pestaña, el contador de cada pestaña, cuántas tarjetas de la pestaña van
 * "Por confirmar" (spec-36, contadas en el servidor sin el tope por columna) y sus columnas.
 */
export const funnelBoardSchema = z.object({
  tab: funnelTabSchema,
  tabCounts: z.object({
    prospectos: z.number().int().nonnegative(),
    perdidos: z.number().int().nonnegative(),
    clientes: z.number().int().nonnegative(),
    asesor: z.number().int().nonnegative()
  }),
  pendingConfirmationCount: z.number().int().nonnegative(),
  columns: z.array(funnelColumnSchema)
});

/** Un cambio del historial; `username` solo si lo movió el equipo. */
export const funnelStageChangeSchema = z.object({
  from: funnelStageSchema.nullable(),
  to: funnelStageSchema,
  lostReason: funnelLostReasonSchema.nullable(),
  actor: changeActorSchema,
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
  status: z.enum(['PENDING', 'SENT', 'FAILED', 'EXPIRED', 'CANCELLED']),
  at: z.string(),
  attempts: z.number().int().nonnegative(),
  maxAttempts: z.number().int().positive(),
  errorCode: z.string().nullable(),
  errorMeaning: z.string().nullable(),
  errorSubcode: z.number().int().nullable(),
  errorDetail: z.string().nullable()
});

/**
 * La solicitud en la ficha (spec-31): sus campos (salen de su schema, sin repetirlos), si se puede confirmar la
 * cita (solo cuando está por confirmar) y si se puede reagendar (spec-45: cita confirmada y en "Cita agendada").
 */
export const funnelApplicationSchema = prospectApplicationFieldsSchema.extend({ canConfirm: z.boolean(), canReschedule: z.boolean() });

/** Frecuencia de pago capturada al pasar a Crédito colocado (spec-46). */
export const placedFrequencySchema = z.enum(['SEMANAL', 'DIARIO']);

/** Monto autorizado (pesos enteros) y frecuencia como salen en la ficha (spec-46). */
export const funnelPlacedSchema = z.object({ amount: z.number(), frequency: placedFrequencySchema });

/**
 * Respuesta de la ficha (`GET /api/funnel/:id`, `GET /api/funnel/conversation/:conversationId`) y de `POST
 * /api/funnel/:id/move`: la tarjeta, su historial, "Datos del prospecto" y su solicitud (los dos null si nunca fue
 * prospecto), el monto y la frecuencia de cuando se colocó (spec-46; null si nunca), su conversación para el chat
 * (null si no ha escrito), sus eventos a Meta y sus bloqueos y desbloqueos (spec-35; los dos siempre vienen, `[]` si
 * no hay). También es la respuesta de "Bloquear" y "Desbloquear".
 */
export const funnelLeadDetailSchema = z.object({
  card: funnelCardSchema,
  history: z.array(funnelStageChangeSchema),
  answers: funnelProspectAnswersSchema.nullable(),
  application: funnelApplicationSchema.nullable(),
  placed: funnelPlacedSchema.nullable(),
  conversation: conversationDtoSchema.nullable(),
  metaEvents: z.array(metaEventDtoSchema),
  blockHistory: z.array(contactBlockChangeSchema)
});

/**
 * Respuesta de `GET /api/funnel-blocks/auto-notice` (spec-35): cuántos morosos detectó el sistema y, de cada uno, lo
 * que hizo (`ATTENTION` = "no bloqueado") y su tarjeta.
 */
export const autoBlockNoticeSchema = z.object({
  total: z.number().int().nonnegative(),
  items: z.array(z.object({ action: autoBlockNoticeActionSchema, card: funnelCardSchema }))
});
