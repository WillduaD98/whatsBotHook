// BD falsa de la racha en `ClienteCredito` (spec-33) con la semántica de Mongo que usa services/creditStreak.service.ts:
// `updateMany` por número de crédito solo en los perfiles que todavía no tienen la clave del efecto, con un pipeline
// `$set` que cambia la racha (`$add`, `$literal`, `$max`/`$subtract` o la misma racha) y agrega la clave a la lista (con
// su tope). Devuelve `matchedCount`/`modifiedCount` como Mongo. Los `vi.mock` están en setup/cartera.setup.ts. Este
// archivo NO importa código de la app.
import { vi } from 'vitest';
import type {
  EvaluateStreakInput,
  GivenStreakProfileInput,
  StoredPaymentInput,
  StreakProfileFilterFixture,
  StreakProfileFixture,
  StreakProfileUpdateFixture
} from './creditPaymentTest.types.js';

const profiles: StreakProfileFixture[] = [];

/** La racha nueva que calcula Mongo con la expresión del pipeline. */
function evaluateStreak(input: EvaluateStreakInput): number {
  const { racha, expression } = input;
  if (expression === '$racha') return racha;
  if ('$literal' in expression) return expression.$literal;
  if ('$add' in expression) return racha + expression.$add[1];
  return Math.max(expression.$max[0], racha - expression.$max[1].$subtract[1]);
}

/** Los `vi.fn` del modelo; `beforeWrite` deja simular una falla de la BD al escribir la racha. */
export const streakProfileDb = {
  beforeWrite: vi.fn((): void => undefined),
  updateMany: vi.fn((filter: StreakProfileFilterFixture, update: StreakProfileUpdateFixture) => {
    streakProfileDb.beforeWrite();
    const key = filter['streakEffects.key'].$ne;
    const [{ $set }] = update;
    const [{ $concatArrays: [, { $literal: added }] }, kept] = $set.streakEffects.$slice;
    const matching = profiles.filter((profile) => profile.numeroCredito === filter.numeroCredito && !profile.streakEffects.some((applied) => applied.key === key));
    for (const profile of matching) {
      profile.racha = evaluateStreak({ racha: profile.racha, expression: $set.racha });
      profile.streakEffects = [...profile.streakEffects, ...added].slice(kept);
    }
    return Promise.resolve({ acknowledged: true, matchedCount: matching.length, modifiedCount: matching.length });
  })
};

/** Módulo falso de models/ClienteCredito.ts (solo la escritura de la racha). */
export const fakeClienteCreditoStreakModule = { ClienteCredito: streakProfileDb };

/** Cada caso arranca sin perfiles del piloto. */
export function resetStreakProfiles(): void {
  profiles.length = 0;
  for (const fake of Object.values(streakProfileDb)) fake.mockClear();
  streakProfileDb.beforeWrite.mockImplementation(() => undefined);
}

/** Guarda un perfil del piloto de ese crédito con su racha (sin claves aplicadas). */
export function givenStreakProfile(input: GivenStreakProfileInput): void {
  profiles.push({ numeroCredito: input.numeroCredito, racha: input.racha, streakEffects: [] });
}

/** Las rachas de los perfiles de ese crédito, en el orden en que se guardaron. */
export function streaksOf(input: StoredPaymentInput): number[] {
  return profiles.filter((profile) => profile.numeroCredito === input.numeroCredito).map((profile) => profile.racha);
}
