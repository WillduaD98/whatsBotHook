// Types de los tests del catálogo de niveles (spec-55 E1): la BD falsa de `LoyaltyLevel`. Solo types (CLAUDE.md §2).
import type { Types } from 'mongoose';

/** Un nivel guardado en la BD falsa, con los campos del schema (la recompensa vacía es ""). */
export type FakeLoyaltyLevelRow = {
  _id: Types.ObjectId;
  number: number;
  name: string;
  reward: string;
};

/** Lo que el service le pasa a `create` / `insertMany`: número, nombre y, si va, la recompensa. */
export type FakeLoyaltyLevelFields = {
  number: number;
  name: string;
  reward?: string;
};

/** Filtro que usa el service: por número. */
export type FakeLoyaltyLevelFilter = {
  number?: number;
};

/** Actualización que usa el service: `$set` de nombre y recompensa. */
export type FakeLoyaltyLevelUpdate = {
  $set: { name: string; reward: string };
};

/** Entrada de `givenLoyaltyLevel`: el nivel ya guardado antes del caso. */
export type GivenLoyaltyLevelInput = {
  level: FakeLoyaltyLevelFields;
};

/** Entrada de `givenLevelImage` (piloto.services.test.ts, spec-55 E2): la imagen de ese nivel que queda en disco. */
export type GivenLevelImageInput = {
  number: number;
  extension: 'jpg' | 'png';
};

/** Entrada de `givenLevelImage` (renewalHook.manual.routes.test.ts): el nivel cuya imagen queda en disco (PNG). */
export type GivenLevelNumberInput = {
  number: number;
};
