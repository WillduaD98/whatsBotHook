// Autenticación del webhook de Meta: verifica la firma HMAC `X-Hub-Signature-256` del raw body con el App Secret.
// Es lo que hace que la ruta pública `POST /webhook` solo acepte peticiones de Meta (CLAUDE.md §23/§24).
import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import { env } from "../config/env.js";

/** Compara dos strings en tiempo constante (no revela por timing cuántos caracteres coinciden). Largos distintos → `false`. */
function timingSafeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

/**
 * Middleware de `POST /webhook`: sin header de firma → 403; sin `req.rawBody` → 400; firma distinta del
 * `sha256=<HMAC del raw body con META_APP_SECRET>` → 403; firma válida → `next()`.
 */
export function verifyMetaSignature(req: Request, res: Response, next: NextFunction): void {
  // Header: X-Hub-Signature-256: sha256=...
  const sigHeader = req.header("X-Hub-Signature-256");
  if (!sigHeader) {
    res.sendStatus(403);
    return;
  }

  const rawBody = req.rawBody;
  if (!rawBody) {
    res.sendStatus(400);
    return;
  }

  const expected = "sha256=" + crypto
    .createHmac("sha256", env.META_APP_SECRET)
    .update(rawBody)
    .digest("hex");

  if (!timingSafeEqual(sigHeader, expected)) {
    res.sendStatus(403);
    return;
  }
  next();
}
