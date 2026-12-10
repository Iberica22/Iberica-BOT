# Pasar el 674 09 66 10 a Meta: instrucciones para la sesión local

Documento para la sesión de Claude que trabaja en el ordenador de Noemí con
el navegador. Explica qué hacer en Meta y en Railway para que Marta mande y
reciba los mensajes del 674 directamente por Meta, sin Woztell.

## Reglas de seguridad

- **Ninguna clave pasa por el chat ni se guarda en el repositorio.** El token,
  la clave secreta de la app, la palabra de verificación y el PIN se copian
  desde la pantalla de Meta y se pegan directamente en las variables de Railway
  (servicio de Marta → Variables). Si hace falta mostrar algo en el chat, se
  dice «hecho», nunca el valor.
- Cuando Meta pida un código de doble factor, avisar a Noemí y esperar a que
  lo meta ella.
- No tocar las otras cuentas de WhatsApp, a Woztell («Sanuker») ni las
  plantillas.
- **No poner `MENSAJERIA_674=meta` todavía.** Esa variable es la que activa
  el cambio, y se pone cuando todo lo demás esté listo y probado (paso 8).

## Datos fijos (no son secretos)

- Negocio de Meta: **Ibérica Security & Service** (ID 758826884849102, verificado).
- App de Meta: **API Iberica** (ID 1631381287990317).
- Cuenta de WhatsApp del 674: ID **2331682640912866** (divisa USD, hoy
  «fuera de internet» y sin método de pago).
- Webhook de Marta: `https://<dominio de Marta en Railway>/webhook/meta`. El
  dominio está en Railway: servicio de Marta → Settings → Networking.

## Pasos

### 1. Usuario del sistema
En business.facebook.com, con el negocio Ibérica Security & Service:
1. Ve a **Configuración → Usuarios → Usuarios del sistema**. Si no existe,
   crea uno llamado «Marta API» con rol **Administrador**.
2. Pulsa **Asignar activos** y da **control total** sobre:
   - la app **API Iberica**;
   - la cuenta de WhatsApp **2331682640912866** (la del 674).

### 2. Token → Railway `META_TOKEN`
1. En ese usuario, pulsa **Generar token** con estos ajustes:
   - App: API Iberica.
   - Caducidad: **Nunca**.
   - Permisos: `whatsapp_business_messaging`, `whatsapp_business_management`
     y `business_management`.
2. Pega el token en Railway como `META_TOKEN`.

### 3. Identificador del número → Railway `META_PHONE_ID_CAMPANAS`
En el WhatsApp Manager de la cuenta 2331682640912866, ve a **Números de
teléfono**, abre el 674 09 66 10 y copia el «Identificador del número de
teléfono». Pégalo en Railway como `META_PHONE_ID_CAMPANAS`.

### 4. Clave secreta de la app → Railway `META_APP_SECRET`
En developers.facebook.com, ve a **API Iberica → Configuración de la app →
Básica → Clave secreta → Mostrar**. Pégala en Railway como `META_APP_SECRET`.

### 5. Palabra de verificación → Railway `META_VERIFY_TOKEN`
Genera una cadena aleatoria de unos 32 caracteres y guárdala en Railway como
`META_VERIFY_TOKEN`. Tenla a mano para el paso 7.

### 6. PIN del número → Railway `META_PIN_674`
Para conectar el número a la API hace falta el PIN de 6 cifras de la
verificación en dos pasos.
- Si Noemí lo sabe, que lo escriba ella en Railway como `META_PIN_674`.
- Si no, ve al WhatsApp Manager, entra en el número y abre **Verificación en
  dos pasos → Cambiar PIN**. Pon uno nuevo y guárdalo en Railway como
  `META_PIN_674`.

Al guardar las variables, Railway vuelve a desplegar a Marta. Espera a que
termine (1-2 minutos).

### 7. Webhook en la app
En developers.facebook.com, ve a **API Iberica → WhatsApp → Configuración**.
Si no aparece ahí, búscalo en **Casos de uso → WhatsApp → Personalizar →
Configuración**.
1. Rellena el **Webhook**:
   - URL de devolución de llamada: `https://<dominio de Marta>/webhook/meta`.
   - Token de verificación: el mismo de `META_VERIFY_TOKEN`.
2. Pulsa «Verificar y guardar». Si falla, revisa que Railway haya terminado
   de desplegar.
3. En **Campos del webhook**, suscríbete a `messages`. Si aparece también
   `smb_message_echoes`, suscríbete a ese también.

### 8. Conectar el número y probar
Usa el panel de Marta (usuario `admin` y la contraseña de `ADMIN_PASSWORD`,
que escribe Noemí). Desde la consola del navegador en una pestaña del
dominio de Marta, o con curl:
1. `POST /admin/api/mensajeria/registrar/674` conecta el número a la Cloud
   API. Se espera `{"ok":true,...}`.
2. `POST /admin/api/mensajeria/suscribir/674` hace que Meta mande los
   mensajes del 674 a Marta.
3. `GET /admin/api/mensajeria` debería mostrar el 674 con `status`
   «CONNECTED».
4. Pon en Railway `MENSAJERIA_674=meta` y espera al despliegue.
5. Haz tres pruebas:
   - **Envío de texto:** `POST /admin/api/mensajeria/prueba` con
     `{"numero":"674","tel":"<móvil de Noemí>","texto":"Prueba de Marta"}`.
     Solo llega si ese móvil ha escrito al 674 en las últimas 24 h, así que
     antes Noemí escribe «hola» al 674 desde su móvil personal.
   - **Recepción:** el «hola» de Noemí tiene que aparecer en
     `GET /admin/api/eventos?tel=<móvil>` y Marta tiene que contestar.
   - **Plantilla:** `{"numero":"674","tel":"<móvil>","plantilla":"nav26_recordatorio","parametros":["Noemí"]}`.
     Necesita el método de pago del paso 9. Si `nav26_recordatorio` no lleva
     variables, manda `"parametros":[]`.

**Para volver atrás:** quita `MENSAJERIA_674` en Railway, o pon `woztell`.

### 9. Método de pago del 674 (lo hace Noemí, pide doble factor)
1. En el WhatsApp Manager de la cuenta 2331682640912866, ve a **Configuración
   de pago → Añadir método de pago → tarjeta nueva**. No uses una tarjeta que
   ya esté en otra cuenta. La divisa de la cuenta es USD: Meta cobra en
   dólares y el banco hace el cambio.
2. Si sale el error de divisa, copia el texto exacto para la sesión de la
   nube.

### 10. Comprobación para los números del equipo (solo mirar)
En developers.facebook.com, abre **API Iberica** y mira si aparece alguna de
estas opciones:
- «Convertirse en proveedor de tecnología» / «Tech Provider»;
- «Registro insertado» / «Embedded Signup»;
- «Incorporar usuarios de la app WhatsApp Business» / «coexistencia».

Apunta qué aparece y qué pide. No lo actives.

## Qué devolver a la sesión de la nube

Un resumen con:
- qué pasos se hicieron (sí/no);
- las respuestas de las pruebas del paso 8, **sin ningún valor secreto**;
- cualquier error con su texto exacto;
- lo que se vio en el paso 10.
