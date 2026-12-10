// "Quién hizo un cambio" (spec-35 ronda 2): el mapper puro mappers/changeActor.mapper.ts y el sub-schema compartido
// (models/ChangeActorSchema.ts) tal como lo usan los dos historiales inmutables, sin BD (se lee el schema). Esperados:
// - spec-14: el historial del embudo acepta bot, panel y el acomodo inicial (MIGRACION); el usuario sale del token y
//   solo existe si fue el panel; el panel lo recibe con `username: null` cuando no fue el panel;
// - spec-35 ("Auditoría"; "Conductas declaradas": el historial del bloqueo guarda su propio actor, BOT|PANEL, sin
//   MIGRACION): el del bloqueo solo acepta bot y panel;
// - §18/§21: los dos historiales son inmutables (ningún campo del actor se puede cambiar después).
import { describe, expect, it } from 'vitest';
import { panelActor, toChangeActorDto } from '../mappers/changeActor.mapper.js';
import { ContactBlockChange } from '../models/ContactBlockChange.js';
import { FunnelStageChange } from '../models/FunnelStageChange.js';
import type { ActorFieldsOfInput } from './helpers/contactBlockTest.types.js';

describe('changeActor.mapper', () => {
  it('panelActor: el usuario del panel, con su nombre', () => {
    expect(panelActor({ username: 'panel-embudo' })).toStrictEqual({ kind: 'PANEL', username: 'panel-embudo' });
  });

  it.each([
    [{ kind: 'PANEL', username: 'panel-embudo' }, { kind: 'PANEL', username: 'panel-embudo' }],
    [{ kind: 'BOT' }, { kind: 'BOT', username: null }],
    [{ kind: 'MIGRACION', username: undefined }, { kind: 'MIGRACION', username: null }],
    [{ kind: 'BOT', username: null }, { kind: 'BOT', username: null }]
  ] as const)('toChangeActorDto(%j) → %j', (actor, expected) => {
    expect(toChangeActorDto({ actor })).toStrictEqual(expected);
  });
});

/** Lo que fija el sub-schema del actor: clases, obligatoria, inmutable; usuario opcional e inmutable; ¿tiene `_id`? */
function actorFieldsOf(input: ActorFieldsOfInput) {
  const kind = input.schema.path('actor.kind').options;
  const username = input.schema.path('actor.username').options;
  return {
    kinds: kind.enum,
    kindRequired: kind.required,
    kindImmutable: kind.immutable,
    usernameRequired: username.required,
    usernameImmutable: username.immutable,
    hasOwnId: input.schema.path('actor._id') !== undefined
  };
}

const ACTOR_FIELDS = { kindRequired: true, kindImmutable: true, usernameRequired: undefined, usernameImmutable: true, hasOwnId: false };

describe('el actor en los historiales inmutables', () => {
  it('FunnelStageChange (embudo): bot, panel y el acomodo inicial', () => {
    expect(actorFieldsOf({ schema: FunnelStageChange.schema })).toStrictEqual({ ...ACTOR_FIELDS, kinds: ['BOT', 'PANEL', 'MIGRACION'] });
  });

  it('ContactBlockChange (bloqueo): solo bot y panel', () => {
    expect(actorFieldsOf({ schema: ContactBlockChange.schema })).toStrictEqual({ ...ACTOR_FIELDS, kinds: ['BOT', 'PANEL'] });
  });
});
