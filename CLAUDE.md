# NEBUR — Reglas de arquitectura y estilo (backend `server/`)

Stack: TypeScript (Node, ESM) · Express · Mongoose · MongoDB.

**Dos superficies de entrada:**
- **Panel admin** → **REST** (`routes/api/*` bajo `/api`, `requireAuth`, `errorHandler`). *(Nota 2026-11-12: Apollo GraphQL ya no se usa — `src/server.ts` está todo comentado y se desinstalaron `apollo-server-express`, `@apollo/server` y `graphql`. Las menciones a GraphQL/resolvers/SDL/`formatError` en este documento aplican solo si se reintroduce; en REST, el equivalente es route → service → model y `errorHandler`.)*
- **Bot WhatsApp** → Meta Cloud API vía **webhook HTTP** (controllers + `webhookWorker` async + `router.service`).

**Proveedores externos del onboarding biométrico:** AWS **Rekognition** (CompareFaces), **Textract** (DetectDocumentText / AnalyzeExpense), **S3** (almacenamiento cifrado). Decisión de arquitectura tomada: hacerlo in-house (no vendor KYC), con **PII segregada** (ver §18) y proveedor **intercambiable** detrás de ports (ver §16).

Estas reglas son **duras**. Si algo las viola, se corrige antes de dar una tarea por terminada.
Lo **mecánico** (líneas, complejidad, `any`, `as`, `interface`, ciclos, copy-paste, frontera de capas) lo hace cumplir el toolchain (ESLint + dependency-cruiser + jscpd + tsc); lo **de criterio** (¿esta lógica ya existe?, ¿este type debería salir?, ¿se filtra PII?) lo caza el **Revisor** (§20).

> **Toolchain (estado, 2026-11-11):** en `server/` ya existen `npm run typecheck` (src + tests) y **ESLint** (`npm run lint -- <archivos>`; exige 0 errores en los archivos que toca cada tarea; `lint:all` es solo informativo del legado) y **dependency-cruiser** (`npm run deps:check`: capas §5, ciclos y pureza del dominio de onboarding §16; falla solo con violaciones nuevas, las del legado están en `.dependency-cruiser-known-violations.json`). **Guardia de types** (`npm run types:check`, encadenada a `deps:check`, spec-15): falla si hay types en `shared/`, un `*.types.ts` fuera de `src/types/` (o de `__tests__/helpers/`), un type fuera de un `*.types.ts` o un nombre de type repetido; la deuda legada vive congelada en `APPROVED_DEBT` dentro del script y solo puede bajar. Prettier, jscpd y husky/lint-staged **aún no están instalados** (resto de la **Tarea 0**, `docs/onboarding/spec-01-tarea0-toolchain.md`). Lo que no cubre una herramienta, el Revisor lo aplica a mano sobre el diff. No es excusa para violarlas.
> **Panel `client/` (2026-12-01):** `npx tsc --noEmit` y ESLint 8 con los umbrales de §8; `npm run lint -- <archivos>` exige 0 en lo tocado — **siempre con la lista de archivos**: sin argumentos falla con un mensaje de uso (guard con `sh -c`, macOS/Linux). `lint:all` es informativo del legado. Sin tests automáticos en `client/` (decisión WD).

**Alcance:** estas reglas aplican al **código que se crea o modifica** en cada tarea. El `any`/deuda **legacy** ya existente se limpia en barrida posterior — el Revisor evalúa el **diff**, no todo el repo.
Aclaración: si el cambio **toca** una función, esa función se evalúa **completa** (tamaño, complejidad, responsabilidades), no solo las líneas nuevas — hacerla crecer hasta monstruo **sí** cuenta. Lo que no se tocó, queda fuera.

---

## 1. Tipado
- **Prohibido `any`.** Nada de `(x as any)`. Si un tipo no se conoce, se **deriva** (`Pick<Doc>`, `InferSchemaType`) o se **define**.
- **Prohibido `as` como escape.** El `unknown` de la frontera (webhook, respuestas de AWS, env) se convierte a tipo con **validación en runtime** (Zod, §17), no con cast. Único `as` tolerado: `as const`.
- **Prohibido `unknown` como atajo** para evadir tipar (`input: unknown` + cast). `unknown` es válido solo como entrada cruda que se **parsea** de inmediato (§17).
- **Un solo constructo: `type`. Prohibido `interface`** (salvo *declaration merging* de librerías). Los **ports** (§16) son `type`, no `interface`.
- **Todo `.lean()` se tipa:** `.lean<TipoLean>()`. Nunca `.lean()` pelón + casts.
- **`Model.find/aggregate`** se tipan (`aggregate<T>()`, `FilterQuery<Doc>`).
- Types en **PascalCase**; funciones/variables en **camelCase**.

## 2. Organización de types (una sola fuente por forma)
- **Regla de hogar (REGLA DURA, WD 2026-12-08):** **todo type vive en `server/src/types/<concepto>.types.ts`**, aunque lo usen varios dominios. **En `shared/` no hay types**: ningún `*.types.ts` y ningún `export type`. `shared/` es solo para constantes y listas de valores (`*.constants.ts`). Prohibido crear cosas nuevas en `server/src/interfaces/` (legacy a eliminar).
  - **Un concepto = un archivo:** todo lo de un concepto (p.ej. WhatsApp) va en **un** solo `*.types.ts`, no repartido en dos.
  - **Ningún type fuera de un `*.types.ts`:** ni exportado ni local en services, controllers, middleware, mappers ni constants. Un type derivado de una constante (`(typeof X)[number]`) va en `types/` y hace `import type` de la constante.
  - **Un nombre de type se define una sola vez** por lado (servidor o panel).
  - Lo hace cumplir la guardia del toolchain (spec-15); el Revisor lo trata como bloqueante.
- **Nunca types inline** no triviales (>3-4 campos) o reutilizados.
- **Entrada de funciones = type `*Input` (REGLA DURA, WD 2026-12-01, sin excepciones):** toda función nueva o tocada recibe **un** objeto tipado con un type `*Input` definido en su archivo de types (`types/<concepto>.types.ts`; nunca en `shared/`), nunca parámetros tipados sueltos en la firma (`fn(a: string, b: number)` ✗ → `fn(input: FooInput)` ✓). Aplica también a funciones de un solo parámetro y a funciones privadas. Cuenta cualquier objeto cuyo type con nombre vive en un archivo de types (p.ej. `IncomingMessageContext`, contrato de las reglas de la escalera); los types **nuevos** de entrada llevan sufijo `*Input` (WD 2026-12-01, opción A). Los **handlers de Express** (`(req, res)`) cumplen por el contrato del framework (`Request`/`Response`) siempre que sean **delgados** (§7) y deleguen de inmediato a funciones con `*Input` (WD 2026-12-01). El contrato de los pasos de la escalera (`IncomingStep = (context, forcedIntent)`, en `types/incomingMessage.types.ts`) cuenta igual como contrato con nombre (WD 2026-12-02). Los **type guards de TypeScript** (`isX(value: unknown): value is X`) cumplen como contrato del lenguaje (WD 2026-12-03) con tres condiciones: solo para validar datos de frontera, una sola validación por función con TSDoc, y deben revisar **todos** los campos del type (el Revisor lo verifica; un guard que revisa menos de lo que promete equivale a un `as`). Un concepto del dominio (p.ej. "palabra de campaña") tiene su type con nombre; no se repite como `string` suelto. Precedentes: `CalculoCuotaInput`, `IncomingMessageRecordInput`.
- **Sufijos grepeables:** `*Lean` (BD), `*Dto` (salida), `*Input` (entrada), `*Filter`/`*Scope`. Onboarding agrega: `*Outcome` (resultado discriminado, §9), `*Port` (contrato, §16).
- **Buscar antes de definir:** `grep` por la forma/sufijo antes de crear.
- Un **índice type-only por dominio** (`types/index.ts`) como catálogo.

## 3. Input ≠ Output ≠ Persistido
- Entrada (caller/SDL/webhook), salida (DTO: `id` string, fechas ISO) y lean/persistido (`_id: ObjectId`, `Date`) son **distintos**. No igualar el retorno de un mapper al lean.
- Los **mappers transforman** entre esas formas.
- Comparte un type **solo por igualdad genuina**, no por parecido coincidental.

## 4. Dónde va cada cosa
- **Types** → `server/src/types/` (§2). Nunca en `shared/`.
- **Listas de valores compartidas** → la **constante** va en `shared/<x>.constants.ts`; el **type derivado** va en `types/<x>.types.ts` (§2).
- **Funciones puras / mappers** → `modules/<dominio>/mappers/`.
- **Errores** → `server/src/errors/`: un archivo por dominio (`<Dominio>Errores.ts`) + genéricos. **Nunca** en resolvers/controllers ni services.
- **Modelos Mongoose** → `modules/<dominio>/models/`.
- **Acceso a datos (async, toca BD)** → el **service** del módulo.
- **Helpers genéricos** → `utils/`.
- **Toda regex va en `utils/` (REGLA DURA, WD 2026-12-01, sin excepciones):** cada expresión regular vive en `utils/` como constante con nombre y se usa a través de una función de `utils/` con TSDoc (normalización de texto → `utils/normalize.ts`). Prohibida una regex literal en mappers, services, flows, steps, controllers o routes. **Antes de escribir una transformación, `grep` en `utils/`**: si ya existe, se reutiliza; duplicarla es bloqueante (§6).
- **Todo límite numérico en un solo archivo por lado (REGLA DURA, WD 2026-12-03):** todo límite (tamaño de texto o archivo, cantidad, páginas, intentos, redirecciones, tiempos de espera) vive en **`server/src/shared/limits.constants.ts`** (servidor) o **`client/src/lib/limits.ts`** (panel), como constante con nombre y TSDoc de para qué sirve. Prohibido escribir un número de límite en otro archivo; se importa del archivo de límites. Son dos archivos porque servidor y panel se construyen por separado. Los topes `.max()` de Zod aplican a lo que **entra** al servidor desde fuera, no a lo que el servidor manda al panel. Lo que hoy está regado se mueve en su tarea propia (después de spec-08); el Revisor exige la regla en todo código nuevo o tocado. **En tests (WD 2026-12-03):** el **esperado** de un límite se escribe **literal** en el test (es la decisión de negocio que el test cuida, §13); el archivo de límites se importa **solo para armar la entrada** de los casos de borde (p.ej. un texto de `MAX + 1`).
- **Helpers compartidos entre resolvers** → `graphql/resolvers/_shared.ts`.
- **(Onboarding)** ver §16 para el desglose hexagonal propio del módulo.

## 5. Dirección de dependencias (capas, no cadena)
**Panel (GraphQL):**
```
resolver (graphql) → service/module (lógica) → model (Mongoose, lo más interno)
```
**Bot (webhook):**
```
controller/webhook → service/module (lógica) → model
```
- Permitido: **entrada → module**, **module → module**, **module → model**.
- Prohibido: **module → graphql** y **module → controllers** (un service NO importa de la capa de entrada). Nada interno importa de lo externo.
- `module → module` es el punto laxo → **cuidar ciclos** (`import/no-cycle`).
- **(Onboarding, regla extra y dura)** el núcleo `domain/` NO importa `infrastructure/`, `aws-sdk`, `mongoose`, `axios` ni `express`. Se impone con **dependency-cruiser** (§16).

## 6. Reutilización (funciones y módulos, NO clases)
- Primitivo de reutilización: **función pura + módulo + type**, no la clase.
- **Clases solo para:** errores tipados (`DomainError` y derivados) y casos genuinamente con estado (raros).
- Patrón (o parte de función) repetido 2-3 veces → **extraer** y reusar.
- No duplicar mappers ni lógica entre capa de entrada y service.
- Dedup: **textual** → `jscpd`; **semántica** → el Revisor.

## 7. Puntos de entrada delgados (resolvers y controllers/webhook)
- Un resolver/controller: **autentica/verifica firma → normaliza args → autoriza → delega al service**. Nada de queries crudas ni shaping en la entrada.
- **GraphQL:** el SDL ya valida no-nulos (`ID!`, `String!`); no revalidar con `typeof`. Solo reglas de negocio que el SDL no cubre.
- **Webhook:** el handler responde rápido y **encola** (patrón `WebhookEvent` + `webhookWorker` ya existente). El trabajo pesado (AWS) corre en el worker, **nunca** dentro de la respuesta del webhook (timeout/reintentos de Meta → cobros dobles). La firma se verifica con `verifyMetaSignature` (ya existe). Idempotencia por `messageId`/`WebhookEvent` (ya existe).

## 8. Funciones legibles (nada de monstruos)
- Una función = **una responsabilidad a un nivel**. El orquestador coordina (se lee como índice); las piezas (fetch → service, shape → mapper, cálculo puro → su función) se extraen y nombran.
- Extraer cálculos de negocio puros fuera de I/O, para testearlos sin BD.
- **Disparadores para extraer mapper:** retorna object literal grande (>8-10 campos); `.map/.filter/.sort` con lógica inline; mezcla fetch + shape + cálculo.
- **Umbrales (enforce ESLint):** `max-lines-per-function` **50**, `complexity` **10**, `max-depth` **4**, `max-params` **4** (más → objeto tipado), `max-lines` por archivo **300** (skipBlank/Comments). Son perillas del equipo; estos son los valores fijados.

## 9. Manejo de errores
Dos tipos de resultado, no confundirlos:

**(a) Resultado esperado del negocio → VALOR, no excepción.** Los desenlaces normales del onboarding (match pasa/no pasa, doc legible/ilegible, es-INE/no-es-INE, media expirada) son una **unión discriminada** (`*Outcome`), no un `throw`. El llamador los maneja con `switch` exhaustivo. (Se eligió unión discriminada de TS nativo; **no** se usa `neverthrow` para no tener dos paradigmas.)

**(b) Falla (de usuario o nuestra) → `DomainError`.**
- Errores de dominio: **clases en `server/src/errors/` que extienden `DomainError`** (`errors/DomainError.ts`), con **mensaje seguro** + `code` de dominio. Onboarding: `OnboardingError extends DomainError`.
- **GraphQL (panel):** `formatError` traduce cualquier `DomainError` a la respuesta. El resolver NO traduce (nada de `try/catch` para convertir, ni `new GraphQLError`).
- **HTTP (webhook/REST):** el `errorHandler` middleware convierte el `DomainError` (que lleva `status` 4xx) a la respuesta. El controller NO traduce.
- **Culpa del usuario → 4xx** (su `DomainError`). **Falla nuestra** (BD no devolvió, dato corrupto, excepción de librería/AWS) → **no se envuelve**: se deja subir y sale como 500.
- **Mensaje seguro al cliente + detalle en logs server-side.** No filtrar internals (stack, ids, queries) en la respuesta.
- Se atrapa solo para **convertir un error de librería en uno de dominio** (ej. Mongo `11000` → `DUPLICATE`) y se relanza lo demás tal cual. **Nunca `if (err instanceof Error)`** (enmascara los 500 reales).

## 10. Comentarios y legibilidad (código que un humano lee sin esfuerzo)
- **Arriba de cada archivo:** qué se encarga el file.
- **Cada función, type, port y schema exportado lleva comentario `/** ... */` (TSDoc), no `//`.** TSDoc es lo que el IDE muestra en **mouseover** desde otro archivo que lo invoca; `//` NO aparece en el hover. Por eso es obligatorio TSDoc en todo lo exportado.
- El comentario **agrega valor** (intención / por qué / qué representa), no parafrasea el nombre (`// suma dos números` sobre `sumar` es ruido).
- **Código sencillo y ordenado:** se prefiere lo legible sobre lo ingenioso. Una función se lee de arriba a abajo como prosa: qué entra → el paso → qué sale. Sin one-liners crípticos ni anidamiento que obligue a scroll mental. Si cuesta leerla, se parte (§8).

## 11. Nombres e idioma
- Descriptivos, sin abreviaturas crípticas (`cvKey` → `convenioKey`). Claridad sobre brevedad, sin ensayos.
- **Idioma: código en inglés en TODO el repo** (identificadores, funciones, types, variables, archivos), onboarding incluido, para mantener consistencia con el código existente.
- Comentarios/TSDoc pueden ir en español (el repo ya comenta así); lo que va en inglés son los **nombres/identificadores**.

## 12. Concurrencia y correctness
- Awaits **independientes** → `Promise.all`.
- Leer-modificar-escribir → operación **atómica** (`findOneAndUpdate({ new: true })`).
- Agregaciones: `$ifNull` en sumas; verificar que campos/enum del filtro existan en el modelo real.

## 13. Verificación (obligatoria antes de "terminado")
- `cd server && npx tsc --noEmit` → **limpio** (0 errores).
- Tests del área tocada; funciones puras (dominio, mappers, cálculos) **deben** tener tests.
- **Cobertura:** el núcleo `domain/` de onboarding, **≥90%** (vitest coverage gate). Es puro, no hay excusa.
- **Prohibido hardcodear para que un test pase.** El esperado sale de la **regla de negocio**, no de correr el código. Prohibido: (1) ramas `if (NODE_ENV==='test')`, ids/fechas mágicas; (2) mockear la pieza bajo prueba; (3) sembrar estados que la app real no produce; (4) ajustar el esperado a lo que salió. Si falla, se corrige el código o se **reporta**.
- Sin imports muertos (`TS6133`).
- **Enforce mecánico:** ESLint (`no-explicit-any`, `consistent-type-assertions: never`, `naming-convention`, `no-floating-promises`, `import/no-cycle`, `max-lines*`, `complexity`, `max-depth`, `max-params`) + **dependency-cruiser** (frontera de capas, §16) + `jscpd` (copy-paste) + tsc.
- **Dependencias / supply chain (A06:2021):** `npm audit` en CI (falla en high/critical); lockfile commiteado; versiones **pinneadas**; toda dependencia nueva se revisa antes de entrar.
- **Librería antes que rueda reinventada (WD 2026-12-03):** antes de construir una pieza **genérica** (validar datos de frontera, fechas, CSV, tipos de archivo, logs, rate-limit, reintentos, navegación, etc.), el Arquitecto consulta al **especialista en librerías** (§20). Se usa una librería cuando es madura y mantenida, de uso amplio, sin vulnerabilidades conocidas, con licencia permisiva (MIT/Apache/BSD/ISC; nada que obligue a abrir nuestro código), compatible con el stack (Node/ESM, Express 4, React 18) y con tipos de TypeScript. Se construye in-house solo si es **lógica del negocio** o son **pocas líneas** que no justifican una dependencia. Si la librería toca PII (INE, fotos, logs, mensajes), además **no** puede mandar datos fuera por su cuenta (telemetría).
  - **Nadie instala sin aprobación de WD.** El especialista solo recomienda; el Arquitecto lo evalúa contra estas reglas y lo decide con WD; la decisión se escribe en el spec. Instala el Implementador dentro de la tarea, con versión **pinneada**; el Revisor verifica que la versión instalada es la aprobada y que `npm audit` sale limpio.
  - Si a mitad de una tarea un agente cree que hace falta una librería, **se detiene y avisa al Arquitecto**: no instala ni la arma a mano.
  - **Aplica desde 2026-12-03 hacia adelante.** Lo ya construido in-house no se reemplaza por esta regla (prioridad: flujo nuevo).

## 14. Seguridad (base)
- Identidad del actor sale del **auth server-side**, nunca del cliente.
- **PROHIBIDO leer, abrir, revisar, imprimir (`cat`/editor) o modificar el archivo `.env` real** — por cualquier agente o proceso, sin excepción. Es inviolable.
- Lo único permitido es **`.env.example`**: ahí se declaran las variables (sin valores reales) que **WD** llenará en su `.env`. Las variables se consumen por `process.env` vía `config/env.ts`, nunca leyendo el archivo.
- Secretos en prod → **AWS Secrets Manager / SSM**, no `.env` en disco del server. `.env` solo dev.
- PII y datos sensibles → **§18** (reglas duras propias).

## 15. Pipelines
- **Piezas de aggregate** (stages, `$expr`, `$lookup`, `$match`, orden/paginación) → `modules/<dominio>/<x>Pipeline.ts`. Son constructores puros (testeables sin BD); no son mappers. Expresiones privadas sin `export`. Un pipeline que el service extenderá no termina en proyección.

---

## 16. Módulo onboarding (hexagonal: ports & adapters)
El onboarding es un **bounded context** con frontera dura (justificado por segregación de PII y por proveedor intercambiable AWS→self-hosted). Estructura:

```
modules/onboarding/
  domain/           # PURO. Cero AWS/Mongo/HTTP/axios.
    onboarding-session.ts        # agregado + máquina de estados
    verification-decision.ts     # reglas puras: umbral similarity, marcadores INE, clasificación doc
    outcomes.ts                  # uniones discriminadas (*Outcome)
    errors.ts                    # OnboardingError extends DomainError
    value-objects.ts             # SimilarityScore, DocumentType...
    ports/                       # CONTRATOS como `type` (no interface)
      face-matcher.port.ts
      document-reader.port.ts
      media-source.port.ts
      object-store.port.ts
      session-repository.port.ts
  application/
    process-onboarding-step.ts   # orquesta el use case (depende de ports, no de adapters)
  infrastructure/                # ADAPTERS: implementan los ports
    aws/        (rekognition-face-matcher, textract-document-reader, s3-object-store)
    meta/       (meta-media-source — reusa el media.service existente)
    persistence/(onboarding-session.repository — colección/conexión Mongo separada, §18)
    schemas/    (zod: meta-webhook, rekognition-response, textract-response)
  interface/
    onboarding.controller.ts     # delgado (§7); se engancha al router/worker existente
  config/
    onboarding-config.ts         # env scopeado y validado (keys AWS de la cuenta separada, bucket, KMS, umbral)
```

- **Regla de oro (dependency-cruiser, falla el build):** `domain/` y `application/` no importan `infrastructure/`, `aws-sdk`, `mongoose`, `axios`, `express`. Las dependencias apuntan hacia adentro. `application/` solo conoce los ports.
- **Ports como `type`** (p.ej. `type FaceMatcher = { compare(a: ImageRef, b: ImageRef): Promise<FaceMatchOutcome> }`).
- **Cambiar de proveedor** (Rekognition → InsightFace self-hosted, o agregar liveness) = nuevo adapter que cumple el port. El dominio no se toca.
- Las reglas §1–§15 aplican **dentro** del módulo igual que en el resto del repo.
- **Máquina de estados tipada (regla 9):** el estado del onboarding es un **union type** de estados con transiciones **explícitas y validadas** (de X solo se pasa a Y/Z). Prohibido un `stage: string` libre como el de `Conversation`. Un estado/transición inválida es un error, no un string cualquiera.

## 17. Frontera externa y validación (Zod)
Todo dato que entra de fuera llega como `unknown` y se **parsea con Zod** antes de tocar el dominio. Sin Zod no hay tipo; con Zod no hace falta `as` (§1).
- **Payload del webhook de Meta**, **respuestas de AWS** (Rekognition/Textract traen muchos campos opcionales/laxos) y **env** se validan con un schema en `infrastructure/schemas/` o `config/`.
- El schema es la **única** puerta de `unknown` → tipo. Un adapter que devuelve algo sin parsear es un hallazgo del Revisor.
- Consistente con el patrón que ya existe (`webhookWorker.readPayload` hace narrowing manual); Zod lo formaliza.
- **Validación de media de entrada (regla 2):** antes de mandar una imagen a AWS se valida **MIME, formato (jpg/png), tamaño** y que sea imagen real. Media inválida se rechaza con un outcome; **no** se manda a AWS (evita errores, costo y archivos maliciosos).
- **Versionado de contratos (regla 11):** si Meta o AWS cambian la forma del payload/respuesta, el schema Zod **falla ruidosamente**, nunca en silencio. El schema vive junto a su adapter; un parseo fallido es error manejado, jamás un `catch` vacío.

## 18. Datos sensibles / PII y ciclo de vida (DURO)
Onboarding mueve INE, selfies y comprobantes = PII de crédito. SOFOM regulada (LFPDPPP).
- **Segregación de almacén:** el estado y los artefactos de onboarding viven en **colección/conexión Mongo separada** y **bucket S3 propio** — nunca en los modelos de cobranza (`Conversation`, etc.). No agregar campos de biometría a `Conversation`.
- **Segregación de credenciales:** IAM/keys del onboarding ≠ las del resto. Cuenta AWS separada (AWS Organizations) es el objetivo (segregación capa 3).
- **Cifrado:** S3 con **SSE-KMS**. TLS en tránsito (default).
- **Minimización + retención:** S3 **lifecycle que borra** INE/selfie crudos tras la decisión. Se conserva la **decisión + score + hash de auditoría**, no el biométrico crudo, salvo obligación legal.
- **Nada de PII en logs:** jamás bytes de imagen, CURP, clave de elector, nombre completo en logs. Logger con redacción. Es ítem de revisión obligatorio (§20).
- **Consentimiento (LFPDPPP):** el flujo captura consentimiento antes de procesar biometría.
- **Auditoría:** log inmutable de cada verificación (quién/qué/cuándo/resultado).
- **Derechos ARCO / borrado a solicitud (regla 6, Fase 4):** debe existir ruta para **borrar la PII de un titular** que lo pida (LFPDPPP), además del lifecycle automático.
- **Autorización a la PII en el panel (regla 5, Fase 4):** ver INE/selfie/decisión se restringe por rol; no todo usuario del panel accede.
- **PII en reposo en Mongo (A02:2021):** minimizar — se guarda **decisión + score + hash de auditoría**, no el biométrico crudo. Lo que por obligación legal deba persistir en Mongo va **cifrado** (field-level o at-rest), nunca en claro.

## 19. Proveedores externos (adapters AWS / Meta)
- Un adapter = **una responsabilidad**, detrás de **un** port. Nada de un "awsService" que haga todo.
- **Reusar lo existente:** el media de Meta ya se baja con `media.service.ts` (`getMediaUrl`/`downloadMedia`); el `meta-media-source` adapter lo envuelve, no lo reimplementa.
- Respuesta de AWS → **Zod** (§17) antes de devolver un tipo del dominio.
- Credenciales/región/bucket/umbral desde `onboarding-config.ts` validado, nunca hardcode.
- Errores de AWS (throttling, red) son **falla nuestra** (§9 (b)) salvo que correspondan a un outcome esperado del negocio.
- **Textract no clasifica la INE.** La lógica "¿es INE y no licencia?" es **regla nuestra** en `domain/verification-decision.ts` sobre el texto extraído (marcadores: `INSTITUTO NACIONAL ELECTORAL`, `CLAVE DE ELECTOR`, formato CURP). OCR ≠ validación de autenticidad.
- **Idempotencia / no doble cobro (regla 4):** un CompareFaces/Textract/liveness ya hecho para un paso no se re-cobra en un reintento; clave de idempotencia por paso y se reaprovecha el resultado. (Detalle en el spec del adapter/worker.)
- **Timeouts, retry con backoff y degradación (regla 10):** toda llamada a Meta/AWS lleva timeout y reintento acotado; si el proveedor cae, el flujo degrada a `MANUAL_REVIEW` o reintento diferido, nunca cuelga el webhook. (Detalle en el spec.)
- **Rate limiting / anti-abuso por `waId` (regla 3):** tope de intentos por usuario/ventana para acotar costo y abuso (reusar `rateLimit`). (Detalle en el spec del worker.)

## 20. Modelo de trabajo con agentes y gate humano
El trabajo se ejecuta con agentes de responsabilidad única corriendo en la terminal del repo. **WD aprueba o rechaza TODO diff en el IDE; ningún agente mergea ni commitea solo.** Definiciones en `.claude/agents/`.

Roles:
- **`onboarding-architect`** — parte una fase en tareas chicas y escribe el **spec** de cada paso (en `docs/onboarding/`). No escribe código de producción.
- **`onboarding-domain`** — implementa `modules/onboarding/domain` y `application` (puro). Scope exclusivo; cero AWS/Mongo/HTTP.
- **`onboarding-infra`** — implementa `modules/onboarding/infrastructure` (adapters AWS/Meta/persistencia) + schemas Zod.
- **`onboarding-reviewer`** — **independiente** (no implementa): audita el diff contra este CLAUDE.md, corre el toolchain y da veredicto PASA / NO PASA con hallazgos.
- **`onboarding-tests`** — escribe y corre tests (vitest), asegura el gate de cobertura, sin hardcodear.
- **`library-specialist`** — **independiente** (no implementa ni instala): ante una necesidad genérica, evalúa si conviene librería o código propio y entrega al Arquitecto un reporte con formato fijo (§13). Solo lectura del repo + consultas públicas (npm, GitHub, avisos de seguridad).

Flujo por paso:
```
architect (spec) → domain|infra (diff chico) → toolchain (tsc/eslint/dep-cruiser/tests) → reviewer (auditoría) → WD aprueba/rechaza en el IDE
```
Unidad de trabajo: **una tarea = un archivo / una pieza**, diff pequeño y revisable. El Revisor nunca audita su propio código.

---

## 21. Decisiones de crédito: human-in-the-loop (DURO)
- **Ninguna decisión de crédito es 100% automática (regla 1).** Un match con score **dudoso** (entre el umbral de rechazo y el de aprobación) va a **`MANUAL_REVIEW`** por una persona; jamás se auto-aprueba ni auto-rechaza a ciegas.
- Los **umbrales** (aprobación / revisión / rechazo) son configurables (`onboarding-config.ts`), versionados y auditables; no hardcode disperso.
- El sistema **recomienda**, no decide solo: toda decisión final queda trazada (quién/qué/por qué) para auditoría (§18) y cumplimiento.
- OCR y match son **señales**, no prueba de autenticidad (§19); la capa humana cubre ese hueco hasta que exista validación contra padrón / liveness.

## 22. Observabilidad y logs (regla 8)
- **Logger estructurado** (JSON con nivel, timestamp, módulo). Prohibido `console.log`/`console.error` sueltos en código nuevo.
- **Correlation id por sesión de onboarding:** el mismo id viaja webhook → worker → adapters, para seguir un caso de punta a punta.
- **Nada de PII en logs** (§18): ni bytes de imagen, ni CURP, ni clave de elector, ni nombre. Se loguea el id de sesión y el resultado, no el dato sensible.
- Errores: detalle server-side en logs; al cliente, solo el mensaje seguro (§9).
- **Eventos de seguridad:** se loguean **sin PII** los logins fallidos, golpes de rate-limit y firmas de webhook inválidas, para detectar abuso (idealmente con alerta).

## 23. Autenticación y autorización (AppSec)
Referencia: **OWASP API Security Top 10 (2023)** y **OWASP ASVS**.
- **Deny by default — TODO privado excepto el login (REGLA DURA).** Todo endpoint exige `requireAuth`. Las **únicas** rutas públicas permitidas son: (1) el **login** (`/api/auth/login`, con rate-limit); (2) el **webhook de Meta** (`/webhook` GET+POST), público por necesidad (Meta pega sin sesión) pero **autenticado por `VERIFY_TOKEN` + HMAC**, nunca abierto; (3) un **health check mínimo** sin datos sensibles; (4) los **assets estáticos del front** (la SPA del panel). Nada más. Un endpoint nuevo **nace privado**; hacerlo público es decisión explícita y documentada, jamás un olvido.
- **Prohibido servir PII como estático público.** `express.static` NO se usa para media sensible (comprobantes, INE, selfies). Esa media va detrás de `requireAuth` + check de pertenencia, o con **URLs firmadas** desde el store cifrado (§18).
- **Chequeo de superficie por tarea (REGLA DURA):** toda tarea revisa si **toca o abre** un endpoint / puerto / ruta. Si lo hace, verifica que quede **protegido** (deny-by-default + auth, o el carve-out correcto) **antes** de darse por terminada. Abrir una ruta sin protección es hallazgo **bloqueante** del Revisor.
- **Autorización ≠ autenticación (BOLA, API1:2023):** además de "¿quién eres?", valida "¿puedes ver ESTE recurso?". Un usuario solo accede a SUS recursos; el acceso a PII (INE/selfie/decisión) se restringe por rol (§18, regla 5). Nunca confiar en un `id` que mande el cliente sin checar pertenencia.
- **JWT:** firma + expiración se verifican **server-side** con `JWT_SECRET` (de env/secrets, §14); TTL corto; nunca se confía en claims del cliente sin verificar; **nada sensible** (PII, secretos) en el payload del token.
- **Identidad del actor** siempre del token server-side, jamás de un campo que mande el cliente (§14).
- **Passwords:** bcrypt + pepper (ya en el repo); jamás en logs ni en respuestas; comparar con `bcrypt.compare`, nunca a mano.
- **Fuerza bruta (API4:2023):** rate-limit en login y endpoints de auth (reusar `rateLimit`).
- **Mass assignment / exposición excesiva (API3:2023):** en escrituras, **whitelist** de campos permitidos — jamás `Model.update(req.body)` crudo ni spread del body del cliente a un documento. En lecturas, **DTO** que excluye campos internos/sensibles (nunca `hash`, flags internos, `__v`, ids internos). Aplica a los PATCH del panel (`updateConversation`, `updatePaymentProofStatus`, …).
- **CSRF:** no aplica hoy (JWT en header `Authorization`, no cookies de sesión). Si se migra a auth por cookie, añadir protección CSRF (SameSite + token).

## 24. Seguridad de APIs y llamadas (AppSec)
**Entrante (webhook / REST / GraphQL):**
- **Webhook de Meta:** verificar **HMAC** `X-Hub-Signature-256` sobre el **raw body** (ya existe) + `VERIFY_TOKEN` en el challenge GET; rechazar si falta o no coincide (§7). Idempotencia por `WebhookEvent` (§7).
- **Inyección NoSQL (API8:2023):** nunca construir queries de Mongo con input sin validar. Prohibido `$where` y pasar objetos crudos del cliente a operadores. Filtros tipados (`FilterQuery<Doc>`) + input parseado con Zod (§17).
- **Upload (multer):** validar tipo/tamaño/**contenido real** (no solo la extensión); nombres aleatorios; tope de tamaño; la PII (INE/selfie) **no** se sirve como estático público — va al store cifrado (§18), no a `public/`.
- **GraphQL:** `graphql-depth-limit` (ya existe) + límite de complejidad/costo + topes de paginación; **introspection desactivada en prod**.

**Saliente (Meta / AWS):**
- Tokens/keys **solo** desde config validada (§14); **jamás** en logs, URLs ni mensajes de error (§22).
- TLS siempre (default); versión de Graph API fijada (`GRAPH_VERSION`, ya existe).
- IAM de **mínimo privilegio** en AWS (solo las acciones usadas); credenciales de onboarding segregadas (§18).
- Timeout + backoff por llamada (§19); un fallo externo nunca filtra el token ni tumba el proceso.

**Transporte / plataforma:**
- **HTTPS only** en prod; headers de seguridad **ya presentes** en `app.ts` (nosniff, Referrer-Policy, X-Frame-Options DENY, Permissions-Policy, HSTS en prod). `helmet` es opcional para consolidarlos; **no es un hueco**.
- **CORS con allowlist** explícita de orígenes; nunca `*`/reflejo de origen junto con credenciales. En prod la allowlist es **obligatoria**: si `CORS_ORIGINS` no está definido, se **falla cerrado**, no a `origin: true`.
- Límite de tamaño de body; rate-limit global además del de auth/onboarding.
- **Respuestas de error:** mensaje seguro, sin stack / internals / ids (§9).
- **SSRF / allowlist de salida (API7:2023):** el backend solo hace fetch a **hosts conocidos** (Graph de Meta, AWS/S3). Prohibido fetch a una URL arbitraria del usuario o de un payload sin validar (no ser proxy a la red interna). `downloadMedia` valida, **antes** de hacer la petición, que el origen exacto de la URL esté en `META_MEDIA_ORIGINS` (`utils/mediaHost.ts`); fuera de la allowlist no se pide nada (ni sale el token). Cada redirect se valida contra la **misma** allowlist antes de seguirlo (`beforeRedirect`); destino fuera o ilegible → se corta (falla cerrado).
- **XSS en el panel (A03:2021):** el panel (`client/`) muestra contenido de clientes (mensajes, nombres). **Prohibido `dangerouslySetInnerHTML`** con contenido de usuario; se confía en el escape de React; para rich text, sanitizar (DOMPurify).

## 25. Panel (`client/`): tipado y organización
Las reglas de tipado (§1), entrada `*Input` y regex fuera del código de la vista (§2/§4: en el front van a `client/src/lib/`), comentarios (§10), nombres (§11) y **funciones legibles (§8: umbrales iguales al servidor)** aplican también al front (WD 2026-12-01). Un componente de más de 50 líneas se parte en subcomponentes. Los **manejadores de eventos de React** (`(e: React.FormEvent)`, etc.) y las props del componente cumplen como contrato del framework (igual que los handlers de Express, §2) si son delgados y delegan a funciones con `*Input`. Los type guards de las respuestas del servidor (`client/src/lib/`) siguen la regla de §2 (todos los campos, TSDoc, una validación). La navegación del panel (`onNavigate` / `navigate`, `(path: PanelPath) => void`) cuenta como contrato con nombre del panel (WD 2026-12-03): la ruta siempre con el type `PanelPath`, nunca `string` suelto. Además:
- **Types por dominio:** `client/src/types/<dominio>.types.ts` (`conversation`, `message`, `credit`, `paymentProof`, `stats`, `weeklyTip`, `piloto`, `media`, …). **Prohibido** un archivo/barrel único donde "todo cabe" (ni `types.ts` gigante ni `types/index.ts` que reexporta todo).
- **Solo `type`, nunca `interface`** (igual que §1).
- **Un nombre de type se define una sola vez** en el panel (WD 2026-12-08, §2): dos formas distintas llevan dos nombres que digan qué son.
- **Un archivo de types solo tiene types.** Funciones, constantes y helpers van a `client/src/lib/<tema>.ts` (p.ej. `lib/api.ts` para `apiFetch`/`buildApiUrl`, `lib/media.ts`).
- **Legado:** `client/src/types.ts` monolítico se parte en tarea propia; mientras tanto **nada nuevo** entra ahí.
