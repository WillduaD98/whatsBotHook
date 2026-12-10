# spec-36 — "Por confirmar" dentro del embudo y quitar "Solicitudes por confirmar" (paso 2 de spec-31)

**Estado:** aprobado por WD. OK DE EDICIÓN el 2026-12-10, junto con spec-38. WD: "el commit lo haré todo junto… sigamos. Vamos con el punto 2 de por confirmar en el embudo y el motivo de no cumplió condiciones". Se edita encima de spec-35 sin commit; el Revisor toma su foto sobre el estado del PASA FINAL de spec-35.

## Por qué

WD (2026-12-09): "quiero que se quede trabajando en poner el apartado de solicitudes por confirmar que también lo metan en nuestro UI del embudo, parte de la experiencia, o sea que no tengas que viajar a otro lado fuera de ese embudo a confirmarlo".

WD (2026-12-09), sobre la propuesta del Arquitecto: "me parece bien. la quitamos del menú. 3.- hacemos las 3".

## Aprobado

1. **Marca en la tarjeta** de quien tiene la solicitud `POR_CONFIRMAR`: "📋 Por confirmar · quedan X h para responder". Muestra lo que queda de la ventana de 24 h de WhatsApp, calculada con `lastUserInteractionAt`, igual que hoy en "Solicitudes por confirmar". Si la ventana ya cerró, lo dice, como lo hace hoy la pantalla vieja.
2. **Contador arriba del tablero:** "N por confirmar". Al darle clic, el tablero muestra solo esas tarjetas; otro clic quita el filtro.
3. **Se quita del menú** "Solicitudes por confirmar" y se borra su código: `components/prospects/ProspectsPanel.tsx`, `PendingProspectList.tsx`, `ProspectDetails.tsx` y `usePendingProspects.ts`, más su ruta. Las piezas que reusa el embudo (`ProspectFiles`, `ConfirmVisitForm`, `useVisitConfirmation` y `useNow`, si aplica) se mueven a `components/shared/prospect/` o a `components/funnel/`; el inventario propone dónde.
4. **El servidor:** la ruta `GET /api/prospects` (la lista de pendientes) se borra si ya nadie la usa. `POST /api/prospects/:id/confirm` **se queda**. El inventario confirma quién llama a cada una.

## Reglas

- **Reusar, no duplicar:** el cálculo de la ventana de 24 h y su texto ya existen en `lib/prospect.ts`. Se reusan.
- La tarjeta ya trae `application` (spec-31); el inventario dice si la tarjeta del tablero (no la ficha) necesita `canConfirm` y `lastUserInteractionAt`. Si hacen falta, salen de la misma lectura del tablero, sin una consulta por tarjeta.
- Types en `types/`, `*Input`, TSDoc, límites en los archivos de límites. Archivo tocado = corregido completo. `FunnelCard.tsx` tiene complejidad 11 heredada: la marca va en `FunnelCardHeader.tsx` o `FunnelCardDetail.tsx`. Si hay que tocar `FunnelCard.tsx`, se corrige.
- Tests del servidor con esperados literales; panel con tsc, lint y build.

## Librerías evaluadas (Arquitecto, 2026-12-09)

Nada genérico: es reacomodo de UI y lógica que ya existe. Ninguna librería nueva.

## Prueba manual de WD

1. En el embudo, una solicitud por confirmar muestra "📋 Por confirmar · quedan X h".
2. El contador "N por confirmar" filtra el tablero.
3. "Solicitudes por confirmar" ya no sale en el menú.
4. Confirmar desde la ficha sigue funcionando igual.

## Inventario de Tests (2026-12-10)

- **Corrección:** la lista es `GET /api/prospects/pending`, no `GET /api/prospects`. Hoy solo la llama la pantalla vieja (`client/src/lib/prospect.ts:89`). `POST /api/prospects/:id/confirm` se queda, porque lo usa la ficha.
- **Se borran:**
  - los 6 tests de la lista y la fila GET de "las dos rutas son privadas";
  - los helpers que solo usa la lista.
- **Queda sin uso en producción, y el Implementador lo borra:**
  - `listPendingProspects` y `loadPendingLookups`;
  - `listPendingProspectsHandler`;
  - `toPendingProspectDto(s)`;
  - los types `PendingProspect*`.
- **Borde aprobado (Arquitecto):** una fila pide `GET /api/prospects/pending` con token y espera 404, para que la ruta no reviva sin querer.
- **Se decide con el inventario del Implementador:**
  - el nombre y la forma de los campos nuevos de la tarjeta: fecha ISO o null, y qué sale si no está POR_CONFIRMAR;
  - si el contador "N por confirmar" lo calcula el panel o lo manda el servidor. Si el tablero no trae todas las tarjetas (por columnas o por páginas), lo manda el servidor.

## Decisiones del Arquitecto con el inventario del Implementador (2026-12-10)

1. **Mover y borrar:**
   - Se mueven a `components/funnel/`: `ProspectFiles`, `ConfirmVisitForm`, `useVisitConfirmation` y `useNow`.
   - Se borran: `ProspectsPanel`, `PendingProspectList`, `ProspectDetails`, `usePendingProspects`, la carpeta `prospects/`, la entrada del menú (`lib/routes.ts`) y lo huérfano que listó el inventario, en panel y servidor. Se borra también `MAX_PENDING_PROSPECTS_LISTED`, si queda sin uso.
   - Se quedan: `toProspectApplicationFields`, `pendingProspectSchema` y los helpers de la ventana.
   - WD aprobó quitar la pantalla ("la quitamos del menú"), y eso cubre mover y borrar sus archivos.
2. **Campo de la tarjeta:** `pendingConfirmation: { lastUserInteractionAt: string | null } | null`.
   - No es null solo si `outcome === POR_CONFIRMAR` **y la tarjeta no está en una columna de Perdido**. La fecha va en ISO, o null si no hay.
   - Sale de las lecturas en lote de `funnelCardSupport.service`: `outcome` en la proyección del prospecto y `lastUserInteractionAt` en la lectura de `Conversation`, sin una consulta por tarjeta.
3. **Contador:**
   - **N lo cuenta el servidor** en la misma lectura del tablero, al lado de `tabCounts`, con un conteo de prospectos POR_CONFIRMAR. Así es exacto aunque una etapa traiga más tarjetas que `MAX_FUNNEL_ITEMS_PER_STAGE`.
   - El filtro es del panel, sobre las tarjetas cargadas.
4. **Archivos grandes:**
   - `client/src/types/funnel.types.ts` (502 líneas): al tocarlo **se parte** por concepto. Por ejemplo, los types de la tarjeta y el tablero se quedan, y los de movimientos y filtros se van a su archivo. No se hace excepción con `max-lines`.
   - `lib/funnelLabels.ts`: si pasa de 300 líneas, los textos nuevos van en un archivo de textos propio (por ejemplo `lib/funnelConfirmLabels.ts`).
5. **Textos (pendientes de WD; la propuesta reusa lo que existe):**
   - Ventana abierta: "📋 Por confirmar · Quedan 5 h 12 min para escribirle". Reusa `formatRemaining` tal cual.
   - Ventana cerrada: "📋 Por confirmar · Ya no se le puede escribir". Es un texto corto nuevo. El texto largo `WINDOW_CLOSED_TEXT` sigue en el diálogo de confirmar.
   - Contador: "N por confirmar".

**Contador: forma y qué cuenta (Arquitecto, 2026-12-10)**
- El campo va en la raíz de la respuesta del tablero: `pendingConfirmationCount: number`.
- **Cuenta las tarjetas que llevarían la marca.** Usa el mismo alcance que la vista del tablero (la misma pestaña y los mismos filtros que aplique la consulta), sin el tope por etapa, y solo las de prospectos con `outcome` POR_CONFIRMAR.
- **Perdido y bloqueados:**
  - una tarjeta en una columna de Perdido no lleva marca ni cuenta;
  - un bloqueado ya tiene `outcome` BLOQUEADO, así que tampoco cuenta.
- **Regla:** el número coincide con lo que muestra el filtro, salvo que una etapa pase el tope de tarjetas.

**✅ Textos aprobados por WD (2026-12-10):** "okay, me parece bien las opciones que me das". Son los del punto 5: "📋 Por confirmar · Quedan 5 h 12 min para escribirle" / "📋 Por confirmar · Ya no se le puede escribir" / "N por confirmar".

## Añadido: columnas largas en el tablero (WD, 2026-12-10)

WD: "los chats por ejemplo en 'calificando' tengo como 30 prospectos, se va demasiado para abajo la ventana y tengo que arrastrar para ver los otros procesos… se me hace estorboso". Sobre la opción A (cada columna con su propia barra): "La A me parece bien, si es lo mejor de UX/UI tipo tech que hay a la vanguardia hoy, si no, dame otra opción".

**Diseño:** es el patrón de los tableros kanban de hoy (Linear, Trello, Jira, GitHub Projects).
1. **Las columnas van en una sola fila horizontal,** no en filas que se acomodan solas como hoy (`grid auto-fill`). Si no caben, el tablero se recorre de lado.
2. **El tablero ocupa el alto de la pantalla,** y **cada columna baja por su cuenta** con su propia barra. La página ya no crece hacia abajo.
3. **El encabezado de cada columna se queda fijo arriba** (nombre y número) mientras se baja dentro de ella.
4. **Arrastrar sigue funcionando:** `@dnd-kit/core` (ya instalado, 6.3.1) baja solo la columna cuando se arrastra hacia el borde. No se instala nada.
5. **Ancho fijo por columna** (el mismo mínimo de hoy, 240 px), como constante en `client/src/lib/limits.ts` si es un número nuevo.

**Reglas:** solo es panel y estilo, en `FunnelBoard.tsx`, `FunnelColumn.tsx` y lo que haga falta en el CSS del embudo. Sin lógica nueva y sin tests (el panel no tiene). Se valida con tsc, lint y build, y lo prueba WD a mano.

**Librerías evaluadas (Arquitecto):** ninguna nueva. Es CSS y el auto-scroll que ya trae `@dnd-kit/core`.

**Prueba manual de WD:**
- con 30 en Calificando, las demás columnas siguen a la vista;
- se baja dentro de Calificando sin mover la página;
- arrastrar una tarjeta de abajo a otra columna funciona.

**IMPL LISTO (2026-12-10), decisiones del Arquitecto:**
- **`pendingProspectSchema` → `prospectApplicationFieldsSchema`:** se reduce a los 6 campos que usa la ficha. Se acepta, porque el nombre viejo describía la lista borrada (reemplaza el "se queda" del punto 1).
- **`DragOverlay` de `@dnd-kit/core`:** ya está instalado. Una copia sigue al puntero para que la tarjeta no se recorte en la columna con scroll. Se acepta. Lo de soltar en la columna correcta lo prueba WD a mano.
- **El filtro "N por confirmar" se mantiene al cambiar de pestaña.** Se acepta: el botón del filtro se ve activo y se quita con otro clic.

## ✅ PASA FINAL (Revisor, 2026-12-10), con spec-38 y el añadido de columnas

- **Toolchain:** 4166 tests; servidor y panel en 0. No se instaló nada.
- **Deploy:** servidor y panel juntos. No hay migración.
- **Prueba manual de WD:**
  - arrastrar cerca del borde de una columna larga;
  - ver el tablero en el teléfono.
