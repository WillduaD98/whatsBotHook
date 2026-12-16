/**
 * Arma la app Express: headers de seguridad, CORS, estáticos públicos de marketing (el disco de media y, de respaldo,
 * la copia del repo, spec-61), body parser con raw body (firma de Meta), rutas y fallback de la SPA del panel.
 */
import express, { type Express, type RequestHandler } from "express";
import cors from "cors";
import path from "path";
import fs from "fs";
import { webhookRouter } from "./routes/webhook.routes.js";
import { repoUploadsPath, uploadsPath } from "./config/paths.js";
import { repoRoot } from "./config/roots.js";
import { errorHandler } from "./middleware/errorHandler.js";
import { PUBLIC_UPLOAD_SUBDIRS, REPO_FALLBACK_UPLOAD_SUBDIRS } from "./shared/uploads.constants.js";
import type { ClientSpaMountInput, PublicUploadDirsInput, PublicUploadsMountInput } from "./types/path.types.js";
import { resolveCorsOrigin } from "./utils/corsOrigin.js";

/** Las subcarpetas que tienen copia en el repo, para buscarlas rápido. */
const REPO_FALLBACK_SUBDIRS: ReadonlySet<string> = new Set(REPO_FALLBACK_UPLOAD_SUBDIRS);

/** Headers de seguridad comunes a toda respuesta (§24). */
const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production") {
    res.setHeader("Strict-Transport-Security", "max-age=15552000; includeSubDomains");
  }
  next();
};

/**
 * Las carpetas que sirven una subcarpeta pública, en orden: primero la del disco (la que se escribe, gana) y, si tiene
 * copia en el repo y es otra carpeta, la del repo de respaldo (spec-61). Sin MEDIA_ROOT las dos raíces son la misma y
 * se monta una sola vez.
 */
function publicUploadDirs(input: PublicUploadDirsInput): string[] {
  const diskDir = path.join(input.uploadsPath, input.subdir);
  const repoDir = path.join(input.repoUploadsPath, input.subdir);
  return REPO_FALLBACK_SUBDIRS.has(input.subdir) && repoDir !== diskDir ? [diskDir, repoDir] : [diskDir];
}

/**
 * Monta como estático solo las subcarpetas de marketing (allowlist); si un archivo no está en el disco, sigue a la
 * copia del repo, de solo lectura. La raíz de `/uploads` queda sin montar → 404 (spec-00-F1 T3, §23).
 */
function mountPublicUploads(input: PublicUploadsMountInput): void {
  for (const subdir of PUBLIC_UPLOAD_SUBDIRS) {
    const dirs = publicUploadDirs({ uploadsPath: input.uploadsPath, repoUploadsPath: input.repoUploadsPath, subdir });
    input.app.use(`/uploads/${subdir}`, ...dirs.map((dir) => express.static(dir)));
  }
}

/**
 * Sirve el build del panel (`client/dist`) y hace fallback a `index.html` para rutas de la SPA.
 * Excluye `/api`, `/webhook`, `/uploads` y `/health` para que nunca respondan el HTML.
 */
function mountClientSpa(input: ClientSpaMountInput): void {
  const { app } = input;
  const clientDistPath = path.join(repoRoot, "client/dist");
  const clientIndexHtmlPath = path.join(clientDistPath, "index.html");
  if (!fs.existsSync(clientIndexHtmlPath)) return;

  app.use(express.static(clientDistPath));
  app.get("*", (req, res, next) => {
    if (req.method !== "GET") return next();
    if (req.path.startsWith("/api") || req.path.startsWith("/webhook") || req.path.startsWith("/uploads") || req.path.startsWith("/health")) {
      return next();
    }
    const accept = req.header("accept") || "";
    if (!accept.includes("text/html")) return next();
    return res.sendFile(clientIndexHtmlPath);
  });
}

/** Crea la app Express completa (sin escuchar puerto); `index.ts` la arranca y los tests la usan con supertest. */
export function createApp(): Express {
  const app = express();

  app.disable("x-powered-by");
  if (process.env.TRUST_PROXY === "1") app.set("trust proxy", 1);

  app.use(securityHeaders);

  // CORS_ORIGIN es el nombre legado de la variable; CORS_ORIGINS tiene prioridad.
  const corsOrigins = process.env.CORS_ORIGINS || process.env.CORS_ORIGIN;
  app.use(cors({ origin: resolveCorsOrigin(corsOrigins, process.env.NODE_ENV) }));

  // Marketing público (allowlist): el disco y, de respaldo, la copia del repo; la raíz de /uploads no se sirve.
  mountPublicUploads({ app, uploadsPath, repoUploadsPath });

  // Necesitamos raw body para la firma de Meta
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        Object.assign(req, { rawBody: buf });
      },
      limit: "1mb"
    })
  );

  app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
  });
  app.use("/", webhookRouter);
  mountClientSpa({ app });

  // Va al final: recibe lo que las rutas mandan con next(err).
  app.use(errorHandler);

  return app;
}
