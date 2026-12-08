# spec-24: franjas claras arriba y abajo en el celular (Embudo y Cartera) — APROBADO por WD (2026-12-08)

**Reporte de WD (2026-12-08, vía whatsbothook-2b):** en Safari del iPhone, en el Embudo, el panel es oscuro pero arriba (detrás de la hora y la batería) y abajo (detrás de la barra del navegador) se ven franjas gris claro.

## Diagnóstico (lectura de código y de la captura)
- `body` tiene `background-color: var(--bg-color)` = `#d1d7db`, el gris claro de WhatsApp (`client/src/index.css:4` y `:20`).
- El oscuro `#0e0e11` (`--color-bg` en `styles/funnel.css:12`) solo pinta el contenedor del panel.
- Safari en iPhone pinta la zona de la barra de estado y la de la barra del navegador con el fondo de la página (`html`/`body`). Por eso salen grises.
- El resto del panel (chats y otros paneles) es claro, así que **no se puede volver oscuro el `body` para todos**: las otras pantallas quedarían con orillas oscuras.

## Propuesta (solo CSS, sin JS)
- **Fondo oscuro solo mientras se ve una pantalla oscura:** `html:has(.<clase raíz del panel oscuro>), body:has(...)` → `background-color` = el mismo token oscuro. `:has()` funciona en Safari 15.4 o más nuevo.
- **La clase raíz:** una sola clase compartida por FunnelPanel y PortfolioPanel. Se reutiliza si ya existe; si no, se crea una.
- **`<meta name="theme-color">`:** no se agrega por ahora. El panel mezcla pantallas claras y oscuras, y Safari reciente toma el color del fondo.
- **Verificación obligatoria en el navegador** (en emulación de iPhone y en la Cartera):
  - Embudo y Cartera con orillas oscuras;
  - los chats y los otros paneles con orillas claras, como hoy.
- **Prueba de WD:** en su iPhone real, después del deploy.
- Sin cambios de servidor.

## Aprobado por WD (2026-12-08)
- **Cita** (vía whatsbothook-2b): "WD da el OK a spec-24 (orillas oscuras en el celular en el Embudo y la Cartera). Despáchalo en paralelo con el reporte de "no te entendí". Al terminar, mándale la prueba para que la haga en su iPhone."
- **Corre en paralelo con spec-23 paso 1:** spec-23 es solo del servidor y spec-24 solo del panel (`client/`), así que no se cruzan. La foto y el diff de spec-24 se limitan a `client/`.
- **Inventario aprobado (Arquitecto):**
  - el token es `var(--tw-color-bg)`, ya en `:root` por el `@theme`, sin hex nuevo;
  - la clase raíz nueva es `dark-screen`, en FunnelPanel y PortfolioPanel;
  - la regla va en styles/funnel.css, fuera de las capas.
- **Escritorio > 1600 px:** las orillas a los lados también se ven oscuras con el Embudo o la Cartera abiertos. Se acepta por coherencia, sin limitarlo a móvil.

## ✅ PASA FINAL del Revisor (2026-12-08)
- **Resultados:** tsc, lint y build del panel en 0.
- **Medición a 390×844:** html y body en #0e0e11 con `.dark-screen`; sin ella, body en #d1d7db como antes.
- **Prueba de WD:** en su iPhone, después del deploy.
