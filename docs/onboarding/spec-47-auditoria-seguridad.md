# spec-47 — Auditoría de seguridad a fondo (solo lectura)

**Estado:** ✅ aprobado por WD por el enlace (2026-12-10), con el agregado 14. Se despacha al Revisor.
- WD aprobó la revisión por el enlace (2026-12-10): "Ok, dile que revise todo lo que propuso y además revise otro tipo de filtraciones de seguridad, intentos de fuerza bruta, clics excesivos, cualquier otro tipo de ataque que pudiésemos tener a la base de datos, desencriptar un token, algún log que quede por ahí con algún token, etcétera".

**Reglas de la auditoría:**
- La hace el Revisor (`whatsbothook-ed`) y **solo lee**: no edita código ni datos.
- **Nunca abre `.env` ni `.env.example`.** Solo verifica que `.env` esté en `.gitignore` y que no esté en el historial de git, con `git log --all -- .env`, sin mostrar su contenido.
- Nada contra producción: solo código, configuración, dependencias e historial de git.
- Cada hallazgo lleva un riesgo (alto, medio o bajo), dónde está (archivo y línea) y cómo se arreglaría.
- Cada arreglo va después como su propio spec, con la aprobación de WD.

## Qué revisa

1. **Puertas abiertas:** toda ruta de `/api` con `requireAuth`. Las únicas públicas son el login, el webhook (con token y firma HMAC), `/health` y la SPA; lo dice CLAUDE.md §23.
2. **Ver o cambiar lo ajeno:** roles del panel, ids que manda el panel sin revisar a quién pertenecen (BOLA) y campos de más en los PATCH y POST (mass assignment), sobre todo en las rutas de specs 35 a 46.
3. **Fuerza bruta y clics excesivos:**
   - límite de intentos en el login;
   - un límite global por IP;
   - límites en las acciones que mandan WhatsApp o escriben (aviso, reagendar, recordatorios, descartar), para que un clic repetido o un script no mande 100 mensajes;
   - el anti-abuso por número en el bot;
   - el tamaño máximo del body y de los archivos.
4. **Ataques a la base de datos:**
   - inyección NoSQL: objetos del cliente que llegan a filtros como `$gt` o `$ne`;
   - `$where` y regex construidas con texto del usuario (riesgo de ReDoS);
   - paginación sin tope;
   - que cada entrada pase por Zod;
   - permisos de la conexión, revisados como recomendación (lo que se puede ver desde el código).
5. **Tokens (JWT):**
   - firma y expiración verificadas en el servidor, con el algoritmo fijo (sin `none`);
   - un secreto que no tenga un valor por defecto débil;
   - duración del token;
   - nada sensible dentro del token (se puede leer sin la clave);
   - dónde lo guarda el panel (localStorage frente a XSS);
   - qué pasa al cerrar sesión o al desactivar un usuario.
6. **Contraseñas:** bcrypt con pepper, comparación segura y sin enumeración de usuarios ("usuario no existe" frente a "contraseña incorrecta").
7. **Secretos y tokens filtrados:**
   - logs, mensajes de error, URLs y respuestas con tokens de Meta, JWT, `MONGODB_URI` o contraseñas;
   - secretos escritos en el código;
   - el historial de git: claves que alguna vez se commitearon;
   - el build del panel: que no lleve secretos.
8. **Datos personales:** teléfonos, nombres y CURP en logs. Media de clientes servida sin sesión (`/uploads`). Respuestas que devuelven de más (`hash`, `__v`, campos internos).
9. **Webhook de Meta:** HMAC sobre el raw body con comparación de tiempo constante, idempotencia, reintentos y la llamada a URLs externas (SSRF, con su allowlist).
10. **Panel (navegador):** XSS con mensajes de clientes, CORS con allowlist, headers de seguridad y CSRF (no aplica mientras el token vaya en header).
11. **Archivos subidos:** tipo real del contenido, tamaño, nombres aleatorios y path traversal.
12. **Dependencias:** `npm audit` en el servidor y el panel, versiones fijas y lockfile.
13. **Scripts y tareas programadas:** que no impriman datos personales y que no se puedan disparar desde fuera.

14. **(Agregado de WD) Cambiar datos desde fuera y filtrar fotos o documentos.** WD: "Que alguien pueda cambiar desde fuera un dato, filtrar alguna foto, etc".
    - **Modificar cualquier dato desde fuera.** Recorrer **toda ruta y todo camino que escribe** en la BD, por las tres vías:
      - sin sesión;
      - con la sesión de otro usuario o de un rol menor;
      - por el webhook o WhatsApp: un mensaje o botón armado que cambie el estado de otro cliente, un `waId` o un id dentro del payload que no sea del remitente, o un payload falsificado sin firma.

      Para cada camino: qué lo protege y qué pasaría si falla.
    - **Filtrar o descargar una foto o documento de un cliente:**
      - adivinando la URL o el nombre del archivo (¿los nombres son aleatorios y largos o predecibles?);
      - por estáticos (`/uploads` y sus subcarpetas públicas: ¿cae ahí algo de clientes?);
      - por respuestas de la API que traen la ruta o la URL del archivo a quien no debe verla;
      - por el chat del panel, por los recordatorios, o por el reenvío de media de Meta (URLs de Meta que se guardan o se exponen);
      - por path traversal en el nombre;
      - por caché del navegador o de un proxy (headers de caché en respuestas con media).

## Entregable
Un reporte con la lista ordenada por riesgo:
- **Alto:** se arregla ya.
- **Medio:** el siguiente bloque.
- **Bajo:** deuda.

Para cada hallazgo, en lenguaje claro: qué podría hacer un atacante y qué tan fácil sería. WD decide qué se arregla.

## Resultado (Revisor, 2026-12-10)

Solo lectura. No se abrió ningún `.env*`. Hubo un intento accidental sobre `.env.example`, que bloqueó el sistema de permisos.

**ALTO**
- **A1 · Fotos de clientes en git:**
  - qué: 2 `.jpeg` en `server/public/uploads` versionados desde el commit f38c6a3, con el teléfono en el nombre;
  - cómo se arregla: `git rm --cached`, purgar el historial y forzar el push;
  - incidente LFPDPPP si el repo fue público.
- **A2 · Reportes de cobranza en git:** `Claude outputs/*.xlsx` (commit 3bb3073), probablemente con cartera real. Mismo tratamiento que A1, más `.gitignore`.
- **A3 · El tope del login se salta:**
  - la llave lleva el username sin normalizar: con espacios, cada variante cuenta aparte;
  - el contador se crea antes de validar, así que se puede llenar la memoria o quemar CPU sin sesión;
  - arreglo: Zod antes del tope, llave normalizada, tope por IP y por usuario, y un tope al tamaño del mapa.
- **A4 · Enumerar titulares por WhatsApp:**
  - con un número de crédito ajeno, el bot revela el nombre; con un "Sí" queda `clienteVerificado` y recibe la CLABE y la referencia;
  - el tope de intentos se reinicia;
  - arreglo: verificar por el teléfono del crédito, sin mostrar el nombre. **Lo decide WD** (cambia un diseño anterior).

**MEDIO**
- M1 · Sin roles en el panel. Además, la carga del CSV no registra quién la hizo.
- M2 · El token de 12 h no se puede revocar.
- M3 · El token en localStorage y sin CSP.
- M4 · Las acciones que mandan WhatsApp no tienen tope. El tope vive en memoria y depende de TRUST_PROXY.
- M5 · El bot no tiene tope por número (salvo la IA).
- M6 · La descarga de media de Meta no tiene timeout, ni tope de tamaño, ni revisión del contenido.
- M7 · Listados sin tope (mensajes de un chat, stats).
- M8 · El PATCH de conversaciones acepta `stage` y `verificationStatus` como texto libre y no registra quién lo hizo.

**BAJO**
- B1 · Sin `requireAuth` global en `/api`.
- B2 · JWT_SECRET sin largo mínimo y el algoritmo sin fijar.
- B3 · Se acepta la contraseña en texto y el pepper es opcional.
- B4 · El challenge del webhook sale como `text/html`.
- B5 · No se compara `phone_number_id`.
- B6 · `lastError` se guarda crudo.
- B7 · `console.*` y scripts de depuración con PII.
- B8 · Los nombres de la media llevan el teléfono, y hay un `Math.random`.
- B9 · La búsqueda de créditos no tiene tope de largo.
- B10 · Confirmar que la key de Maps esté restringida.
- B11 · `npm audit` del panel, solo en dev (vite high).
- B12 · El logger depende de la disciplina.
- B13 · El worker supone una sola instancia.
- B14 · Permisos mínimos del usuario de Mongo.

**Ya cubierto:**
- puertas;
- mass assignment;
- inyección NoSQL y ReDoS;
- JWT básico y contraseñas;
- secretos en el código y en el historial (sin hallazgos);
- `.env` nunca commiteado;
- webhook (HMAC, idempotencia, SSRF);
- XSS, CORS y headers;
- uploads y path traversal;
- la media de clientes privada, solo con sesión;
- WhatsApp no puede cambiar datos de otro, salvo A4.

## Respuestas de WD (por el enlace, 2026-12-10)
- **1:** "es privado y solo yo tengo acceso". Al no haber nadie más con acceso, no se trata como incidente LFPDPPP. Igual se limpia.
- **2:** "sí". Los Excel traen datos reales. Se sacan del repo y del historial.
- **3:** "limitar que si no es un mensaje directamente enviado desde Meta, limitar el tamaño de lo que pueden enviar para no llenar el disco. En caso de que sea un mensaje mandado directamente desde Meta, que no tenga limitación".
  - Se aclara con WD: todo lo que manda un cliente llega por Meta. Lo que no viene de Meta ya se rechaza por la firma, y los archivos del panel ya tienen tope. Su regla, así como está, deja sin tope lo de los clientes.
  - Pendiente de su respuesta.
- **La verificación por teléfono en lugar de por nombre (A4):** sin respuesta todavía. **No está aprobada.**
- **La limpieza de git la hace WD.** Solo se quitan las 2 `.jpeg` de la raíz de `uploads`, `test.txt` y `Claude outputs/`. **Las imágenes de marketing** (`broadcast`, `template` y `weekly-tip`) **NO se tocan**: se sirven públicas y sobreviven a los deploys de Render porque están en git.
- **M1 (roles del panel) en pausa por WD (2026-12-11).** WD: "permisos por usuario del panel no lo necesito de momento, lo skipeamos".
