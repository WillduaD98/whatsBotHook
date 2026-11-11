# Spec 02 — Sacar `processIncomingMessage` del controller (tests primero)

**Problema (dependency-cruiser, 0d conocidas 1–2):** `processIncomingMessage` (`server/src/controllers/webhookController.ts:142`, ~530 líneas, archivo de 674) es **el corazón del bot**: decide qué hacer con cada WhatsApp que llega (ubicación, botones, imagen, documento, aviso de privacidad, flujos…). Vive en el controller, y el worker de la cola (`services/webhookWorker.service.ts:5`) la importa de ahí → ciclo controller ↔ worker y un service que depende de la capa de entrada (§5). Además viola §7 (entrada delgada) y §8 (tamaño/complejidad).
**Decisión WD (2026-11-11):** "meter primero los tests y luego hacer los cambios grandes". El refactor (fase 2) va **después del deploy**.

## Fase 1a — Inventario de comportamientos (Tests) (✅ aprobado WD, 2026-11-11)
**Entregable:** un documento `docs/onboarding/spec-02-inventario.md` escrito por Tests (Write), **sin código todavía**, con la lista de **cada rama observable** de `processIncomingMessage` y de lo que llama directamente:
- condición de entrada (tipo de mensaje, botón/id, estado de la conversación, flags);
- efecto observable (qué se guarda en BD, qué se manda por WhatsApp y con qué plantilla/texto, qué flujo se invoca, qué se descarga);
- línea(s) del código.
Marcar qué ramas **ya** tienen test (`app.webhook.test.ts`, `router.service.test.ts`, etc.) y cuáles no. Proponer qué colaboradores se aíslan (WhatsApp/Meta, media, BD) sin mockear la pieza bajo prueba (§13).
**Revisión:** el Arquitecto revisa el inventario y se lo presenta a WD en simple antes de escribir los tests (Fase 1b).

## Fase 1b — Tests de caracterización (Tests) (pendiente del inventario)
## Fase 2 — Mover a un service y partir en piezas (Implementador) (después del deploy)

---
**Resultado Fase 1a (Tests, 2026-11-11):** inventario en `spec-02-inventario.md`: 9 pasos de preparación (P0–P8), 35 ramas en orden (E1–E35), fallos. **0 tests directos** hoy. Propuesta: `processIncomingMessage` real; aislar `whatsapp.service`, `media.service`, `context.service` y `flows/*`; ~45–55 tests en 2–3 archivos.
**Revisión del Arquitecto:** inventario coherente con el código. Rareza 1 **verificada** (`webhookController.ts:313-326`): `exitCandidate` quita espacios y busca `baja` como pedazo → "quiero **baja**r mi pago", "me pueden **baja**r la mensualidad", "mi esposo tra**baja**" → `subscriptionStatus: "NO_SUSCRITO"` + mensaje de baja (E19), si ningún flujo anterior atendió el mensaje. Bug real con impacto en cobranza (el cliente deja de recibir los envíos a suscritos).
**Pendiente WD:** (a) aprobar aislar `flows/*` en 1b; (b) qué hacer con la rareza 1 (y 2–3).

**Decisiones WD (2026-11-11):**
- (a) ✅ aislar `flows/*` en 1b (recomendación aceptada).
- (b) Baja por texto: **desactivarla por ahora** ("no lo estoy utilizando").
- (c) ✅ arreglar las rarezas 2 ("no soy cliente") y 3 ("regres"): "es eso lo estoy usando".

## Fase 1b — Tests de caracterización (Tests) (✅ aprobado WD, 2026-11-11)
Según la sección 6 del inventario: `processIncomingMessage` real con sus puros; aislados `whatsapp.service`, `media.service`, `context.service`, `flows/*` (conservando exports puros con `importOriginal`) y `PRE_SOLICITUD_ENABLED` vía `stubEnv` + `resetModules`. Llamada directa con fixtures por tipo de mensaje. Cubrir P0–P8, E1–E35, fallos (la promesa se rechaza) y la bandera. Fijar el **comportamiento actual**, rarezas incluidas (las ramas E15, E17 y E19 las cambia 1c a continuación). 2–3 archivos ≤300 líneas; `npm run lint` 0 en los archivos de test; typecheck 0.
**Flujo:** Tests → Revisor. **Criterio extra (Revisor):** la pieza bajo prueba no se mockea; cada esperado sale del código/regla, no de correrlo.
**Resultado 1b:** ✅ PASA (Revisor, 2026-11-11). Solo archivos de test (0 de producción; `webhookController.ts` sin diff): `incomingMessage.prep` (25), `.buttons` (29), `.text` (40) + helpers `incomingMessage.types.ts`, `incomingMessageMocks.ts`, `incomingMessageFixtures.ts`; lint 0. Aislamiento = sección 6; la pieza bajo prueba es el controller real (`resetModules` + `deleteModel`). E15/E17/E19 verificados contra el código. **E33 inalcanzable:** `detectIntent` nunca devuelve `FAQ_MENU` (código muerto; se anota para la Fase 2). typecheck 0 · vitest 40 / 743 · orden aleatorio 94/94 · deps:check 0 nuevas.
**R41 (§10):** faltan TSDoc en exports de `incomingMessageFixtures.ts`; agregarlos en 1c.

## Fase 1c — Arreglos de texto (Implementador + Tests) (✅ aprobado WD, 2026-11-11; se despacha tras el PASA de 1b)
1. **Baja por texto desactivada:** constante `UNSUBSCRIBE_BY_TEXT_ENABLED = false` (con TSDoc: desactivada por WD 2026-11-11 porque "bajar el pago"/"trabaja" daban de baja). Con `false`: la rama E19 no actúa y a `handleAsesorFlow` se le pasa `wantsUnsubscribe: false` (no se toca `asesor.flow.ts`). **Se conserva** el cálculo de `wantsUnsubscribe` para seguir bloqueando `wantsSubscribe` (si no, "no suscribir" contiene `suscrib` y **suscribiría** al cliente). Un mensaje como "dame de baja" sigue bajando la escalera (intención normal).
2. **"no soy cliente"** (`isClienteText`, `services/router.service.ts:37`): devuelve `false` si la frase niega ("no soy cliente", "aun/todavia no soy cliente", "no cliente"). "soy cliente", "ya soy cliente", "cliente" siguen en `true`.
3. **"regres"** (E17, `webhookController.ts:492`): solo va al menú si el mensaje completo es `0` o una orden de regresar: `exitCandidate` coincide con `^(regresa|regresar|regreso|regresame)(al)?(menu|inicio)?$`. "me regresaron el pago" ya **no** manda al menú.
**Excepción explícita de alcance (Arquitecto):** `processIncomingMessage` es legado de ~530 líneas que se parte en la Fase 2. En 1c se exige **0 errores nuevos** de lint en `webhookController.ts` (conteo vs HEAD) y que el diff sea mínimo (solo estas 3 reglas); no se evalúa la función completa. `router.service.ts`: `isClienteText` sí cumple completa; subir el import de R40 ya que se toca el archivo.
**Tests:** actualizar **solo** los esperados de E15/E17/E19 y de `isClienteText` según la nueva regla (declararlo), y agregar: "quiero bajar mi pago", "mi esposo trabaja", "dame de baja" → **no** cambia `subscriptionStatus`; "no suscribir" → **no** suscribe; "no soy cliente" → no abre menú cliente; "me regresaron el pago" → no manda al menú; "regresar", "regresar al menú", "0" → menú.
**Flujo:** Implementador → Tests → Revisor. Entra en el deploy.

**Resultado 1c:** ✅ PASA (Revisor, 2026-11-11). `webhookController.ts` diff mínimo: `UNSUBSCRIBE_BY_TEXT_ENABLED = false` y `RETURN_TO_MENU_PATTERN` (con TSDoc) + 3 líneas (asesor `wantsUnsubscribe`, E17, E19); cálculo de `wantsUnsubscribe`/`wantsSubscribe` intacto; `asesor.flow.ts` sin tocar. `router.service.ts`: `isClienteText` = `CLIENTE && !NOT_CLIENTE`; import subido (**R40 cerrado**). Lint vs HEAD: webhookController 61→61, router 5→5 (legado), `isClienteText` 0. Tests: solo el bloque de rarezas (7 → 18 en 3 `describe` "Fase 1c", esperados anteriores en comentario); `router.service.test` +5 casos sin cambiar esperados previos; **R41 cerrado**. typecheck 0 · build 0 · vitest 40 / 759 · lint 0 · deps:check 0 nuevas. **Entra en el deploy.**
**R42 (caso borde, decide WD):** `normalizeText` quita la coma → "No, soy cliente" se lee "no soy cliente" → no abre el menú de cliente (cae a la intención normal).
