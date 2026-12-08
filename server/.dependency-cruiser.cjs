// dependency-cruiser del server (spec-01 Tarea 0d): revisa con herramienta la frontera de capas de CLAUDE.md §5
// y los ciclos de imports. Capas reales hoy: routes → controllers → services | flows → models;
// puros: mappers, utils, shared, types, errors, config; middleware es entrada.
// El legado vive en .dependency-cruiser-known-violations.json (deps:baseline); deps:check solo falla por violaciones NUEVAS.

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-circular",
      severity: "error",
      comment: "CLAUDE.md §5: module → module es el punto laxo; prohibidos los ciclos de imports (import/no-cycle).",
      from: {},
      to: { circular: true }
    },
    {
      name: "no-inner-to-entry",
      severity: "error",
      comment:
        "CLAUDE.md §5: lo interno (services/flows/models y los puros) no importa de la capa de entrada " +
        "(controllers/routes/middleware). 'module → controllers' está prohibido.",
      from: { path: "^src/(services|flows|models|mappers|utils|shared|types|errors|config)/" },
      to: { path: "^src/(controllers|routes|middleware)/" }
    },
    {
      name: "models-innermost",
      severity: "error",
      comment: "CLAUDE.md §5: el model (Mongoose) es lo más interno; no importa services ni flows.",
      from: { path: "^src/models/" },
      to: { path: "^src/(services|flows)/" }
    },
    {
      name: "pure-no-io",
      severity: "error",
      comment:
        "CLAUDE.md §4/§8: mappers, utils, shared, types y errors son puros (sin BD ni I/O de negocio): " +
        "no importan services, flows ni models. Un `import type` de un model sí se permite (derivar types, §2).",
      from: { path: "^src/(mappers|utils|shared|types|errors)/" },
      to: { path: "^src/(services|flows|models)/", dependencyTypesNot: ["type-only"] }
    },
    {
      name: "onboarding-domain-pure",
      severity: "error",
      comment:
        "CLAUDE.md §16: domain/ y application/ del onboarding son puros; no importan infrastructure/, " +
        "aws-sdk, mongoose, axios ni express. Hoy no hay archivos: queda lista para la fase de onboarding.",
      from: { path: "^src/modules/onboarding/(domain|application)/" },
      to: {
        path: [
          "^src/modules/onboarding/infrastructure/",
          "(^|/)(node_modules/)?(@aws-sdk|aws-sdk|mongoose|axios|express)(/|$)"
        ]
      }
    },
    {
      name: "anthropic-sdk-only-in-adapter",
      severity: "error",
      comment:
        "spec-23 (espíritu §16): el SDK de Anthropic es la frontera del proveedor de IA; solo lo importa su " +
        "adaptador (services/anthropicIntentClassifier.ts). El resto usa IntentClassifierPort.",
      from: { pathNot: "^src/services/anthropicIntentClassifier\\.ts$" },
      to: { path: "(^|/)node_modules/@anthropic-ai/sdk(/|$)" }
    }
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: ["^src/__tests__/", "\\.test\\.ts$", "^src/server\\.ts$"] },
    // Ve los `import type` (para que pure-no-io pueda distinguirlos y para ciclos de solo tipos).
    tsPreCompilationDeps: true,
    // Resuelve los imports ESM `.js` que apuntan a `.ts`.
    tsConfig: { fileName: "tsconfig.json" }
  }
};
