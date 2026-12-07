// Types del envoltorio de handlers de Express (utils/asyncHandler.ts). Viven en `shared/` porque los usa cualquier
// ruta (hoy el webhook). Solo types (§2).
import type { Request, Response } from "express";

/** Handler de una ruta, síncrono o `async` (lo que devuelve no se usa). */
export type RouteHandler = (req: Request, res: Response) => unknown;

/** Entrada de `asyncHandler`: el handler que se envuelve. */
export type AsyncHandlerInput = {
  handler: RouteHandler;
};
