# spec-32 — Ciudad y zona de cobertura, con link al mapa, en la tarjeta del embudo

**Estado:** aprobado por WD y despachado (2026-12-09), después del PASA de spec-31.

## Por qué

WD (2026-12-09): "en la card la ubicación dice 'cobertura', puedes mejor que me diga la ciudad de la cobertura, es más fácil identificarlos y saber a qué asesor redirigirlos".

WD (2026-12-09): "me pasas esa cobertura y un url metido en un a='', para que al darle click me mande el punto del google maps, o me abra el mapa el que tu consideres mejor. esto para que yo de ese resumen sin abrir el chat pueda pasarle toda la info a mis asesores para que lo prospecten".

Hoy la línea de ubicación de la tarjeta solo dice el tipo de cobertura, por ejemplo "Con cobertura" (`client/src/lib/funnelLabels.ts:239`, `coverageLine`).

## Aprobado por WD

La línea de ubicación de la tarjeta (`FunnelCardDetail.tsx`) queda así:

> 📍 **León** · Col. Centro · Con cobertura · **Ver en mapa**

- **Ciudad:** la de la **zona de cobertura donde cayó la ubicación** (`Prospect.matchedCircleId` → zona → su ciudad). Puede ser distinta de la que eligió en el bot. Si no cayó en ninguna zona, se usa la ciudad que eligió.
- **Zona:** el nombre de la zona de cobertura (`CoverageCircle.name`), si cayó en una. El Arquitecto la incluye porque WD pidió "toda la info" para pasarla a sus asesores.
- **Tipo de cobertura:** igual que hoy.
- **"Ver en mapa":** link que abre Google Maps en el punto exacto que mandó el cliente, en pestaña nueva. Elección del Arquitecto: abrir el mapa en el punto se puede copiar y mandar tal cual al asesor. Se usa la **misma** función de spec-28 (`googleMapsPointUrl`, `client/src/lib/googleMaps.ts`), sin duplicarla.
- Si el cliente todavía no manda su ubicación, la línea queda como hoy.
- En todas las columnas donde hoy sale esa línea, no solo en dos.

## Qué hace

**Servidor**

- `FunnelProspectDetailDto` (`types/funnelBoard.types.ts`) suma:
  - `coverageCityName`: la ciudad de la zona, o la que eligió;
  - `coverageZoneName`: o `null`;
  - `businessLocation`: `GeoPoint | null`, reusando `toGeoPointOrNull` de `mappers/geoPoint.mapper.ts`.
- Los nombres de ciudad y zona salen de lo que el tablero ya lee por tablero (`readCardSupport` y el catálogo de cobertura con `coverageNames`), con **una sola** lectura de zonas para todo el tablero, no una por tarjeta. El inventario dice de dónde se toman y reusa lo que exista (`cityNameOf`, el catálogo de nombres, etc.).
- No se manda el texto de la ubicación, solo el punto. `GET /api/funnel` sigue con `requireAuth`.

**Panel**

- El schema y los types de la tarjeta con los campos nuevos (`geoPointSchema` exportado en spec-28).
- `coverageLine` en `lib/funnelLabels.ts` arma "Ciudad · Zona · Tipo". La línea de `FunnelCardDetail.tsx` suma el link "Ver en mapa" (`target="_blank"`, `rel="noopener noreferrer"`), con el texto `GOOGLE_MAPS_LINK_TEXT` que ya existe. Si la tarjeta entera abre la ficha al hacer clic, el clic del link **no** debe abrirla.

## Librerías evaluadas (Arquitecto, 2026-12-09)

- Se reusan `googleMapsPointUrl` (spec-28), `toGeoPointOrNull` y los nombres de cobertura. Nada nuevo.
- Conclusión: ninguna librería nueva.

## Reglas (recordatorio)

- Types solo en `types/`.
- `*Input` en toda función nueva o tocada; sin `any`, `as` ni `interface`; TSDoc.
- Archivo tocado = corregido completo.
- Nada de PII en logs: ni coordenadas.
- Tests del servidor, con esperados literales:
  - ciudad y zona de la zona donde cayó;
  - la ciudad elegida si no cayó en una zona;
  - `null` sin ubicación;
  - una sola lectura de zonas por tablero.
- Panel: sin tests. Verificación con tsc, lint y build.

## Prueba manual de WD

1. En el embudo, una tarjeta de alguien que mandó su ubicación muestra "📍 Ciudad · Zona · Con cobertura · Ver en mapa".
2. "Ver en mapa" abre Google Maps en el negocio, sin abrir la ficha.
3. Si eligió León pero su negocio cayó en una zona de Silao, dice Silao.

## Casos de borde (Arquitecto, 2026-12-09, a pregunta de Tests y del Revisor)

Aplican la regla de WD: "si no cayó en una zona, la ciudad que eligió" y "sin ubicación, la línea queda como hoy".

- **(a) Sin ubicación:**
  - `coverageCityName`, `coverageZoneName` y `businessLocation` son `null`, y la línea queda como hoy, solo con el tipo;
  - con ubicación pero sin zona, la ciudad elegida sale con `cityNameOf`, que ya existe. Si eligió "Otro", va su texto.
- **(b) La zona ya no existe (se borró):** se usa la ciudad elegida y la zona queda en `null`. El tablero no se rompe.
  - **La zona está desactivada pero existe:** se muestra su nombre y su ciudad, porque el negocio sigue estando ahí. Si la lectura del catálogo solo trae zonas activas, el inventario lo dice y se trata igual que una zona borrada.
- **(c) La zona existe, pero su ciudad ya no está en el catálogo:** se usa la ciudad elegida y se conserva el nombre de la zona.
- **Minimización:** la tarjeta ahora manda el punto, pero sigue **sin** fotos ni comprobante. Se corrige el TSDoc de la proyección de `funnelCardSupport`.
- **Una sola lectura de zonas:** queda fijada con un test.
- **El clic en "Ver en mapa":** no debe abrir la ficha. Si para lograrlo hay que tocar `FunnelCard.tsx` (complexity 11 heredada), el Implementador avisa antes.

## Decisiones del inventario (Arquitecto, 2026-12-09)

- **Se aprueba la propuesta del inventario.** La tarjeta pide `matchedCircleId` y `location` en `PROSPECT_SUMMARY_PROJECTION`. `readMatchedCircles` lee las zonas **una vez** por tablero, con la proyección `name` y `cityId`. Los `cityId` de las zonas se suman a la **misma** lectura de `findCoverageNames`. La pura `toCoverageZonesByWaId` arma la ciudad y la zona; si el archivo pasa del tope de líneas, va en `mappers/funnelCoverage.mapper.ts`. El componente `FunnelCoverageLine.tsx` recibe `FunnelProspectDetailInput`.
- **Corrección del caso (c):** si la zona existe pero su ciudad no está en el catálogo, `coverageCityName` es la **ciudad elegida** (`cityNameOf`), no `null`, y se conserva el nombre de la zona.
- **Caso (b):** la lectura busca por `_id` y no filtra por activas. Una zona desactivada que todavía existe muestra su nombre; una borrada cae a la ciudad elegida.
- **Confirmaciones:**
  - (1) sin `businessLocation`, la línea queda como hoy: solo el tipo;
  - (2) los clientes cargados quedan sin línea.
- **El clic en "Ver en mapa":** solo el nombre abre la ficha y solo el asa arrastra, así que el link no necesita `stopPropagation`. `FunnelCard.tsx` no se toca.

## Ronda 1 del Revisor: NO PASA, y la decisión de WD (2026-12-09)

- **Regresión del caso (a)**, la encontró Tests: sin `location`, el DTO tiene que mandar los 3 campos en `null`.
- **B1 (§6):** `funnelCoverage.mapper.ts` repetía la búsqueda de `cityNameOf`. Se reusa la función.
- **B2 (§6):** `coverageLine` repetía el "unir partes con ' · '" de `prospectSummaryLine`. Va a una función compartida en `lib/`.
- **La ciudad salía dos veces en la tarjeta.** WD: **"A"**. Cuando hay ubicación (`businessLocation`), `prospectSummaryLine` **ya no muestra** la ciudad elegida y queda solo la de la línea de cobertura. Sin ubicación, el resumen sigue como hoy. Esto cambia la tarjeta aprobada en spec-14 A6c, con aprobación escrita de WD.

## ✅ PASA FINAL (Revisor, 2026-12-09)

- **Rondas:**
  - 1: NO PASA (B1, B2 y la regresión del caso (a));
  - 2: PASA.
- **Pruebas:** 3877 tests (antes 3865). Servidor y panel en 0.
- **Deploy:** servidor y panel **juntos**; no hay migración.
