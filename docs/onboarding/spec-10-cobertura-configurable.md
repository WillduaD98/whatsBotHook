# spec-10 — Cobertura configurable desde el panel (flujo nuevo, tarea 1)

**Estado:** ✅ APROBADO por WD (2026-12-03: "sí, mándalo así"), despachado. Topes aprobados: radio 100 m–30 000 m; 9 estados activos y 9 ciudades activas por estado.
**Origen:** `flujo-prospectos-v1.md` (aprobado por WD 2026-12-03), etapa 1 "Cobertura en 3 pasos" y "Cobertura configurable desde el panel".

## Objetivo
Que el equipo administre desde el panel **estados, ciudades y círculos de cobertura** (colonias o ciudad completa) sobre un mapa de Google, y que el servidor tenga la función que responde "¿esta ubicación cae en cobertura?". **El bot todavía no la usa:** la conecta la tarea 2 (bot parte 1). Hasta entonces `geo.service.ts`, `coverage.service.ts`, `location.flow.ts` y `preSolicitud.flow.ts` **no se tocan** (los reemplaza el flujo nuevo).

## Decisiones de WD (2026-12-03: "okay, apruebo", tras el reporte del especialista en librerías)
1. **Mapa del panel:** `@vis.gl/react-google-maps` **1.10.2** fijo (MIT; trae `@googlemaps/js-api-loader` y `@types/google.maps`), con `<APIProvider disableUsageAttribution>`. Leaflet descartado (licencia Hippocratic no permisiva; Google prohíbe sus resultados sobre mapas ajenos).
2. **Buscador de colonias:** `PlaceAutocompleteElement` (Places API New) en el panel vía `useMapsLibrary('places')`, filtrado a México. **El servidor no llama a Google** (la allowlist §24 no cambia; la ubicación del prospecto nunca sale). Clave en el panel: `VITE_GOOGLE_MAPS_API_KEY`, que **WD** crea en Google Cloud con restricción por dominio del panel y solo "Maps JavaScript API" + "Places API (New)", y pone en su `.env`/Render. **Nadie lee ni edita ningún `.env*` (incluido `.env.example`)**: el Arquitecto le dice a WD qué variable agregar. La clave se lee de `import.meta.env` en un solo archivo de `client/src/lib/` y se valida con Zod.
3. **Regla de Google de 30 días:** el buscador solo mueve el mapa; **el centro del círculo lo pone el admin con clic/arrastre** (dato nuestro). Se guarda: centro del admin, radio, nombre y `place_id` (permitido para siempre). **No** se guarda la lat/lng que devuelve Google.
4. **"¿Cae en el círculo?":** función propia pura (haversine), `*Input`, TSDoc y tests; sin librería. El radio de la Tierra es constante física (no límite); radio mínimo y máximo de un círculo van a `shared/limits.constants.ts` y `client/src/lib/limits.ts`.
5. **Tipos de círculo:** `CON_COBERTURA` · `REVISAR_ASESOR` (sigue el flujo, expediente 🟡, nunca rechazo) · `SIN_COBERTURA` (huecos; **gana** si se cruza con otro). Fuera de todo círculo → sin cobertura. Prioridad: SIN_COBERTURA > REVISAR_ASESOR > CON_COBERTURA (misma prioridad que `classifyCoords` hoy).

## Decisiones pendientes de WD
- **P1 ✅ (WD, 2026-12-03: "si"):** cualquier usuario con sesión edita la cobertura; **cada cambio queda registrado** (quién —del token—, cuándo, qué). Roles en su tarea propia.
- **P2 ✅ (WD, 2026-12-03: "empecemos con ninguna y las vamos a definir en el panel"):** la cobertura **arranca vacía**: sin siembra; estados, ciudades y círculos se dan de alta desde el panel. Las cajas de `geo.service.ts` no se migran.
- **P3 ✅ (WD, 2026-12-03: "solo se dibujan los circulos y con eso"):** no existe modo "toda la ciudad / solo colonias". Solo círculos (grandes o chicos) con su tipo; la ciudad completa es un círculo grande.

## Modelo de datos (colecciones nuevas, separadas de `Conversation`)
- **`CoverageState`** — estado: `name`, `active`, timestamps. Nombre único (comparado normalizado).
- **`CoverageCity`** — ciudad: `stateId`, `name`, `active`, timestamps. Nombre único dentro de su estado.
- **`CoverageCircle`** — círculo: `cityId`, `name` (colonia o "León completo"), `kind` (`CON_COBERTURA` | `REVISAR_ASESOR` | `SIN_COBERTURA`), `center { lat, lng }` (lo pone el admin), `radiusMeters`, `googlePlaceId` (opcional), `active`, timestamps.
- **`CoverageChange`** — registro de cambios: `actor` (usuario del token, §23), `action` (crear / editar / activar / desactivar), `entity` (estado / ciudad / círculo), `entityId`, `at`, resumen de lo que cambió (sin datos personales: la cobertura no los tiene). Solo se escribe (no se edita ni borra).
- No se borra nada físicamente: se **desactiva** (lo que el bot usa son solo los activos).

## Servidor
- Rutas REST nuevas bajo `/api/coverage/*`, **todas con `requireAuth`** (nacen privadas, §23): listar estados con sus ciudades y círculos; crear/editar/activar-desactivar estado, ciudad y círculo; listar registro de cambios.
- Entrada con **Zod** (`schemas/coverage.schema.ts`; reglas de uso de spec-08). Salida con **DTO** (sin `_id`/`__v`; `id` string; fechas ISO). Whitelist de campos en escrituras (§23).
- Errores en `errors/CoverageErrores.ts` (`DomainError`): nombre repetido, ciudad/estado inexistente, radio fuera de rango.
- **Función pura** `classifyCoverage` (mapper/archivo de dominio propio): recibe la ubicación y la lista de círculos activos → `CON_COBERTURA` | `REVISAR_ASESOR` | `SIN_COBERTURA`, con haversine propio y la prioridad de la decisión 5. Tests con distancias conocidas (esperados literales). El bot la usará en la tarea 2.
- Límites nuevos en `shared/limits.constants.ts` (y su par en `client/src/lib/limits.ts`): radio mínimo **100 m** y máximo **30 000 m** (propuesta; WD puede cambiarlos); largo máximo de nombres; **máximo 9 estados activos y 9 ciudades activas por estado** (las listas de WhatsApp aceptan 10 opciones y una es "Otro estado"/"Otra ciudad").

## Contrato técnico (Arquitecto, 2026-12-03, a pedido de Tests; dentro de lo aprobado por WD)
- **Función:** `classifyCoverage({ location, circles })` en `server/src/mappers/coverageClassify.mapper.ts`, types en `types/coverage.types.ts`. Recibe círculos con `active` **efectivo** (el service lo calcula: círculo, ciudad y estado activos) y **la función ignora los inactivos**. Devuelve `CON_COBERTURA | REVISAR_ASESOR | SIN_COBERTURA`. Tests con ±1 m (sin igualdad exacta de flotantes).
- **Rutas** (todas `requireAuth`): `GET /api/coverage` (árbol estados → ciudades → círculos) · `POST /api/coverage/states` · `PATCH /api/coverage/states/:id` · `POST /api/coverage/states/:stateId/cities` · `PATCH /api/coverage/cities/:id` · `POST /api/coverage/cities/:cityId/circles` · `PATCH /api/coverage/circles/:id` · `GET /api/coverage/changes`. Crear → 201; editar → 200.
- **Códigos:** Zod/forma inválida o radio fuera de rango → 400; estado/ciudad/círculo inexistente → 404; nombre repetido o tope de 9 activos → 409.
- **Registro:** `action` = `CREATE | UPDATE | ACTIVATE | DEACTIVATE`; `entity` = `STATE | CITY | CIRCLE`; `actor` = `sub` del token.
- **DTO:** opcional ausente (`googlePlaceId`) → no se manda (igual que spec-08).
- **Tope de 9 activos:** se revisa en el servidor al crear y al activar, de forma que dos cambios simultáneos no dejen 10 (el Implementador propone cómo, atómico, en su cascada).
- **BD falsa de los tests (opción A de Tests):** el Implementador pasa a Tests, antes de escribir, la lista de operaciones de Mongoose por modelo; Tests arma el fake con ese contrato. Sin librería nueva.

## Decisiones de WD sobre bordes y textos (2026-12-03: "apruebo")
1. **Largo máximo de nombre** (estado, ciudad, círculo): **60** caracteres (a `limits.constants.ts` / `lib/limits.ts`).
2. **Nombre repetido:** se compara normalizado (trim, sin acentos, sin mayúsculas: reusar `utils/normalize.ts`) dentro de su padre, **contra activos e inactivos** → 409; el equipo reactiva el existente.
3. **Padre inactivo:** activar una ciudad o círculo con padre inactivo **se permite**; el bot solo usa un círculo si círculo, ciudad y estado están activos (`active` efectivo). Reactivar un estado/ciudad **cuenta** para el tope de 9.
4. **Orilla:** distancia **igual o menor** al radio = dentro (como `classifyCoords` hoy).
5. **Textos de error (literales):**
   - Repetido: "Ya existe un estado con ese nombre." · "Ya existe una ciudad con ese nombre." · "Ya existe una zona con ese nombre."
   - Tope: "Ya hay 9 estados activos; desactiva uno antes." · "Ya hay 9 ciudades activas en este estado; desactiva una antes."
   - Radio: "El radio debe estar entre 100 metros y 30 km."
   - Inexistente: "No encontramos ese estado." · "No encontramos esa ciudad." · "No encontramos esa zona."
   - Forma inválida (Zod): "Revisa los datos e intenta de nuevo."

## Decisiones de WD sobre la cascada del Implementador (2026-12-03: "apruebo … contador, registro del usuario, frase corta por cambio, 4 y 5")
1. **Tope de 9 atómico (opción A):** colección `CoverageCounter` (`_id` = `activeStates` | `activeCities:<stateId>`, `activeCount`). Al crear activo o activar: upsert con `$setOnInsert` → `findOneAndUpdate({ activeCount: { $lt: 9 } }, { $inc: 1 })` (null → 409) → escritura; si la escritura falla, `$inc: -1`. Al desactivar: escritura y `$inc: -1`. **Deuda chica:** si el proceso cae entre reservar y escribir, el contador queda 1 arriba (se corrige recontando con `countDocuments`).
2. **Actor del registro:** `middleware/auth.ts` (`requireAuth`) y `types/express.d.ts` entran **completos**: el `sub` del token verificado se lee con Zod y se deja en `req.authUser: { username }` (declaration merging). Token válido sin `sub` de texto → 401. Para el resto del panel no cambia nada (los tests de sesión existentes lo confirman).
3. **`summary` del registro:** frase corta en español, sin datos personales (p.ej. 'Alta del estado "Guanajuato"', 'Cambio de radio de "Centro": 800 → 1200 m', 'Desactivó la ciudad "León"'). DTO de `/changes`: `{ id, actor, action, entity, entityId, summary, at }` (ISO).
4. **`GET /api/coverage/changes`:** los **últimos 200** (`MAX_COVERAGE_CHANGES_PANEL` en `limits.constants.ts`); los demás siguen guardados.
5. **`googlePlaceId`:** tope de entrada **512** (`MAX_GOOGLE_PLACE_ID_LENGTH` en `limits.constants.ts`).
- **Correctitud del contador (Revisor, 2026-12-03; detalle técnico de la decisión 1):** activar/desactivar es **condicional** (`findOneAndUpdate({ _id, active: false }, { active: true })` y al revés); solo quien **de verdad cambió** el documento mueve el contador (si no coincide, se devuelve la reserva; desactivar solo resta si cambió). Así, "activar" dos veces o dos desactivaciones simultáneas no descuadran el tope. **No se cambia de padre:** el PATCH de ciudad no acepta `stateId` ni el de círculo `cityId` (fuera de la whitelist); para mover, se desactiva y se da de alta en el otro lugar.

## Decisiones finales de WD antes del PASA (2026-12-03: "si", a las dos)
1. **Quien llega segundo en una carrera:** si dos personas activan (o desactivan) lo mismo al mismo tiempo, la segunda recibe **200** con el elemento tal como quedó (ya activo / ya inactivo), **sin error**, **sin registro de cambio** y **sin mover el contador**.
2. **Usuario de la sesión:** tope **64** caracteres como `MAX_AUTH_USERNAME_LENGTH` en `limits.constants.ts` (mismo 64 que el inicio de sesión). El 64 que sigue dentro de la regex del login queda como deuda de spec-09.

## Un solo `.env` para servidor y panel (WD, 2026-12-04: "sí, mándalo así")
- WD no quiere dos archivos `.env`. En `client/vite.config.ts` se agrega `envDir: '../server'` para que el panel lea el mismo `.env` del servidor.
- Vite solo expone al navegador lo que empieza con `VITE_`; el resto de las variables no llega al panel.
- En Render no cambia nada: es un solo servicio, la variable se agrega en su configuración y se vuelve a desplegar.
- Nadie lee ni edita ningún `.env*`.
- Alcance: solo `vite.config.ts`. Lo que el Implementador vea mal en el resto del archivo se reporta al Arquitecto antes de tocarlo.
- **Archivo completo (WD, 2026-12-04: "me parece bien"):** se quita el proxy `/graphql` → `localhost:3001` (GraphQL ya no se usa) y se pone el comentario de arriba con el propósito del archivo (§10).
- **Caso raro de la carrera con el tope casi lleno → deuda (WD, 2026-12-04: "dejemoslo como deuda, de momento no creo que suceda"):** con 8 de 9 activos, si dos personas activan el mismo elemento a la vez, la segunda recibe 409 "tope lleno" en vez de 200; lo guardado queda correcto.

## Panel
- Pantalla nueva **"Cobertura"** en el menú ☰ (patrón de "Campañas", spec-06): lista de estados → ciudades; al elegir ciudad, mapa con sus círculos coloreados por tipo (verde con cobertura, amarillo revisar, rojo sin cobertura).
- Alta de círculo: buscar colonia (autocompletado de Google, solo mueve el mapa) → clic para poner el centro → arrastrar el radio → nombre y tipo → guardar. Editar: mover/agrandar/cambiar tipo; activar/desactivar.
- Pestaña o sección "Cambios" con el registro (quién, cuándo, qué).
- Schemas Zod del panel en `client/src/schemas/coverage.schema.ts`; lectura con `readSchemaResponse`; types en `client/src/types/coverage.types.ts`; piezas ≤50 líneas (§25).
- Sin clave de Google → la pantalla muestra un aviso claro y no se rompe.

## Orden
1. Tests (función de clasificación + rutas por HTTP con `requireAuth` real) → 2. servidor → 3. panel (instala `@vis.gl/react-google-maps` 1.10.2 fijo) → PASA único → prueba manual de WD (dar de alta un estado, una ciudad y un círculo de cada tipo; mover y agrandar; desactivar; ver el registro). Deploy servidor + panel **juntos**. No cambia nada para los clientes del bot.

## Librerías evaluadas
Reporte del `library-specialist` (2026-12-03): mapa → `@vis.gl/react-google-maps` 1.10.2 (aprobada); autocompletado → sin dependencia nueva; punto en círculo → in-house (haversine). Descartadas: `@react-google-maps/api` (sin release ~1 año, dependencias viejas), `react-leaflet`/`leaflet` (licencia y términos de Google), `@googlemaps/google-maps-services-js` y `@googlemaps/places` (no hace falta servidor), `geolib`/`@turf/distance` (una fórmula). Mongo `$geoWithin` resuelve la pregunta al revés; `$geoNear` solo si hubiera miles de círculos. Instalación: Implementador, versión fija, `npm audit` sin avisos nuevos (Revisor verifica). **No usar "Places Aggregate API"** (términos de Google 14.3 prohíben usarla para decisiones de crédito).

## Reglas de ejecución
- El Implementador manda **antes de editar** la lista de archivos existentes que toca (p.ej. `routes/api/index.ts`, menú ☰ del panel, `App`/pantallas) con líneas y errores de lint; archivo tocado = completo; si algo arrastra más, se detiene.
- Toda pieza genérica no listada aquí → se detiene y avisa (§13). Nadie instala nada fuera de `@vis.gl/react-google-maps` 1.10.2.
- Diffs al IDE de WD; sin commits; nadie toca `.env*`.
