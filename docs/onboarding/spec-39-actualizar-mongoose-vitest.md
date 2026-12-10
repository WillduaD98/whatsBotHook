# spec-39 — Actualizar mongoose (8 → 9) y vitest (3 → 4) para quitar los críticos de `npm audit`

**Estado:** APROBADO por WD (2026-12-10: "1.- sí, 2.- sí, 3.- 8.0.4"). Aprueba instalar mongoose 9.13.4 y vitest 4.1.12; su `MONGODB_URI` SÍ es `mongodb+srv://` (el crítico de SRV aplica); Atlas está en 8.0.4. Va en un commit propio, después del commit de spec-35 a spec-38, para poder revertirlo solo.

## Por qué

WD (2026-12-10): "con el 3, siento es prioridad" (la actualización de mongoose por los avisos críticos).

`npm audit` en `server/` (2026-12-10): 4 críticos y 1 moderado.

## Exposición real (reporte del especialista en librerías, con fuentes)

- **GHSA-qmhq-mh7j-xr7c, crítico:** el registro SRV puede desviar el tráfico de la base a otro servidor.
  - Solo aplica si `MONGODB_URI` empieza con `mongodb+srv://`, que es lo que Atlas da por defecto. `config/db.ts:5` conecta con esa variable sin opciones.
  - **Es el riesgo real en producción.**
  - El arreglo solo existe en el driver mongodb 7.8.0 o superior. Ningún mongoose 8 lo trae: 8.24.13 es el último 8.x y fija `mongodb ~6.20.0`.
- **GHSA-77w5-j825-v4qm, alto:** solo aplica con la opción `timeoutMS`. El grep da 0 en el código, así que en la práctica no aplica, salvo que la URI la traiga.
- **tinypool y @vitest/mocker:** solo afectan las pruebas (devDependency). `start` es `node dist/index.js` y vitest no corre en producción. Se sube para que `npm audit` salga limpio (§13).

## Decisión propuesta

| Paquete | De | A | Por qué |
|---|---|---|---|
| mongoose | 8.24.13 | **9.13.4**, pinneado | Es la única vía que quita el crítico de SRV (driver ~7.9). MIT y sin telemetría. Pide Node ≥ 20.19; el repo usa 26. |
| vitest | 3.2.7 | **4.1.12**, pinneado | Limpia los 5 avisos sin tocar `@types/node` ni `vitest.config.ts`. **No va a 5.1.2:** su peer `@types/node ^22` choca con el nuestro (20.19.43) y cambia `clearMocks`. |

Se descarta **mongoose 8 con override del driver 6.22**: no quita el crítico de SRV y mete un driver fuera del rango que declara mongoose 8.

## Trabajo (Implementador)

1. **Escrituras con pipeline (`[...]`):** en mongoose 9 lanzan error en runtime sin `updatePipeline: true`, y `tsc` no lo detecta. **Decisión del Arquitecto:** se pone **por consulta**, no global, para que sea explícito dónde se usa pipeline. Son 5 escrituras:
   - `services/creditStreak.service.ts:36`;
   - `services/asesorQueue.service.ts:34, :45, :63` (sus opciones comunes están en `QUEUE_WRITE_OPTIONS`, línea 25);
   - `services/aiRouter.service.ts:31`.

   Antes de editar, se busca con grep cualquier otra escritura con pipeline.
2. **`FilterQuery` → `QueryFilter`:** 17 líneas en 8 archivos (7 de src y `__tests__/credits.list.test.ts`).
3. **Errores nuevos de tipos** (`QueryFilter` más estricto; `create`/`insertMany`/`insertOne` validan `Partial<RawDocType>`): se corrigen tipando bien. **Prohibido `as`** (§1), aunque la guía oficial lo sugiera.
4. **`new: true/false` → `returnDocument`** (21 líneas, más unos 30 esperados en tests): **no entra aquí.** Solo está deprecado y va en una tarea aparte.
5. **vitest 4.1.12:** cambia `server/package.json` y el lockfile. Se corrigen los tests que fallen porque `vi.restoreAllMocks()` ya no limpia los `vi.fn()` (51 archivos) o por mocks llamados con `new`. **Sin ajustar esperados a lo que salga** (§13). Se arregla el setup del test, no el esperado.

## Tests (agente de Tests)

- **Tests nuevos con modelo real** (patrón de `queueWriteTimestamps.test.ts`, `bufferCommands: false`): un caso por cada escritura con pipeline (`aiRouter`, `creditStreak` y las 3 de `asesorQueue`). Prueban que la consulta se arma sin el error de `updatePipeline`. Son los únicos tests que detectan ese fallo, porque el resto mockea los modelos.
- `queueWriteTimestamps.test.ts` habla de "Mongoose 8.24.8". Sus esperados se revisan contra la regla de negocio, no contra lo que salga.
- **Toolchain:** typecheck, lint de lo tocado, deps:check y la suite completa en verde. `npm audit` sin high ni critical.

## Revisor

- Verifica que se instalaron exactamente las versiones aprobadas y que el lockfile cambió solo por esto.
- `npm audit` limpio.
- No hay ningún `as` nuevo.
- `updatePipeline` está en cada escritura con pipeline.

## Lo que verifica WD (sin pegar nada en el chat)

1. **En Render,** si `MONGODB_URI` empieza con `mongodb+srv://`. Solo dice "sí" o "no"; nunca pega la cadena.
2. **En Atlas,** la versión del cluster (el número que muestra el panel), porque el driver 7 pide un servidor actual.
3. **En Render,** que el servicio use Node 26.
4. **Mitigación opcional mientras tanto, sin código:** cambiar en Render `MONGODB_URI` por la "standard connection string" de Atlas (`mongodb://` con la lista de hosts). La advisory la propone como solución temporal.

## Prueba manual de WD, después del deploy

- El panel carga.
- Se confirma una cita y se mueve una tarjeta.
- Se libera la cola de asesor ("Atendido").
- Responde la IA del bot.
- Se valida un comprobante y cambia la racha.

## Librerías evaluadas (Arquitecto, 2026-12-10)

Reporte del especialista en librerías. Se recomiendan mongoose 9.13.4 y vitest 4.1.12; se descartan el override del driver 6.22 y vitest 5.1.2. Fuentes: GHSA-qmhq-mh7j-xr7c, GHSA-77w5-j825-v4qm, GHSA-5gmw-xhrv-c9v3, GHSA-85c8-ppgw-ccpr, GHSA-82fw-gwwq-j7x9, GHSA-qxg6-89mg-rqv8, la guía oficial de migración a mongoose 9, el CHANGELOG de mongoose y las guías de migración de vitest 4 y 5.

## Decisiones con el inventario del Implementador (Arquitecto, 2026-12-10)

1. **Son 7 escrituras con pipeline, no 5.** Se suman:
   - `services/prospect.service.ts:184` (`claimPhotosNotice`, el aviso de fotos);
   - `services/attention.service.ts:129` (`appendAttentionReason`, el motivo de "Atención personalizada").

   Las dos llevan `updatePipeline: true` y su test con modelo real.
2. **El flag va en cada llamada.** `QUEUE_WRITE_OPTIONS` se queda como `{ timestamps: false }` y cada una de las 3 llamadas de la cola lleva `{ ...QUEUE_WRITE_OPTIONS, updatePipeline: true }`. Al final, un grep confirma que no queda ningún array de update sin el flag.
3. **Los tests que rompa vitest 4** (`restoreAllMocks`, mocks llamados con `new`) los corrige el **agente de Tests**, en el setup y sin tocar esperados. El Implementador solo toca código de producción y `package.json` y el lockfile. La excepción es `__tests__/credits.list.test.ts` (`FilterQuery` → `QueryFilter`), porque es un cambio de nombre de type que exige mongoose.
4. **Plan de Tests aprobado (Arquitecto, 2026-12-10):**
   - **Los 7 casos con modelo real llaman a la función real del service,** no a una consulta armada en el test. El esperado es el error "before initial connection", nunca el de pipeline.
   - **Esperados que cambian a propósito:** las opciones literales suman `updatePipeline: true` en `aiRouter.service.test.ts:92`, `funnel.routes.test.ts:281`, `asesorSweep.service.test.ts` y `prospectPhotosSweep.service.test.ts:111`.
   - **Fuga de mocks en vitest 4:** se corrige con `vi.resetAllMocks()` antes de `vi.restoreAllMocks()` en el setup, y se detecta con `--sequence.shuffle`.
   - **`queueWriteTimestamps`, casos 1 y 2:** documentan una rareza de la librería. Si mongoose 9 la cambia, se reporta al Arquitecto y no se acomoda el esperado.
5. **Campos opcionales `undefined` en `create`/`findOneAndUpdate`** (mongoose 9 con `exactOptionalPropertyTypes`), Arquitecto, 2026-12-10:
   - **Opción B:** una función chica en `utils/` que quita las llaves con valor `undefined`, con su type `*Input`, su type de salida y TSDoc. Se usa en los 6 sitios y **se guarda exactamente lo mismo que hoy.** El grep confirmó que no existe una pieza igual en `utils/`.
   - **Librerías (§13):** son pocas líneas, así que no amerita librería ni consulta al especialista. Se construye aquí.
   - **Se descarta C (`?? null`)**, porque cambia lo que se guarda.
   - **Condición:** el type se resuelve **sin `as` ni `any`** (§1). Si no se puede tipar genérico sin cast, el Implementador se detiene y avisa; la alternativa es A, con spreads condicionales por campo.
   - **Tests de la función:** objeto vacío, sin `undefined`, con `undefined`, y que conserve `null`, `0`, `""` y `false`.
6. **`Message.type` contra el enum (`context.service.ts:54`)**, Arquitecto, 2026-12-10: va la **opción B**. Un guard sobre la lista del enum (la constante pasa a `shared/`, el type derivado a `types/`, y el schema la usa). Un tipo fuera del enum **no se guarda, igual que hoy**, y se loguea con su causa real, no con "posible messageId duplicado". Guardarlos como 'unknown' (opción A) es una mejora de producto y se le propone a WD aparte.
7. **Scripts de instalación (bcrypt, esbuild y fsevents):** en local se probaron bcrypt y esbuild. **Falta confirmar lo de Render:** si npm deja de correr los scripts de instalación de bcrypt en una instalación desde cero, el login se cae en producción. El Implementador reporta qué versión de npm aplica esa política, si es por configuración y qué pasaría en el build de Render.
   - **WD (2026-12-10):** "1.- no": los tipos fuera del enum NO se guardan (se descarta la opción A). "2.- confirmo que hagan eso": la prueba de instalación limpia de bcrypt va antes del deploy.
8. **bcrypt en Render (verificado por el Implementador, 2026-12-10):** npm 11.20 bloquea por defecto los scripts de instalación. Se probó una instalación limpia con nuestro lockfile: bcrypt 6 trae binarios precompilados para linux x64 y arm64 (glibc y musl) y funciona sin su script. Render es Linux, así que el login no corre riesgo. **No se agrega `allowScripts`** (Arquitecto): no hace falta, y sería un cambio de config sin necesidad. Si un deploy falla por bcrypt, se revisa entonces.
9. **`queueWriteTimestamps` caso 2 (Arquitecto, 2026-12-10):** mongoose 9 ya respeta `{ updatedAt: false }` en un update con pipeline. **Se quita el caso 2** (opción a): fijaba una conducta de la librería, no del negocio. La regla la cuida el caso 3 (`timestamps:false` → el update queda tal cual). El encabezado del test se actualiza con la historia. El código no cambia.

## ✅ PASA FINAL (Revisor, 2026-12-10), en una sola ronda

- **Versiones:** mongoose 9.13.4 (mongodb 7.9.1) y vitest 4.1.12, exactos. Los 103 cambios del lockfile vienen solo de esas dos. client/ no cambia.
- **`npm audit`:** 0, también con `--omit=dev`.
- **Pruebas:** 4226/4226 en 3 corridas, una de ellas en shuffle con semilla 7.
- **Deploy:** en un commit propio. Después del deploy, WD hace la prueba manual.
- **Deuda:** dejar escrito en la guía de Tests que en vitest 4 `restoreAllMocks` ya no limpia los `vi.fn`.
