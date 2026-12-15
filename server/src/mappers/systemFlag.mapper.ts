// Regla pura de las marcas del sistema (spec-56 E1b-1): cuándo una marca está vigente. Es la única: la comparten los
// barridos, el middleware del 409 y la lectura de la marca.
import type { FlagActiveInput } from "../types/systemFlag.types.js";

/**
 * La marca existe y todavía no vence (`expiresAt > now`). Vencida (sin avance en el tiempo de vida), se ignora: un
 * proceso muerto no deja los barridos parados ni el panel bloqueado. La toma usa el filtro contrario
 * (`expiresAt <= now`) para reemplazarla de forma atómica.
 */
export function isFlagActive(input: FlagActiveInput): boolean {
  const { flag, now } = input;
  return flag !== null && flag.expiresAt.getTime() > now.getTime();
}
