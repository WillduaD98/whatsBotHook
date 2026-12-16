// Schemas de Zod de lo que manda el servidor sobre el catálogo de créditos: una página de `GET /api/credits`, la vista
// previa del CSV (con las filas "Para confirmar", spec-60) y el resumen de `POST /api/credits/upload` (el del catálogo,
// con los pagos ya cubiertos y los avances que se conservaron, spec-41 y spec-42, y el del piloto). Sus types salen con `z.output` en types/credit.types.ts. Sin topes `.max()`: lo
// que manda el servidor no se limita (§4).
import { z } from 'zod';

/** Un crédito del listado: los campos de la tabla más su `id`; `numeroCliente` es `null` si todavía no tiene (spec-56). */
export const creditDtoSchema = z.object({
  id: z.string(),
  numeroCredito: z.string(),
  numeroCliente: z.string().nullable(),
  nombre: z.string(),
  clabe: z.string(),
  referencia: z.string(),
  activo: z.boolean()
});

/** Una página del listado y el total de coincidencias. */
export const creditListSchema = z.object({
  items: z.array(creditDtoSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive()
});

/** Una fila del CSV que no se cargó: su número de fila de datos y el motivo. */
export const creditUploadErrorSchema = z.object({
  fila: z.number().int(),
  motivo: z.string()
});

/** Resumen de una carga (catálogo o piloto): cuántas filas llegaron, se crearon, se actualizaron y se omitieron. */
export const creditLoadSummarySchema = z.object({
  recibidos: z.number().int().nonnegative(),
  insertados: z.number().int().nonnegative(),
  actualizados: z.number().int().nonnegative(),
  omitidos: z.number().int().nonnegative(),
  errores: z.array(creditUploadErrorSchema)
});

/**
 * Una fila "Para confirmar" de la vista previa (spec-60): su NumeroCredito ya existe sin NumeroCliente y WD confirma si
 * es el mismo cliente. `fila` es la fila real del CSV; los WhatsApp son `null` si no hay o no son válidos, y
 * `whatsappCoincide` solo informa.
 */
export const sameClientCandidateSchema = z.object({
  fila: z.number().int(),
  numeroCredito: z.string(),
  numeroCliente: z.string(),
  nombreGuardado: z.string(),
  waIdGuardado: z.string().nullable(),
  nombreCsv: z.string(),
  waIdCsv: z.string().nullable(),
  whatsappCoincide: z.boolean()
});

/**
 * Respuesta de la vista previa del formato nuevo (`POST /api/credits/upload/preview`, spec-56): cuántas filas llegaron,
 * cuántas se rechazan (con fila y motivo), cuántas cambian de número, son nuevas, se actualizan o esperan confirmar
 * "mismo cliente", y esas filas con su pista (spec-60). No se guardó nada.
 */
export const clientNumberPreviewSchema = z.object({
  recibidos: z.number().int().nonnegative(),
  omitidos: z.number().int().nonnegative(),
  errores: z.array(creditUploadErrorSchema),
  migrados: z.number().int().nonnegative(),
  nuevos: z.number().int().nonnegative(),
  actualizados: z.number().int().nonnegative(),
  porConfirmar: z.number().int().nonnegative(),
  filasPorConfirmar: z.array(sameClientCandidateSchema)
});

/**
 * Respuesta de la carga: el resumen del catálogo (con los pagos conservados, spec-41, y los avances conservados porque
 * el archivo traía menos pagos, spec-42) más el del piloto y, con el formato nuevo, cuántos cambiaron de número.
 */
export const creditUploadSummarySchema = creditLoadSummarySchema.extend({
  keptCoveredPayments: z.number().int().nonnegative(),
  keptProgress: z.number().int().nonnegative(),
  piloto: creditLoadSummarySchema,
  // Solo con el formato nuevo (spec-56 E1b): cuántos créditos cambiaron de número. Sin él, es una carga del formato viejo.
  migrados: z.number().int().nonnegative().optional()
});
