# spec-54: Alta de clientes nuevos por asesor, con confirmación del número de WhatsApp

**Estado:** diseño elegido por WD (2026-12-11). **Tarea próxima, no se despacha todavía.**
- WD: "Me gusta la opcion A, pero hay que dar una opcion secundaria, en caso de que, no sirva la camara del cliente [...] telefonos viejos".
- WD: 20 a 30 asesores. Estima que el 50% de los clientes no podrá escanear un QR. La oficina puede apoyar.
- WD: "me gusta el camino simple, ademas que no hay error de dedo al capturar un numero por el asesor [...] lo dejamos como tarea proxima".

## Diseño elegido (Opción 1 + Camino 2)
- **Catálogo de asesores en el panel:** nombre, número de WhatsApp, número corto (Asesor 12) y activo o inactivo.
  - Los asesores **no** tienen usuario de panel. El bot los reconoce por su número de WhatsApp.
- **Camino 1 (QR):** la tarjeta del asesor trae un QR `wa.me` con el texto "Quiero darme de alta. Asesor 12". El cliente lo escanea y lo manda.
- **Camino 2 (sin cámara):**
  - el asesor le escribe "ALTA" al bot desde su WhatsApp;
  - el bot le responde con un mensaje listo para reenviar, con la liga `wa.me` armada;
  - el asesor se lo reenvía al cliente, y el cliente toca la liga y envía.
- **El número se confirma solo**, porque el mensaje entrante sale del WhatsApp del cliente. El asesor no captura el número a mano, así que no hay errores de dedo.
- El bot pide el nombre al cliente y registra el alta ligada al asesor. El asesor recibe "✅ Cliente confirmado". El panel muestra las altas por asesor.
- **Plan B, solo si el Camino 2 no funciona:** un código de 6 dígitos por plantilla de autenticación. Cuesta, requiere que Meta apruebe la plantilla y el permiso del cliente.

## Pendiente de WD antes de escribir el spec completo
1. Datos que se le piden al cliente (¿solo el nombre?).
2. Texto de confirmación. Propuesta: "¡Listo, {nombre}! Tu número quedó registrado. Te avisaremos por aquí cuando tu crédito esté listo."
3. Al subir el CSV, ¿se liga solo el crédito al número ya confirmado?

## A revisar al escribirlo
- Reusar la pieza de palabras de campaña para reconocer "Asesor N" (§6).
- Topes contra abuso: cuántos "ALTA" por asesor y por hora (limitador de spec-48).
- Cómo convive con el flujo de prospectos y con la verificación por teléfono de A4 (spec-48).
- PII mínima y sin datos personales en los logs.
