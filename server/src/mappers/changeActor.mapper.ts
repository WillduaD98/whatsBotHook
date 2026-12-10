// "Quién hizo un cambio" en los historiales del embudo y del bloqueo de contactos: el actor de un usuario del panel
// (del token verificado, §14) y su forma para el panel. Funciones puras.
import { PANEL_ACTOR_KIND } from "../shared/funnel.constants.js";
import type { ChangeActorDto, ChangeActorDtoInput, PanelActor, PanelActorInput } from "../types/changeActor.types.js";

/** El actor de un usuario del panel, con su nombre del token verificado (nunca de lo que mande el cliente). */
export function panelActor(input: PanelActorInput): PanelActor {
  return { kind: PANEL_ACTOR_KIND, username: input.username };
}

/** Quién hizo un cambio como lo recibe el panel; el usuario solo existe si fue el panel. */
export function toChangeActorDto(input: ChangeActorDtoInput): ChangeActorDto {
  const { actor } = input;
  return { kind: actor.kind, username: actor.username ?? null };
}
