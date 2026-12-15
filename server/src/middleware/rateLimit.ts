// Topes de intentos en las rutas (spec-48): cada middleware cuenta en su propia regla (utils/rateLimiter.ts) y, al
// toparse, pasa un `TooManyAttemptsError` (429 `DEMASIADOS_INTENTOS` con los segundos que faltan) al errorHandler y
// deja un evento de seguridad en el log, sin datos personales (solo la regla, §22). Los topes por usuario del panel
// van después de `requireAuth`: la llave es el usuario del token. Revisar y contar es sincrónico.
import type { Request, RequestHandler } from "express";
import { TooManyAttemptsError } from "../errors/RateLimitErrores.js";
import { panelActorOf } from "../mappers/authUser.mapper.js";
import { rateLimitBodyFieldSchema, rateLimitBodySchema } from "../schemas/rateLimit.schema.js";
import type { DoubleClickKeyInput, RateLimitBodyFieldInput, RateLimitMiddlewareInput } from "../types/rateLimit.types.js";
import { createLogger } from "../utils/logger.js";
import { clientTemplateKey, consumeRateLimit } from "../utils/rateLimiter.js";

const log = createLogger("rate-limit");

/** Llave por IP (el login y la carga del CSV, que no tienen usuario o comparten IP). */
export const ipKeyOf: RateLimitMiddlewareInput["keyOf"] = (req) => req.ip ?? "unknown";

/** Llave por usuario del panel, del token verificado (solo después de `requireAuth`). */
export const panelUserKeyOf: RateLimitMiddlewareInput["keyOf"] = (req) => panelActorOf({ authUser: req.authUser });

/** Un tope: cuenta la petición en su regla; si no pasa, 429 con los segundos de esa regla. */
export function rateLimitBy(input: RateLimitMiddlewareInput): RequestHandler {
  const { rule, keyOf } = input;
  return (req, _res, next) => {
    const outcome = consumeRateLimit({ rule, key: keyOf(req), now: Date.now() });
    if (outcome.allowed) return next();
    log.warn("Tope de intentos alcanzado", { rule });
    return next(new TooManyAttemptsError({ rule, retryAfterSeconds: outcome.retryAfterSeconds }));
  };
}

/** Un campo del body como texto (validado con Zod, §17); vacío si no viene o no es texto. */
function readBodyField(input: RateLimitBodyFieldInput): string {
  return rateLimitBodyFieldSchema.parse(rateLimitBodySchema.parse(input.body)[input.field]);
}

/**
 * Llave del doble clic: usuario del panel + acción + cliente (el parámetro de la ruta que lo identifica) y, si se
 * indica, un campo del body que distingue dos acciones válidas seguidas (la etapa de "Mover a…").
 */
function doubleClickKeyOf(input: DoubleClickKeyInput): RateLimitMiddlewareInput["keyOf"] {
  const { action, param, bodyField } = input;
  return (req: Request) => {
    const target = req.params[param] ?? "";
    const extra = bodyField ? `:${readBodyField({ body: req.body, field: bodyField })}` : "";
    return `${panelUserKeyOf(req)}:${action}:${target}${extra}`;
  };
}

/**
 * Plantillas por cliente (3 por hora entre todos los usuarios del panel), en las rutas que traen su WhatsApp en
 * `:waId`. Las que lo conocen hasta leer el crédito o la persona cuentan en su servicio (`consumeClientTemplate`).
 */
const clientTemplatesLimit = rateLimitBy({
  rule: "CLIENT_TEMPLATES",
  keyOf: (req) => clientTemplateKey({ waId: req.params.waId ?? "" })
});

/** Mensajes de WhatsApp por usuario del panel (30 por minuto, sumando todos los clientes). */
export const panelWhatsAppLimit = rateLimitBy({ rule: "PANEL_WHATSAPP", keyOf: panelUserKeyOf });

/** El resto de botones del panel que escriben algo, por usuario (60 por minuto). */
export const panelClicksLimit = rateLimitBy({ rule: "PANEL_CLICKS", keyOf: panelUserKeyOf });

/** La cotización del crédito nuevo al renovar, por usuario (spec-55 E3b): su propio contador, aparte de las escrituras. */
export const renewalQuoteLimit = rateLimitBy({ rule: "RENEWAL_QUOTE", keyOf: panelUserKeyOf });

/** El mismo botón para el mismo cliente, una vez cada 10 s (por usuario del panel). */
export function doubleClickLimit(input: DoubleClickKeyInput): RequestHandler {
  return rateLimitBy({ rule: "DOUBLE_CLICK", keyOf: doubleClickKeyOf(input) });
}

/** Un botón que manda WhatsApp sin plantilla (avisos, chat de botón): WhatsApp por usuario → doble clic. */
export function whatsAppButtonLimits(input: DoubleClickKeyInput): RequestHandler[] {
  return [panelWhatsAppLimit, doubleClickLimit(input)];
}

/** Un botón de plantilla con el cliente en `:waId`: WhatsApp por usuario → doble clic → plantillas por cliente. */
export function templateLimits(input: DoubleClickKeyInput): RequestHandler[] {
  return [...whatsAppButtonLimits(input), clientTemplatesLimit];
}
