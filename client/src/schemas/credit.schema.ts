// Schemas de Zod de lo que manda el servidor sobre el catálogo de créditos: una página de `GET /api/credits` y el
// resumen de `POST /api/credits/upload` (el del catálogo, con los pagos ya cubiertos y los avances que se conservaron,
// spec-41 y spec-42, y el del piloto). Sus types salen con `z.output` en types/credit.types.ts. Sin topes `.max()`: lo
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
 * Respuesta de la vista previa del formato nuevo (`POST /api/credits/upload/preview`, spec-56): cuántas filas llegaron,
 * cuántas se rechazan (con fila y motivo) y cuántas cambian de número, son nuevas o se actualizan. No se guardó nada.
 */
export const clientNumberPreviewSchema = z.object({
  recibidos: z.number().int().nonnegative(),
  omitidos: z.number().int().nonnegative(),
  errores: z.array(creditUploadErrorSchema),
  migrados: z.number().int().nonnegative(),
  nuevos: z.number().int().nonnegative(),
  actualizados: z.number().int().nonnegative()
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
