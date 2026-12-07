# Flujo de prospectos por WhatsApp — v1 (diseño, para aprobación de WD)

**Estado:** ✅ **APROBADO por WD (2026-12-03: "sí, apruebo el documento y el texto").** No es spec: se parte en specs chicos (orden propuesto: cobertura configurable → bot parte 1 (entrada, filtro, calculadora) → bot parte 2 (negocio, datos, agendar, INE; reemplaza pre-solicitud) → panel (expediente, estados, reporte) → borrado automático).

## Objetivo
Que el bot **venda, genere confianza paso a paso y filtre** antes de gastar una visita física. La **identidad se verifica en la visita**; el chat filtra a curiosos, fuera de perfil, negocios falsos y poco serios.

**Contexto (WD, 2026-12-01):** ~10 prospectos en 2 semanas; 2 casos raros, ninguno de suplantación (uno fuera de perfil — abogado con restaurante; uno poco serio — reprogramó 3 veces el mismo día). El volumen lo trae marketing; el bot debe evitar que ese dinero se desperdicie.

**Fuera de alcance v1:** biometría (opción B, selfie con INE: queda preparada detrás de una bandera), validaciones pagadas (Buró, Círculo, telcos), landing externa (riesgo de parecer phishing — CONDUSEF pide no contratar por links de WhatsApp).

## Principios
1. Lo barato primero (botones, sin datos personales); lo delicado al final.
2. Dar valor antes de pedir (estimado de pago).
3. "Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró" da confianza al real y disuade al tramposo.
4. Preguntas que el dueño real contesta sin pensar, y que además sirven para agendar.
5. El bot **nunca decide**: arma un expediente con semáforo; una persona decide la visita.

## Etapas

### 0 · Entrada y atribución
- **Toda** palabra clave de campaña (**SURTIR, APLICAR, ASESOR**) entra a este mismo flujo (WD, 2026-12-01). RETOMAR **no** es de campaña (conserva su comportamiento actual).
- Se guarda **con qué llegó**: palabra clave del primer mensaje contra ese catálogo (si no coincide → "Otro"), y la más reciente si vuelve con otra. Si el mensaje trae datos de anuncio *click-to-WhatsApp* de Meta (`referral`), se guarda también el anuncio.
- Presentación: **Tanda Ya!** (Inserex SOFOM ENR) — sin dirección (WD: operación corporativa, sin atención en oficina). "Así trabajamos: 1) te visitamos, 2) revisas y firmas, 3) recibes tu dinero", y "**Nunca** te pedimos dinero por adelantado, contraseñas ni códigos". "Puedes verificarnos en el registro de la CONDUSEF (SIPRES) como Inserex SOFOM ENR" (registro vigente, WD).

### 1 · Filtro rápido (botones)
- ¿Tienes un negocio funcionando? Sí / Voy a empezar → sale amable con el texto exacto (WD, 2026-12-03): **"Solo atendemos negocios con local establecido. una disculpa :(."** (sin suscripción: ya no existe).
- ¿Cuánto tiempo tiene? <6 meses / 6–12 / 1–3 años / +3 años.
- ¿Es tu actividad principal? Sí / Tengo otro trabajo o profesión (se marca, no se rechaza).
- **Cobertura en 3 pasos (WD, 2026-12-01):**
  1. **Estado** (lista): Guanajuato · Aguascalientes · Puebla · "Otro estado" → sin cobertura, termina (se guarda lo que escribió, para marketing).
  2. **Ciudad** (lista por estado) + "Otra ciudad" → sin cobertura, termina. Guanajuato: León, Guanajuato, San Francisco del Rincón, Silao, Irapuato, Celaya, San Miguel de Allende, Dolores Hidalgo. Aguascalientes: Aguascalientes. Puebla: [PENDIENTE lista de municipios].
  3. **Ubicación del negocio** → `classifyCoords` (`services/geo.service.ts`, ya existe): cajas de cobertura por zona (hoy hay cajas de Gto y de la zona metropolitana de Puebla), huecos sin cobertura y zonas "revisar por asesor". Puebla tiene cobertura parcial → `REVISAR_ASESOR` cuando no es claro, nunca rechazo automático en duda.
- **Cobertura configurable desde el panel (WD, 2026-12-01):** estados, ciudades y colonias se administran en el UI, no en código. Propuesta del Arquitecto: cada ciudad tiene modo "toda la ciudad" o "solo colonias"; cada colonia se da de alta buscándola por nombre (autocompletado de un geocodificador), el panel guarda su punto central y un radio ajustable (ej. 800 m) que se ve como círculo en un mapa. El bot revisa si la ubicación del negocio cae dentro de algún círculo activo. Reemplaza a `COVERAGE_CITY_NAMES`, `PUEBLA_COVERAGE_COLONIAS` y las cajas de `geo.service.ts` (se migran como datos iniciales). **Aprobado WD (2026-12-01); geocodificador: Google Maps.** Implica: API key en config (WD la pone en su `.env`/Render; nadie toca `.env`), host de Google en la allowlist de salida (§24), pantalla solo para roles con permiso y registro de cambios (quién/cuándo).

### 2 · Calculadora (valor)
- Monto: $3,000 / $5,000 / $8,000 / $10,000 / $15,000 / $20,000. Plazo: 4 / 8 / 12 / 16 semanas.
- Pago semanal con `calcularCuota` (`mappers/cuota.mapper.ts`, flat) y `TASA_SEMANAL_DEFAULT` = 2.5% (`shared/clienteCredito.constants.ts`) — mismos que renovación.
- Leyendas fijas: "CAT promedio **[CAT_PLACEHOLDER]**% sin IVA, para fines informativos y de comparación." · "Esto es un **estimado**, no una oferta de crédito. Monto y plazo dependen de lo que se te autorice después de la visita."
- "Te visitamos en tu negocio y, con tu autorización, consultamos tu Buró."

### 3 · Conocer el negocio
- "¿Qué vendes o a qué te dedicas?" (texto libre).
- Días de apertura (botones).
- La ubicación ya se pidió en la etapa 1 (cobertura); aquí además es señal antifraude (¿cae en la ciudad que eligió?) y dato para la ruta del asesor. Si no puede compartirla → 🟡, no se rechaza.
- 2 fotos: fachada e interior (se revisa que no estén repetidas en otras solicitudes).

### 4 · Datos mínimos
- Aviso de privacidad corto + link al completo (si el abogado lo pide antes, se sube a la etapa 1).
- Nombre completo como aparece en la INE.

### 5 · Agendar
- "Hoy" / "Mañana" (sin horario). "Tu asesor te escribe por aquí 30–60 min antes de llegar."
- Se presenta al asesor (nombre, foto) + **código de visita** que dirá al llegar.
- Si eligió mañana: en la mañana "¿Sigues en tu negocio hoy?" Sí / Reagendar.
- **Una sola reprogramación**; la segunda queda marcada.

### 6 · Documentos — INE **opcional** (WD, 2026-12-01; meta: 90% la manda por el incentivo)
- Se pide justo después de agendar, junto al asesor y su código.
- Promesa: "Si mandas tu INE y comprobante ahora, **vamos adelantando tu solicitud** y tu proceso es más rápido."
- En el mismo mensaje: para qué se usa, quién la ve (solo tu asesor), se guarda cifrada y **se borra en máximo 7 días**.
- Frente y vuelta en un envío, cualquier orden. Un solo recordatorio (1–2 h) repitiendo el beneficio.
- Botones claros para que nadie se sienta atorado: **"Mandar mi INE ahora"** / **"La muestro en la visita"**. Elegir la segunda cierra el paso con "¡Perfecto! Tu asesor la revisa en persona" (sin recordatorio).
- Quien no la manda **no se penaliza**: no baja su semáforo ni se retrasa su visita; la muestra en la visita.

### 7 · Expediente con semáforo (panel)
- 🟢 todo cuadra · 🟡 algo raro, con motivo (no es actividad principal, <6 meses, ubicación fuera de zona, foto repetida, reprogramó 2 veces, no confirmó) · 🔴 no cumple regla dura.
- Una persona decide si visita.

### 8 · Seguimiento y atribución (panel)
- Estado del prospecto que marca el equipo: Prospecto → Visita agendada → Visitado → **Cliente adquirido** / **Descartado** (con motivo).
- Reporte por palabra clave / anuncio: llegaron, agendaron, visitados, clientes, conversión (después: costo por cliente si se captura el gasto).

## Hallazgos del código actual (palabras de campaña)
- **APLICAR:** el bot hoy solo reconoce "APLICO" exacto como entrada al filtro rápido (`menuShortcuts.step.ts`, E27). "APLICAR" cae en la intención `QUIERO_CREDITO` (`router.service.ts`) — otro camino.
- **ASESOR:** cae en la intención `ASESOR` → `enterAsesor` (modo atención humana; el bot deja de responder solo). Un prospecto de campaña termina esperando a una persona.
- **SURTIR:** no coincide con nada → intención desconocida → "Ups, no te entendí del todo…" + menú. **Mala primera impresión para tráfico pagado.**

## Retención de datos (WD, 2026-12-01)
- **Imágenes** que llegan al bot (INE, comprobante de domicilio, fotos de negocio): se borran a los **7 días**. La INE de clientes adquiridos vive en otro sistema (WD).
- **Chats:** sin actividad en **7 días** → se borran.
- **Comprobantes de pago** (`PaymentProof`): `pendiente` no se borra nunca automáticamente; `validado` / `rechazado` → 4 semanas después de la revisión. ✅ WD
- **Detección de INE reutilizada sin guardar la imagen:** de cada INE se guarda solo una huella (hash) de la clave de elector y de la CURP leídas por OCR, más una huella de la imagen. No se puede reconstruir la INE desde la huella. Una INE nueva cuya huella ya existe con otro teléfono → alerta 🟡 "INE usada en otra solicitud". Las huellas se guardan **12 meses**. ✅ WD
- **Suscripción y consejos semanales:** WD ya no los usa → se eliminan por completo, incluido el envío de consejos desde el panel (tarea aparte; deja sin efecto los arreglos de suscripción de spec-02 Fase 2b). ✅ WD
- **Registro mínimo al borrar un chat inactivo:** se conserva teléfono, etapa, campaña de origen y estado (Cliente adquirido / Descartado + motivo), sin mensajes ni imágenes. ✅ WD

## Decisiones de WD para la parte 2 (2026-12-04)
- **Fotos del negocio:** 3, una por una: fachada, dentro del negocio y detrás del mostrador. Las pidió WD; el orden en el flujo lo propuso el Arquitecto y se cierra en el spec de la parte 2.
- **Nombre completo** como aparece en la INE.
- **Comprobante de domicilio: obligatorio** (WD: "el comprobante es obligatorio").
- **INE: no se pide por WhatsApp por ahora** (WD, 2026-12-04); el asesor la revisa en la visita. La etapa 6 de este documento queda pospuesta hasta que exista almacén cifrado aparte (§18).
- **Cita:** sin código de visita ni Hoy/Mañana; la confirma el equipo en el panel con el día (ver spec-12).

## Nunca dos onboardings activos (WD, 2026-12-04: "ok")
- En producción solo existe uno a la vez: hoy el viejo; después del deploy de partes 1 + 2 (juntas), solo el nuevo.
- **Candado 1:** en el spec de la parte 2, el **primer paso** es borrar completo el onboarding viejo, antes de construir lo nuevo:
  - pre-solicitud y su botón del menú;
  - aviso viejo;
  - `location.flow.ts`;
  - cajas de `geo.service.ts` y listas de `coverage.service.ts`;
  - bandera `PRE_SOLICITUD_ENABLED`;
  - script de migración;
  - `scheduler.service.ts`.
- **Candado 2:** el Revisor **no da PASA** a la parte 2 si queda cualquier rastro del viejo (botón, pasos, stages `PRE_SOLICITUD`/`ENGAGE`, mensajes programados). Lo verifica con grep.

## Pendientes de WD
1. CAT real (hoy `[CAT_PLACEHOLDER]`; no bloquea).
2. Municipios de Puebla con cobertura (se capturan desde el panel de cobertura; no bloquea el diseño).
