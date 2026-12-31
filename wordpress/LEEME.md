# Enlaces de pago de La Rambla (módulo de WordPress)

Módulo independiente `iberica-rambla-enlaces` (v0.5.4, instalable: `iberica-rambla-enlaces-0.5.4.zip`) que usa el plugin de pago que ya tiene la web
(Codection RedSys Link Generator 1.5.2) sin modificarlo. Se puede desactivar sin afectar a los cobros
habituales de Ibérica: solo actúa sobre sus propios enlaces (`/redsys-link/lrp-…`).

## Cómo funciona (pensado para la guardia, sin nadie en Oficina)
- Un usuario con el rol «La Rambla: enlaces de pago» entra en `/portal-pagos-rambla/`.
- Escribe referencia, importe y método (tarjeta o Bizum), confirma que factura Ibérica y revisa el importe en grande antes de generar.
- Sin tope de importe (opcional con `IBERICA_RAMBLA_MAX_CENTS`).
- El importe se guarda en el servidor: el enlace no lleva la cantidad y no se puede manipular.
- Un solo enlace activo por referencia, de un solo pago, que caduca a las 48 h.
- Para cambiar importe o método hay que anular el anterior, con un motivo. No se puede anular si se está pagando o si ya está pagado.
- Al abrir un enlace anulado, caducado o pagado, el cliente ve un aviso y no llega a la pasarela.
- Oficina: Herramientas → Cobros La Rambla (listado, estados y anular) y un correo de resumen cada día a las 8:00.

## Activación (sin tocar archivos)
1. Plugins → Añadir nuevo → Subir plugin → `iberica-rambla-enlaces-0.5.4.zip` → Instalar (para actualizar: «Reemplazar la actual con la subida»). **No activar** hasta la prueba.
2. Al activar el plugin, todo queda **apagado**: crea el rol «La Rambla: enlaces de pago», el menú y el correo de las 8:00, pero no genera enlaces.
3. Ajustes → Enlaces La Rambla: encender «Permitir que La Rambla genere enlaces», perfil de Codection (1), Bizum y correo del resumen.
   La misma página dice si falta algo (p. ej. otra versión de Codection) y sirve de **interruptor de emergencia**.
4. Solo funciona con Codection 1.5.2 (versión que tiene la web el 18/12/2026, según su `readme.txt`).
   Si Codection se actualiza, el módulo se apaga solo hasta revisarlo.

Opcional en `wp-config.php` (si se define, manda sobre la página de ajustes):
```php
define('IBERICA_RAMBLA_CODECTION_ENABLED', true);
define('IBERICA_RAMBLA_CODECTION_PROFILE', 1);
define('IBERICA_RAMBLA_BIZUM_ENABLED', true);
define('IBERICA_RAMBLA_CORREO_OFICINA', 'correo@dominio');
define('IBERICA_RAMBLA_CODECTION_VERSION', '1.5.2');
define('IBERICA_RAMBLA_MAX_CENTS', 0);          // 0 = sin tope
define('IBERICA_RAMBLA_CADUCIDAD_HORAS', 48);
```

## Lo que hay en la web (revisado el 18/12/2026)
- Dirección: `https://ibericaseguridad.com` (sin www; la www también responde).
- WP Super Cache activo: el módulo marca sus enlaces `lrp-…` y el portal como «no guardar en caché» (`DONOTCACHEPAGE`).
- `/wp-login.php` da 404 (acceso con dirección propia, WPOR Login): comprobar al activar que el portal lleva a La Rambla a la página de acceso buena.
- Contraseñas de aplicación desactivadas y `/wp-json/wp/v2/users` bloqueado por el servidor: la API REST no sirve para administrar; se hace desde el escritorio.

## Pruebas
`wordpress/pruebas`: WordPress Playground aislado, sin red ni TPV. Hace falta el ZIP de Codection
(`redsys-link-generator.zip`, no incluido) y el ZIP del módulo (`ire2.zip`) junto al blueprint.
`prueba3.sh`: prueba de la v0.3/v0.4 (ajustes, referencias con espacios, mensajes de error, reenviar enlace pendiente, apagado, versión distinta de Codection y el flujo completo de `prueba2`)
con un Codection **simulado** (`codection-simulado/`); la integración con el Codection real se probó con `prueba2.php`.

## Prueba en la web real (22/12/2026, v0.3)
Perfil 2 de Codection («rambla-pruebas»): datos públicos de pruebas de Redsys (FUC 999008881, terminal 001) y entorno Sis-t.
- Tarjeta de pruebas: enlace LR-PRUEBA1 de 1 € → Redsys «PRUEBAS La Rambla» → autorizado, correo de pago completado,
  «Pagado» en Herramientas y el enlace reabierto dice «ya está pagado». Sin dinero real.
- Bizum: el enlace llega a Redsys, pero su simulador de Bizum (ppii-i.redsys.es) no respondía. Queda opcional un Bizum real de 1 €.
- Velocidad: con el módulo activado y desactivado la web tarda lo mismo (~3 s por página sin caché); la lentitud era del servidor.
- Para usarlo de verdad: volver el perfil a **1** (TPV real, misma cuenta) antes de dar acceso a La Rambla.

v0.4 (tras la prueba): la referencia admite espacios (se cambian por guiones) y cada error dice qué campo falla;
si la referencia ya tiene un enlace pendiente, se muestra para reenviarlo en vez de obligar a anularlo.

v0.5: acceso propio en el portal. En la web, WPOR Login devuelve «#» como dirección de acceso y el portal se quedaba
redirigiendo a sí mismo sin sesión. Ahora muestra usuario y contraseña (entra con `wp_signon`, así que Wordfence
sigue aplicando) y solo deja entrar a usuarios con el rol de La Rambla o administradores. Botón «Cerrar sesión».
Usuario creado el 22/12/2026: `larambla` (cerrajeroslarambla@gmail.com), rol «La Rambla: enlaces de pago». Perfil 1 (real).

v0.5.1: corregido un fallo visto en la web (LR-PRUEBA-6): al abrir un enlace con un pago empezado y sin terminar,
decía «ya está pagado». El control corre en `init` antes de que Codection registre sus estados y WP_Query ignoraba
el filtro de estado. Ahora los pagos se buscan con una consulta directa. Prueba que reproduce el fallo en `prueba3.php`.

v0.5.2: el bloqueo «pagando ahora» pasa de 15 a 10 minutos (decisión de Noemí, 22/12/2026).

v0.5.3: las visitas de vista previa (WhatsApp, Telegram, iMessage, bots, HEAD) reciben una página neutra y no llegan a Codection, que abría un pago con ellas: el cliente veía «pago en curso» al abrir el enlace (LR-PRUEBA-7). Nota: comprobar estados con curl ya no sirve (curl cuenta como vista previa).

v0.5.4: La Rambla no podía entrar: le salía «La página ha caducado» (aviso de Noemí). El acceso exigía el código de seguridad
del formulario, que caduca a las 12–24 h y que también falla si el móvil guarda una sesión vieja de WordPress.
Ahora el acceso no lo exige (entrar sigue pasando por `wp_signon`, con contraseña y Wordfence) y borra las sesiones viejas
del móvil antes de enseñar la pantalla. Si el formulario de generar o anular lleva mucho rato abierto, ya no sale el
«El enlace que has seguido ha caducado» de WordPress: vuelve al formulario con los datos puestos, sin crear nada.
«Cerrar sesión» funciona siempre. Pruebas: `prueba3.php` y `prueba-caducado.php` (en `prueba3.sh`).
