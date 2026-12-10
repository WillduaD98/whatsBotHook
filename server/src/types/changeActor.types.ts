// Types de "quién hizo un cambio" que comparten los historiales del embudo (spec-14) y del bloqueo de contactos
// (spec-35): las clases de actor, el actor de hoy (bot o panel), su forma para el panel y las entradas del sub-schema
// y del mapper. Solo types (§2); las listas viven en shared/funnel.constants.ts. No importa otros types del embudo, así
// funnel.types y contactBlock.types lo usan sin cerrar un ciclo.
import type { FUNNEL_ACTOR_KINDS } from "../shared/funnel.constants.js";

/** Clase de quién hizo un cambio: el bot, un usuario del panel o el acomodo inicial. */
export type FunnelActorKind = (typeof FUNNEL_ACTOR_KINDS)[number];

/** Un usuario del panel, con su nombre del token verificado (§14), nunca de lo que mande el cliente. */
export type PanelActor = { kind: "PANEL"; username: string };

/** Quién puede hacer un cambio hoy: el bot o un usuario del panel (el del bloqueo de contactos). */
export type LiveActor = { kind: "BOT" } | PanelActor;

/** Quién hizo un cambio como lo recibe el panel: la clase y el usuario (solo si fue el panel). */
export type ChangeActorDto = {
  kind: FunnelActorKind;
  username: string | null;
};

/** Entrada de `toChangeActorDto`: el actor guardado (el usuario puede faltar si no fue el panel). */
export type ChangeActorDtoInput = {
  actor: { kind: FunnelActorKind; username?: string | null | undefined };
};

/** Entrada de `panelActor`: el nombre del usuario, del token verificado. */
export type PanelActorInput = {
  username: string;
};

/** Entrada de `buildChangeActorSchema`: qué clases de actor acepta el historial. */
export type ChangeActorSchemaInput<TKinds extends readonly FunnelActorKind[]> = {
  kinds: TKinds;
};
