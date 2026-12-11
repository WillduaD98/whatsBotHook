// Qué se escribe en Mongo al agregar o quitar un día inhábil (spec-50 E1, `nonWorkingDayWriteFor`), puro. Esperados de
// las decisiones de E1 y del Arquitecto: agregar guarda AGREGAR, salvo que ya sea inhábil (festivo, fin de semana o ya
// agregado: nada) o un festivo que WD quitó (se borra el cambio); quitar guarda QUITAR solo a un festivo oficial, borra
// un día agregado y no hace nada en cualquier otro caso (ya quitado, o un día que no es oficial: 200 sin cambios).
import { describe, expect, it } from 'vitest';
import { nonWorkingDayWriteFor } from '../mappers/nonWorkingDay.mapper.js';

describe('nonWorkingDayWriteFor', () => {
  it.each([
    { label: 'agregar un día hábil', action: 'ADD', official: false, weekend: false, current: null, write: { kind: 'UPSERT', overrideKind: 'AGREGAR' } },
    { label: 'agregar un festivo oficial', action: 'ADD', official: true, weekend: false, current: null, write: { kind: 'NONE' } },
    { label: 'agregar un fin de semana', action: 'ADD', official: false, weekend: true, current: null, write: { kind: 'NONE' } },
    { label: 'agregar uno ya agregado', action: 'ADD', official: false, weekend: false, current: 'AGREGAR', write: { kind: 'NONE' } },
    { label: 'agregar un festivo que WD quitó', action: 'ADD', official: true, weekend: false, current: 'QUITAR', write: { kind: 'DELETE' } },
    { label: 'quitar un festivo oficial', action: 'REMOVE', official: true, weekend: false, current: null, write: { kind: 'UPSERT', overrideKind: 'QUITAR' } },
    { label: 'quitar uno ya quitado', action: 'REMOVE', official: true, weekend: false, current: 'QUITAR', write: { kind: 'NONE' } },
    { label: 'quitar un día agregado', action: 'REMOVE', official: false, weekend: false, current: 'AGREGAR', write: { kind: 'DELETE' } },
    { label: 'quitar un día hábil que no es oficial', action: 'REMOVE', official: false, weekend: false, current: null, write: { kind: 'NONE' } },
    { label: 'quitar un fin de semana que no es oficial', action: 'REMOVE', official: false, weekend: true, current: null, write: { kind: 'NONE' } }
  ] as const)('$label → $write.kind', ({ action, official, weekend, current, write }) => {
    expect(nonWorkingDayWriteFor({ action, official, weekend, current })).toStrictEqual(write);
  });
});
