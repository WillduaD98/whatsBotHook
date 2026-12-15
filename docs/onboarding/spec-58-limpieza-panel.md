# spec-58: Limpieza de errores legados del panel (client/)

**WD (2026-12-15):** "sigamos con panel", siguiendo a spec-57 (servidor con lint:all en 0).

## Qué es
Medir y después limpiar los errores legados de `lint:all` del panel (`client/`), con el mismo criterio que spec-57:
- sin cambio de comportamiento visible;
- se reusa lo que ya existe;
- un archivo que se toca se corrige completo;
- lo que cambie algo visible, o pida borrar, va a WD.

## Pasos
1. **Inventario (solo lectura):**
   - Revisor: foto base-spec58, `lint:all` del panel con el conteo por regla y por archivo, y `npx tsc --noEmit`.
   - Implementador: plan por grupo (regla), con el arreglo y lo que reusa.
2. Números y plan a WD, en palabras simples. Si son muchos, se parte en entregas por grupo.
3. Por entrega: OK DE EDICIÓN → IMPL LISTO → revisión manual del Revisor (el panel no tiene tests, por decisión de WD) + client tsc/eslint 0 + suite del servidor sin cambios → PASA.
- **Medición del Implementador (2026-12-15):** client lint:all 0 y tsc 0. Las reglas del servidor que faltan en el panel (no-console, assertions never, type sobre interface) también dan 0 en seco. no-floating-promises y naming-convention no se pudieron medir. Falta que el Revisor lo confirme. Propuesta a WD: agregar esas 3 reglas a la config del panel (sin cambiar código) y medir no-floating-promises con lint de tipos.
- **Revisor confirma:** panel con lint:all 0, tsc 0 y 0 supresiones; `as` y `any` medidos aparte también en 0. spec-58 sin trabajo de limpieza. Propuesta a WD (pendiente): poner en .eslintrc.cjs del panel no-console, consistent-type-assertions never, consistent-type-definitions type y no-explicit-any explícita; no-floating-promises se mide primero.
- **WD (2026-12-15): "no"** a agregar reglas a la config del panel. spec-58 se cierra sin cambios. WD pregunta por el código viejo: el Revisor mide la deuda legada.
