# spec-22: la Cartera no deja bajar (tabla cortada) — arreglo, reportado por WD

**Reporte de WD (2026-12-08):** "card de cartera>al corriente, no me deja scrollear hacia abajo cuando los clientes nos e ven en la pantalla … sale cortado de ahi para abajo y no hay forma de bajar si no es quitando zoom al navegador".

## Causa (diagnóstico del Arquitecto, por lectura de código)
- `.stats-panel` (index.css:340) es una columna flex con alto fijo y `overflow-y: auto`.
- El contenedor de la tabla (`PortfolioPanel.tsx:38`) tiene `tw:overflow-hidden`.
- Un hijo de flex con overflow distinto de visible puede encogerse por debajo de su contenido (su `min-height` deja de ser automático), así que la tabla se encoge al alto que sobra y **recorta** las filas. El panel ya no tiene nada que desplazar.
- Pasa en escritorio, que es donde se ve la tabla.

## Arreglo
- Se agrega `tw:shrink-0` al contenedor de la tabla en `PortfolioPanel.tsx:38`. Se conservan las esquinas redondeadas.
- Se revisa si el Embudo u otro panel con `stats-panel` tiene un contenedor igual que también recorte. Solo se corrige si se comprueba en el navegador.
- **Verificación obligatoria en el navegador:**
  - en la pestaña Al corriente, con más filas de las que caben, se baja con la rueda hasta el paginador;
  - en el celular, las tarjetas también bajan hasta el final.
- Sin cambios de servidor.

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Cambio:** una línea (`tw:shrink-0`, PortfolioPanel.tsx:38). Panel: tsc, lint y build en 0.
- **Medición:**
  - en la app montada, de 813/813 a 813/4810;
  - en headless, de 600/600 a 600/3100.
- El Embudo y los demás paneles no tienen el mismo problema.
- **Prueba de WD:** en computadora, bajar con la rueda hasta el último cliente y el paginador.
