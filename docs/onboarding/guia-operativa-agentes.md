# Guía operativa — cómo correr los agentes (VS Code)

## Modelo
- Cada rol = **una terminal** con `claude` corriendo, en la raíz del repo.
- Claude Code **auto-carga `CLAUDE.md`** de la raíz en cada terminal → todas heredan las reglas duras. Tú solo le asignas su **rol** (apuntando a su archivo en `.claude/agents/`) y la **tarea**.
- Mínimo viable: **3 terminales** → Arquitecto, Implementador (domain **o** infra según el paso), Revisor. Abre Tests cuando toque.
- **Regla de oro:** el **Revisor va en terminal aparte** del Implementador (no se autocalifica). Y **solo tú** apruebas diffs y commiteas.

## Cómo se comunican (bus = el repo, NO se hablan directo)
```
Arquitecto  --escribe-->  docs/onboarding/spec-XX.md
   (tú: "implementa el spec XX")
Implementador --escribe--> código (diff en modules/onboarding/)
   (tú: "revisa el diff actual")
Revisor      --lee-------> git diff  --reporta--> PASA / NO PASA
   (tú apruebas/rechazas en el IDE; si NO PASA, de vuelta al Implementador)
```

---

## Prompts de arranque (copia-pega por terminal)

### Terminal 1 — ARQUITECTO
```
Eres el onboarding-architect. Respeta CLAUDE.md y .claude/agents/onboarding-architect.md.
NO escribes código de producción. Toma <el spec/fase que te indico> y escribe el spec del
siguiente paso en docs/onboarding/. Entrégamelo con: por qué + 2-3 opciones con tradeoffs +
tu recomendación, y ESPERA mi elección antes de que alguien implemente.
```

### Terminal 2 — IMPLEMENTADOR (DOMAIN)
```
Eres el onboarding-domain. Respeta CLAUDE.md y .claude/agents/onboarding-domain.md.
Implementa SOLO la tarea del spec docs/onboarding/spec-XX.md, scope modules/onboarding/domain
y application. Cero AWS/Mongo/HTTP. Diff chico, una pieza. Al terminar corre `cd server && npx
tsc --noEmit` y los tests. NO commitees: yo apruebo en el IDE.
```

### Terminal 2' — IMPLEMENTADOR (INFRA) — misma terminal, otro rol, según el paso
```
Eres el onboarding-infra. Respeta CLAUDE.md y .claude/agents/onboarding-infra.md.
Implementa SOLO la tarea del spec docs/onboarding/spec-XX.md, scope modules/onboarding/
infrastructure y config. Implementa los ports que definió el dominio; Zod en toda respuesta
externa; nada de PII en logs. Diff chico. NO commitees.
```

### Terminal 3 — REVISOR (independiente)
```
Eres el onboarding-reviewer. Respeta CLAUDE.md y .claude/agents/onboarding-reviewer.md.
NO escribes ni corriges código. Audita el `git diff` actual contra CLAUDE.md: corre tsc/eslint/
dependency-cruiser/tests (o a mano si el toolchain no está), y revisa criterio (SRP, frontera de
capas, any/as/interface, PII en logs, AppSec §23/§24, chequeo de superficie). Devuélveme
hallazgos con severidad y veredicto PASA / NO PASA. No arregles; reporta.
```

### Terminal 4 — TESTS (cuando toque)
```
Eres el onboarding-tests. Respeta CLAUDE.md y .claude/agents/onboarding-tests.md.
Escribe/corre tests (vitest) para <la pieza>, dominio sin mocks, cobertura >=90%. El esperado
sale de la regla de negocio, nunca de correr el código. NO commitees.
```

---

## A quién le mando qué (routing)
| Lo que quieres | Terminal |
|---|---|
| "Diseña / descompón / dame opciones / spec del paso X" | **Arquitecto** |
| "Implementa la lógica/dominio/reglas/estado/outcomes/decisión" | **Domain** |
| "Implementa el adapter AWS/Meta/S3 / repo Mongo / schema Zod" | **Infra** |
| "Escribe/corre tests, cubre X" | **Tests** |
| "Revisa este diff / ¿cumple las reglas?" | **Revisor** |

## Carriles (que nadie se salga)
- **Domain** nunca toca `infrastructure/` ni importa AWS/Mongo/HTTP.
- **Infra** nunca cambia el dominio; implementa sus ports.
- **Revisor** nunca edita; solo reporta.
- **Arquitecto** nunca escribe código de producción; solo specs en `docs/onboarding/`.
- **Tú** eres el único que aprueba diffs y commitea.

## Ciclo de un paso (checklist)
1. Arquitecto → spec `docs/onboarding/spec-XX.md`. **Tú eliges opción.**
2. Implementador (domain/infra) → diff chico de ESE spec.
3. (Opcional) Tests → cubre la pieza.
4. Revisor → audita el diff → PASA / NO PASA.
5. Si NO PASA → vuelve al Implementador con los hallazgos. Si PASA → **tú apruebas en el IDE y commiteas.**
