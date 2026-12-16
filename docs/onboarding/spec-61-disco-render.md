# spec-61: Archivos en el disco persistente de Render

## Problema
Hoy `config/paths.ts` fija `privateMediaPath = <server>/storage/private-media` y `uploadsPath = <server>/public/uploads`. En Render esa carpeta es temporal: todo se borra en cada deploy o reinicio (comprobantes, fotos de WhatsApp, imágenes subidas desde el panel).

## WD APRUEBA (2026-12-16): "okay, opcion A, vamos plantenando el codigo, y en lo que codifican vamos haciendo el setup en render"
- **Opción A:** un disco de Render montado en `/var/data`, más una variable de entorno `MEDIA_ROOT` con esa ruta.
- **Código:**
  - si `MEDIA_ROOT` existe, `privateMediaPath = MEDIA_ROOT/private-media` y `uploadsPath = MEDIA_ROOT/uploads`;
  - si no existe (desarrollo), todo sigue como hoy;
  - la variable se valida en `config/env.ts`, con Zod: ruta absoluta;
  - lo que se sirve y la protección no cambian: el estático de marketing por subcarpeta y `/api/media` con requireAuth.
- **Datos de WD (Render):** el disco y la variable los configura WD. Nadie lee ni edita archivos .env; la variable se le indica a WD.
- **Se le informó a WD:**
  - los archivos que hoy están en el servidor se pierden en el deploy que agrega el disco;
  - sin réplicas y unos segundos fuera en cada deploy;
  - una copia diaria que se guarda 7 días;
  - el tamaño solo puede crecer;
  - la protección sigue igual;
  - el borrado de prospectos inactivos borra sus archivos del disco;
  - los archivos de clientes no se borran.

## Inventario pendiente (Implementador, solo lectura)
- Todos los usos de `privateMediaPath`, `uploadsPath`, `serverRoot` y `public/`.
- ¿Hay archivos en `public/uploads` que vienen del repo (commiteados)? Si es así, cómo no perderlos al mover `uploadsPath` al disco.
- ¿Algo crea las carpetas al arrancar (mkdir)? Con un disco vacío, las subcarpetas tienen que crearse solas.
- **Decisión pendiente:** en producción, sin `MEDIA_ROOT`, ¿se falla al arrancar (falla cerrada) o se avisa en el log? Recomendación del Arquitecto: fallar al arrancar en producción, para que nunca se escriba en silencio a la carpeta temporal. Va a WD con el inventario.

## Bordes de Tests: decisiones del Arquitecto (2026-12-16)
1. **MEDIA_ROOT vacío ("")** es inválido: el arranque falla.
2. **Una ruta relativa** también hace fallar el arranque, con el nombre de la variable y sin su valor, como el resto de env.ts.
3. **"/var/data/"** se normaliza con path.join, sin doble diagonal.
4. **Producción sin MEDIA_ROOT:** pendiente de WD. No se fija hasta que esté decidido.
5. **Carpetas:** el arranque crea private-media y uploads (recursive, idempotente) y falla ruidosamente si no puede. Las subcarpetas las crea quien escribe, como hoy, salvo lo que diga el inventario sobre el estático.
6. **Lo protegido no cambia:** con MEDIA_ROOT, la raíz de /uploads da 404, las subcarpetas de marketing se sirven desde MEDIA_ROOT/uploads/<subcarpeta> y /api/media pide sesión. Se prueba con la app real y un MEDIA_ROOT temporal.
7. **Path traversal:** "../" sigue rechazado, con la misma regla de utils/mediaPath.
8. **Los tests existentes siguen sin MEDIA_ROOT.** Solo un archivo nuevo prueba con la variable.

## Riesgos del Revisor (foto base-spec61), 2026-12-16
- **Se aceptan como condiciones técnicas:**
  - 1: tests de lo público: la raíz /uploads da 404, `../` y `%2e%2e` dan 404, y /api/media sin token da 401;
  - 2: Zod para MEDIA_ROOT: absoluta, normalizada, sin barra final, que no sea "/" ni esté dentro del repo;
  - 3: mkdir al arrancar de private-media y de las 4 subcarpetas de marketing, en una función con *Input, que truena al arrancar si no hay permiso;
  - 5: la falla cerrada se decide en env.ts, con la validación y sin un if regado (si WD elige A);
  - 7: debug-path.js va a backlog.
- **A WD (pendiente):**
  - 0: 2 fotos de un cliente (más test.txt) están versionadas en git, en server/public/uploads/ (commit f38c6a3). Sacarlas del repo con `git rm --cached` lo hace WD, porque es una operación de git. Limpiar el historial también es de WD.
  - 4: 31 imágenes de marketing versionadas (broadcast, template, weekly-tip), a las que apuntan plantillas y difusiones en la BD. Recomendación (a): al arrancar, copiarlas del repo al disco si faltan, sin pisar.
  - 5: producción sin MEDIA_ROOT → no arranca (A).
  - 6: las copias diarias del disco guardan PII hasta 7 días después de un borrado. Es un riesgo a aceptar.
- **Inventario del Implementador, decisiones técnicas del Arquitecto:**
  - **Imágenes de marketing del repo:** opción A del Implementador. Para las 4 subcarpetas se sirve primero el disco y después la copia del repo, en solo lectura. Sin copiar nada y sin servir la raíz. Reemplaza la (a) del Revisor: hace lo mismo con menos código. Test: un archivo que solo está en el repo se sirve; uno en el disco gana.
  - **mkdir al arrancar:** sí (riesgo 3 del Revisor). Que un disco sin permiso truene al arrancar y no con el primer comprobante.
  - **env:** MEDIA_ROOT se parsea en env.schema/env.ts, y paths es el único que lo lee. Tests mide el efecto en los 23 archivos.
  - **resolvePublicPath** está muerto: se borra, porque el archivo paths.ts se toca completo.
- **WD (2026-12-16): "Opcion A"** → en producción, sin MEDIA_ROOT el servidor no arranca (falla cerrada en env.ts, sin mostrar el valor).
- **Bordes del Revisor sobre las dos raíces, decisión del Arquitecto (2026-12-16):**
  1. La segunda raíz (la del repo) cubre **solo broadcast, template y weekly-tip**. **piloto** se sirve solo desde el disco: lo sube el panel y no tiene nada versionado, así que un borrado nunca queda tapado por la copia del repo. Test: borrar en el disco una imagen de piloto → 404.
  2. Test: GET /uploads/<los 2 .jpeg de la raíz del repo> → 404 con las dos raíces montadas.
  3. Si las dos raíces son la misma carpeta (desarrollo sin MEDIA_ROOT), se monta una sola vez. Con test.
- **WD (2026-12-16): "dejemoslo"** → las fotos en git y las copias de 7 días se quedan como están, sin acción.
- **TESTS LISTOS (2026-12-16):** 5631/5631 x3. El borde "se monta una sola vez" no se prueba por HTTP; mirar el stack de express sería probar detalles internos. Decisión del Arquitecto: no se fija con test, lo verifica el Revisor en el código.

## PASA (Revisor, 2026-12-16): spec-61 COMPLETA
5631/5631 x3; tsc, typecheck, lint:all, deps y types en 0. Un solo esperado nuevo, declarado: env.mediaRoot null. "Montar una sola vez" verificado leyendo el código. Deploy: solo el servidor, con el disco y MEDIA_ROOT ya puestos en Render. Siguen sin acción por decisión de WD ("dejemoslo"): las fotos en git y las copias de 7 días. Backlog: debug-path.js.
