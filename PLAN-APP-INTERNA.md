# App interna de Ibérica — plan y contexto para empezar

Documento de traspaso: resume lo decidido en la sesión de diciembre de 2026
para seguir en una sesión nueva sin cargar toda la conversación anterior.
No contiene claves; todas viven en Railway o Cloudflare.

## 1. La decisión

- **Se deja Woztell** (109 €/mes). El equipo habla siempre desde su propio
  móvil, así que no hace falta la coexistencia (app + API en el mismo número)
  ni conectar los números del equipo a ninguna plataforma.
- **Marta se conecta directamente a Meta** (WhatsApp Cloud API) solo en los
  números propios de Marta:
  - **661 665 929** (Soporte, 24 h) — canal Woztell `69fda40ba6876fcf26d5407f`
  - **674 09 66 10** (campañas) — canal Woztell `6ae487f5a31d9ed1c2354113`
  - **Instagram @ibericaseguridad** (DMs) — hoy canal Woztell `6a804571292b8b00616d71f9`;
    pasaría a la API de Instagram de Meta.
- **Se hace una app interna** (web, para la oficina) que sustituye la bandeja
  de Woztell y junta lo que hoy está repartido.

### Consecuencias a confirmar con Noemí antes de empezar
1. Marta **deja de estar en los números del equipo** (Noe 670 71 02 02, Mari,
   José, Isabel, Nieves). Se pierde: que Marta lleve el teléfono de alguien
   de baja (lo de Nieves), la detección de «escribe una persona» en esos
   números y el aprendizaje del historial de esos chats.
2. **Los avisos al equipo** (alertas a Noemí, Mari, Nieves, guardia, José)
   hoy salen del canal de Noe por Woztell. Pasarían a salir del **661**
   con una plantilla de utilidad aprobada en Meta (fuera de la ventana de
   24 h no se puede mandar texto libre).
3. Las **plantillas** aprobadas (presupuestos, reseñas, campañas T3–T7,
   NAV26, REACT-3M, aviso interno) siguen en la cuenta de WhatsApp Business
   (WABA) de Ibérica. Hay que comprobar que la WABA es de Ibérica y no de
   Woztell; si es de Woztell, habría que pedir la migración o volver a
   aprobarlas.
4. El 674 tenía el aviso «Falta un método de pago válido» en Meta y un error
   de perfil en Woztell: resolver al pasarlo.

### Decisiones y comprobaciones (10-12-2026)
- **Opción B elegida:** los números del equipo también se conectan directamente
  a Meta (coexistencia app + API), para mantener lo de hoy (llevar el teléfono
  de quien está de baja, detectar que escribe una persona, aprendizaje, avisos
  desde el 670) y quitar la cuota de Woztell.
- **Todas las WABA son de Ibérica.** Woztell aparece como socio «Sanuker» y
  paga con su línea de crédito: al irnos, cada WABA necesita su propio método
  de pago.
- App de Meta existente: **API Iberica** (ID 1631381287990317), del negocio
  Ibérica Security & Service (verificado), con WhatsApp e Instagram.

| Número | Quién | Negocio | WABA | Estado | Divisa | Pago hoy |
|---|---|---|---|---|---|---|
| 670 71 02 02 | Noe | Iberica Seguridad (sin verificar) | 461535437042546 | Conectado | USD | Sanuker |
| 661 66 59 29 | Soporte (Marta) | Ibérica S&S | 1492960749236468 | Conectado | USD | Sanuker |
| 674 09 66 10 | Campañas (Marta) | Ibérica S&S | 2331682640912866 | **Fuera de internet** | USD | Ninguno |
| 674 16 38 17 | Mari | Ibérica S&S | 1516798716276461 | Conectado | EUR | Sanuker |
| 674 16 38 18 | José | Ibérica S&S | 897741630854606 | Conectado | USD | Sanuker |
| 664 65 82 54 | Isabel | Ibérica S&S | 542790878908274 | Conectado | USD | Sanuker |
| 663 30 34 61 | Nieves | Ibérica S&S | 1223220486095146 | Conectado | USD | Sanuker |
| 674 89 15 29 | Guardia | Ibérica S&S | 1459466708674341 | **Fuera de internet** | USD | Ninguno |
| 672 69 21 71 | ¿? | Ibérica S&S | 1732504244379149 | Conectado | EUR | Ninguno |

- Plantillas: las de Marta (presupuestos, reseñas, T3–T7, reactivación,
  `aviso_interno_marta`) están en la WABA del 661; `nav26_*` en la del 674;
  `aviso_interno_marta` también en la del 670 (como servicio). Las plantillas
  son por WABA.
- Aviso en la WABA del 661: 2 plantillas de servicio reclasificadas como
  marketing.
- El 672 69 21 71 también está en Woztell; falta saber de quién es (por sus
  plantillas `aviso_asignacion`, `recordatorio_inicio` y
  `aviso_autorizacion_danos_firmada`, podría ser el de Karmabox).
- **El webhook general de la app API Iberica es de Karmabox** (un n8n): están
  montando un sistema de partes en el que los técnicos hablan por WhatsApp y se
  graba el parte. **No se toca.** Marta usa un webhook propio por cuenta de
  WhatsApp (`override_callback_uri`), empezando por el 674. Antes de rotar
  `META_APP_SECRET` hay que avisar a Karmabox, por si su n8n comprueba la
  firma. El reparto de partes de la app interna tiene que coordinarse con su
  sistema para no hacer dos veces lo mismo.

### Números del equipo (coexistencia): lo investigado
Noemí tenía razón: **no basta con que Woztell «quite su acceso»**. Según la
documentación de Meta y de varios proveedores:
- Un número en coexistencia no se puede desconectar por la API. Se desconecta
  desde la app WhatsApp Business del móvil: Ajustes → Cuenta → Plataforma
  empresarial → Desconectar.
- Para cambiar de proveedor hay que **desconectarlo y volver a darlo de alta**
  con el «Embedded Signup» del nuevo proveedor. Al volver a darlo de alta se
  puede sincronizar el historial de hasta 6 meses, y hay 24 h para hacerlo.
- Ese alta solo la pueden hacer **Tech Providers o Solution Partners** con la
  app aprobada (acceso avanzado). Meta no deja claro si una empresa puede ser
  su propio Tech Provider para sus propios números; hay que comprobarlo con
  la app API Iberica (paso 10 de `PASO-META-674.md`).
- En principio el 661 y el 674 no van en coexistencia (no se usan en un móvil), así que
  no les afecta: nuestra app puede usarlos directamente.
- Plan para el equipo: comprobar lo de Tech Provider y probar con **un solo
  número**. Si sale mal, se vuelve a conectar con Woztell desde la misma
  pantalla.

## 2. Qué hace hoy Woztell dentro de Marta (index.js, ~8.200 líneas)

| Función | Dónde (index.js) | Sustituto |
|---|---|---|
| Recibir mensajes | `app.post("/webhook")` (~5534) | Webhook de Meta (verificación GET + firma `X-Hub-Signature-256`) |
| Enviar texto | `enviarMensaje` y `graphqlWoztell` (~605) | `POST graph.facebook.com/vXX/<phone_number_id>/messages` |
| Enviar plantillas | `enviarPlantillaWoztell` (~863), `enviarPlantillaCampana` | Misma llamada con `type: template` |
| Miembros / contactos | `buscarOCrearMiembroWoztell` (~639) | Sobra: en Meta se escribe al número directamente |
| Historial y aprendizaje | `historialWoztell`, `aprenderDeWoztell` (~5146–5244) | Guardar nosotros cada mensaje (base de datos de la app) |
| Takeover (persona escribe) | `detectarIntervencionHumana`, `personaEscribioHaPoco`, `CANALES_EQUIPO` | Respuesta desde la app interna = pausa de Marta en ese chat |
| Canales y agentes | `CANALES_AGENTES`, `CANAL_NOTIFICACIONES`, `NOTIFICACIONES_CONFIG` | Tabla de números propios + destinatarios de avisos |
| Variables | `WOZTELL_TOKEN`, `WOZTELL_CHANNEL_ID`, `CAMP_CHANNEL_ID`, `WOZTELL_API_TOKEN`, `WOZTELL_PLATFORM` | `META_TOKEN`, `META_PHONE_ID_SOPORTE`, `META_PHONE_ID_CAMPANAS`, `META_APP_SECRET`, `META_VERIFY_TOKEN` |

Recomendación: crear una capa `mensajeria` con dos implementaciones (Woztell
y Meta) detrás de las mismas funciones, para pasar número a número y poder
volver atrás.

## 3. La app interna: qué tendría

Pantallas, en este orden de prioridad:

1. **Bandeja** — conversaciones del 661, 674 e Instagram, en vivo. Ver lo que
   ha contestado Marta, contestar a mano (eso pausa a Marta en ese chat),
   devolvérselo a Marta, asignar a una persona, notas internas, enviar una
   plantilla cuando han pasado 24 h.
2. **Reparto de partes** — ya hay un prototipo aprobado en diseño:
   https://claude.ai/artifact/Ftg4ftajPYoNcggLsi2J7B (pestañas Hoy / Turnos /
   En la ficha). Datos: partes de Zoho, furgonetas de Velocity, minutos con
   tráfico de Google Routes, turnos del calendario de guardias.
3. **Turnos** — calendario de guardias (PDF/Drive: el nombre de cada semana
   es quien está de tarde y guardia; «RAMBLA» = Manolo de tarde y guardia La
   Rambla) + cambios de última hora que mandan sobre el calendario.
4. **Seguimiento de presupuestos y campañas** — lo que hoy está en
   `/admin/...` de Marta, con mejor cara.
5. Más adelante: correo que abre partes de guardia (fase 3 del reparto).

Diseño: moderno y sencillo, sin mascota en la interfaz (Noemí pidió quitar
a Llavín de la herramienta interna). Colores de marca: verde #1F892D, gris
#7A7879, texto #2B2B2B. Todo en español.

## 4. Arquitectura propuesta

- **Mismo servidor de Marta en Railway** (Node/Express, este repositorio), con
  la app como páginas bajo `/app` y una API interna. Evita otro servidor y
  comparte Zoho, Redis y la lógica de Marta.
- **Acceso**: login por persona (no la clave única de `/admin`). Usuarios:
  Noemí, Mari, José, Isabel, Nieves.
- **Base de datos**: hoy solo hay Upstash Redis. Para guardar conversaciones
  conviene una base real (Postgres de Railway). Decidir al empezar.
- **Tiempo real**: SSE o websockets para que la bandeja se actualice sola.
- **Mapa**: Google Maps (clave de Google en Railway, restringida al dominio
  de la app). La de prueba pasó por el chat: crear una nueva.

## 5. Integraciones y dónde están las claves

| Servicio | Para qué | Dónde está la clave |
|---|---|---|
| Meta WhatsApp Cloud API | Mensajes 661/674 | Por crear (app de Meta + token de sistema) |
| Meta Instagram API | DMs | `INSTAGRAM_TOKEN` en Railway (ya existe) |
| Zoho CRM | Partes, contactos, notas | `ZOHO_*` en Railway |
| OpenAI | Cerebro de Marta | `OPENAI_API_KEY` en Railway |
| Upstash Redis | Estado de Marta | `UPSTASH_*` en Railway |
| FactuSOL (vía Cloudflare) | Importes, [NOCOM], tarifa | `FACTUSOL_KEY` en Railway; credenciales Delsol solo en Cloudflare |
| Velocity Fleet | Posición de furgonetas | Por guardar en Railway (`VELOCITY_API_KEY`); la actual pasó por el chat: rotarla |
| Google Maps / Routes / Geocoding | Mapa y minutos | Por guardar en Railway; la actual pasó por el chat: rotarla |
| Twilio | Avisos por llamada | `TWILIO_*` en Railway |

Velocity: `POST /vapi/v1/accounts/users/oauth2/refresh/` con `token=<clave>`
devuelve un JWT (≈30 días); posiciones en
`POST /api/mobile/kinesis/device-live-positions/?customer=20218392270001`.

Técnicos de calle: Cristóbal, Juan Antonio y Manolo (Manuel Ferré en Zoho).
Lorenzo Estrella solo carpintería. Sebastián ya no está. La furgoneta 4063 JPP
se vende. Campo de técnico en Zoho: `Operario` (picklist).

## 6. Plan por fases (actualizado 11-12-2026)

Objetivo: **todos** los números fuera de Woztell para poder darse de baja.

1. ~~Confirmar consecuencias y comprobar WABA~~ (hecho: opción B, WABA de Ibérica).
2. ~~Capa de mensajería Woztell/Meta~~ (hecha). Cada número se pasa con
   `MENSAJERIA_<NÚMERO>=meta` y se vuelve atrás quitándola. Mientras Woztell
   siga conectado, Marta solo atiende al proveedor activo (sin respuestas dobles).
3. **661** (no es coexistencia, ya conectado): dar acceso a «Marta API» sobre
   su WABA, `META_PHONE_ID_SOPORTE`, webhook propio, `MENSAJERIA_661=meta`.
4. **Prueba de coexistencia con UN número del equipo**: dar acceso a «Marta
   API» sobre su WABA (que ya es de Ibérica y ya está conectada) y comprobar si
   nuestra app puede enviar, recibir y ver lo que la persona escribe desde el
   móvil (`smb_message_echoes`), **sin desconectar de Woztell**.
   - Si funciona: el resto del equipo, uno a uno, igual.
   - Si no: alta propia como Tech Provider (Embedded Signup de coexistencia),
     que obliga a desconectar cada número en la app y volver a conectarlo.
   - El 670 está en otro negocio («Iberica Seguridad», sin verificar): hay que
     dar acceso a su WABA a Ibérica Security & Service o crear allí el usuario.
   - Suscribir el campo `smb_message_echoes` en la app avisando antes a
     Karmabox (su n8n usa el webhook general de la misma app).
5. **Instagram** a la API de Meta (webhook de Instagram de la app).
6. **Bandeja** mínima en la app interna (maqueta aprobada antes).
7. **Pagos**: tarjeta propia en cada WABA que hoy paga la línea de Sanuker.
8. **Baja de Woztell**: que quiten su app y su acceso de socio, **sin
   desconectar los números**. Después, comprobar que todo sigue conectado.
9. El 674 queda aparcado (sin verificar, sin uso) hasta que se use.
10. Reparto de partes y turnos, coordinado con el sistema de Karmabox.

## 7. Reglas que se mantienen

- Claves nunca en el repositorio ni en el chat: Railway / Cloudflare.
- Commits con las líneas de atribución del proyecto; push a `main` (Railway
  despliega solo) y a la rama de trabajo.
- Marta no da precios por teléfono; textos al cliente en tú, cercanos,
  sin fórmulas (ver `DIRECTRICES_RESPUESTA` en index.js).
- Guías existentes: `GUIA-CAMPANAS-MARTA.md`, `GUIA-SEGUIMIENTO-PRESUPUESTOS.md`,
  `GUIA-MARTA-TELEFONO.md`, `GUIA-MARCA.md`.

## Paso del 661 a Meta: dónde estamos (18-12-2026)

- Recibir por Meta funciona: el webhook propio de la WABA 1492960749236468 apunta a `/webhook/meta`, la firma es correcta y Marta procesa el mensaje.
- Enviar está bloqueado: Meta devuelve el código 10 con subcódigo 2593181 («No tienes los permisos necesarios para enviar mensajes en nombre de esta cuenta de WhatsApp Business»).
- Descartado como causa:
  - el token: tiene todos los permisos concedidos y llega a esa cuenta;
  - la app API Iberica: es de Ibérica Security & Service y está publicada;
  - «Marta API»: tiene control total sobre la cuenta;
  - la pausa de Marta en el chat.
- Lo que queda: Sanuker (Woztell) es socio con control total de esa cuenta y la paga con su línea de crédito. Es una sospecha, no está demostrado (ver la prueba con Isabel).
- El 661 sigue por Woztell (`MENSAJERIA_661` quitada).
- Siguiente paso: un día pactado con Woztell, ellos quitan su línea de crédito (y su papel de socio, si hace falta), Ibérica pone su tarjeta en EUR y probamos `/admin/api/mensajeria/prueba-directa/661`. Si falla, Woztell vuelve a poner su línea y no se pierde nada.
- Lo más probable es que los números del equipo estén igual, así que conviene hacer el cambio de todos el mismo día.
- Herramientas para el día del cambio:
  - `/admin/api/mensajeria/diagnostico/:clave`
  - `/admin/api/mensajeria/registro`
  - `/admin/api/mensajeria/prueba-directa/:clave?tel=`

### Orden del cambio del 661 (23-12-2026, pendiente de fecha)

La línea de crédito de Sanuker es la causa más probable del bloqueo, pero no está demostrada. Se va de menos a más drástico, probando con `prueba-directa/661` tras cada paso:

1. Mirar sin tocar: si Woztell deja reconectar el número y con qué ID de canal, y si Meta deja poner tarjeta propia.
2. Noemí pone la tarjeta de Ibérica en la cuenta del 661. Probar.
3. Solo si sigue el error 10: quitar a Sanuker como socio de esa cuenta. Probar. A partir de aquí la vuelta atrás depende de poder reconectar en Woztell.
4. Si envía: `MENSAJERIA_661=meta` y prueba real.
5. No borrar el canal en Woztell hasta llevar unos días bien: su ID (`69fda40ba6876fcf26d5407f`) está escrito en el código y al reconectar podría cambiar.

### Prueba con el número de Isabel (23-12-2026)

- El 664 65 82 54 (WABA 542790878908274) da el mismo error que el 661: código 10, subcódigo 2593181. No es un fallo de configuración del 661.
- Sospechosos, sin poder separarlos todavía: la coexistencia, Sanuker como socio y pagador, o la propia app API Iberica (no nos consta que haya enviado nunca desde ningún número).
- Para separarlos sin tocar nada:
  - `/admin/api/mensajeria/diagnostico/661` y `/isabel`: el campo `coexistencia` (`is_on_biz_app`) dice si el número está también en la app del móvil. Para el 661 hay versiones contradictorias.
  - Preguntar a Karmabox si envían con API Iberica, y desde qué número. Si envían, la app funciona.
- No se tocan pagos ni socios hasta que conteste Woztell. El 661 e Isabel siguen por Woztell.
- La bandeja no depende de esto: puede funcionar sobre Woztell y cambiar de proveedor después, número a número.

## La bandeja (23-12-2026, primera versión)

- **Dónde:** `/app`. Los accesos se crean en `/app/equipo` (usuario `admin` y la clave del panel de Marta).
- **Código:** `bandeja.js` (servidor), `bandeja/` (pantallas), `db.js` (tablas `sesiones` e `invitaciones`).
- **Proveedor:** todo sale por `mensajeria.js`, así que hoy funciona por Woztell y al pasar un número a Meta no cambia nada en la pantalla.
- **Hace:** lista con filtros, chat en directo, responder, nota interna, plantillas, asignar, pausar o devolver a Marta, ficha de Zoho, cualificación y guardarla como nota en un parte.
- **Lo escrito desde el móvil** se recupera del historial de Woztell al abrir el chat (últimos 30 días) y cuando llega el aviso de envío.
- **Devolver a Marta:** no manda nada al cliente. Lo que el equipo escribió antes de devolverlo ya no la vuelve a pausar.
- **Falta:** crear un parte desde la bandeja (`crearParteZoho` lo marca todo como Urgencia), mandar fotos y archivos, afinar los criterios de caliente/templado/frío con datos reales, Reparto de partes, Turnos, y Presupuestos y campañas.

## Karmabox usa otra app (23-12-2026)

- Envían y reciben (dicho por ellos) con **APIIBERICA** (1272169314299066), también de Ibérica Security & Service. Número: identificador 1032615513264372 = **672 69 21 71**, WABA 1732504244379149, de Ibérica: sin socios (sin Sanuker), sin método de pago, sin coexistencia y con 0 mensajes entre el 25-11 y el 22-12.
- El webhook general de API Iberica es suyo y dicen que está en uso pero se puede quitar. **No se quita** mientras no confirmen que no pierden nada.
- **Prueba preferida**: enviar desde el 672 con la app de Marta (`/admin/api/mensajeria/prueba-directa/672?tel=…`). Solo hace falta dar a «Marta API» acceso a esa cuenta. Si sale, la app y la clave de Marta están bien.
- Alternativa: enviar desde el número de Isabel con APIIBERICA (`/admin/api/mensajeria/prueba-directa/isabel?tel=…&app=karmabox`, clave en `META_TOKEN_PRUEBA`). Si sale, falla la app de Marta; si da el mismo error, es el número o Woztell.
- **Resultado (23-12-2026): el texto de prueba desde el 672 con API Iberica le llegó a Noemí.** El primer intento dio error 100 sin explicación; el segundo salió. La app y la clave de Marta pueden enviar por Meta. El error 10 del 661 y de Isabel viene entonces de cómo están conectadas esas cuentas (Sanuker o coexistencia, sin separar). APIIBERICA y `META_TOKEN_PRUEBA` ya no hacen falta.
- Siguiente: comparar `estadoNumero.health_status` en `prueba-directa/661` y `/isabel` con el del 672. El candidato a primer número propio es el 674 09 66 10 (sin Sanuker pagando), después de comprobar su estado actual y si hay campañas en marcha.

### Alta de los números: lo que se sabe (24-12-2026)

- El 674 09 66 10 (sin conexión, 0 socios, sin método de pago) y el 661 **también llevan la etiqueta de la app WhatsApp Business**. Se corrige lo dicho antes: no consta que sean «solo API».
- El alta «móvil + API» solo la hacen Tech Providers o Solution Partners. API Iberica tiene ese trámite empezado: negocio verificado, falta la revisión de la app (política de privacidad, explicación y vídeos). La documentación no dice si sirve para números propios.
- Vía sin ese trámite para los números que atiende solo Marta (674 y 661): dejar de usarlos en la app del móvil y registrarlos solo en la API. Hace falta recibir el SMS y se pierden los chats de ese móvil. **Sin probar.** Empezar por el 674, si nadie lo usa.
- `registrar`, `pedirCodigo` y `verificarCodigo` se niegan si Meta no confirma que el número está fuera de la app del móvil.
- Página para el alta del 674, paso a paso: `/app/alta-674` (clave del panel). Los botones no se activan mientras Meta no confirme que el número está fuera de la app del móvil. Noemí tiene la SIM y nadie usa ese WhatsApp (28-12-2026).
