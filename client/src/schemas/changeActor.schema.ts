// Schemas de Zod de "quién" que comparten el tablero y los historiales del embudo y del bloqueo de contactos (spec-14,
// spec-35): las clases de quién mueve hoy (bot o equipo), todas las clases de quien hizo un cambio (más el acomodo
// inicial) y el actor de un renglón de historial. Archivo propio para que funnel.schema y contactBlock.schema lo usen
// sin importarse entre sí.
import { z } from 'zod';

/** Quién mueve hoy: el bot o el equipo desde el panel. */
export const liveActorKindSchema = z.enum(['BOT', 'PANEL']);

/** Quién hizo un cambio: el bot, el equipo o el acomodo inicial. */
export const funnelActorKindSchema = z.enum([...liveActorKindSchema.options, 'MIGRACION']);

/** El actor de un renglón de historial; `username` solo si fue el equipo. */
export const changeActorSchema = z.object({ kind: funnelActorKindSchema, username: z.string().nullable() });
