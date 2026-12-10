// Sub-schema de "quién hizo un cambio" que comparten los historiales inmutables del embudo (FunnelStageChange) y del
// bloqueo de contactos (ContactBlockChange): la clase de actor y, si fue el panel, su usuario. Cada historial dice qué
// clases acepta (el del bloqueo no tiene acomodo inicial).
import mongoose from "mongoose";
import type { ChangeActorSchemaInput, FunnelActorKind } from "../types/changeActor.types.js";

/**
 * Arma el sub-schema del actor con las clases que acepta ese historial. `username` sale del token verificado del panel
 * (§14/§23), nunca de lo que mande el cliente; solo existe cuando la clase es `PANEL`. Inmutable, sin `_id` propio.
 */
export function buildChangeActorSchema<TKinds extends readonly FunnelActorKind[]>(input: ChangeActorSchemaInput<TKinds>) {
  return new mongoose.Schema(
    {
      kind: { type: String, enum: input.kinds, required: true, immutable: true },
      username: { type: String, immutable: true }
    },
    { _id: false }
  );
}
