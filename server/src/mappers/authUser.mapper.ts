// Quién hace una petición del panel (spec-10 y spec-12): el usuario que dejó `requireAuth` a partir del token
// verificado, nunca un dato que mande el cliente (§14/§23). Puro.
import type { AuthUserInput } from "../types/auth.types.js";

/**
 * Nombre del usuario del panel que hace el cambio, para guardar quién lo hizo. Si falta es falla nuestra (la ruta no
 * pasó por `requireAuth`) → error genérico, 500.
 */
export function panelActorOf(input: AuthUserInput): string {
  if (!input.authUser) throw new Error("Ruta del panel sin requireAuth");
  return input.authUser.username;
}
