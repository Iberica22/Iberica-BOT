# Enlaces de pago de La Rambla (módulo de WordPress)

Módulo independiente `iberica-rambla-enlaces` (v0.3, instalable: `iberica-rambla-enlaces-0.3.zip`) que usa el plugin de pago que ya tiene la web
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
1. Plugins → Añadir nuevo → Subir plugin → `iberica-rambla-enlaces-0.3.zip` → Instalar. **No activar** hasta la prueba.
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
`prueba3.sh`: prueba de la v0.3 (ajustes, apagado, versión distinta de Codection y el flujo completo de `prueba2`)
con un Codection **simulado** (`codection-simulado/`); la integración con el Codection real se probó con `prueba2.php`.

Pendiente: pagos reales en el entorno de pruebas de Redsys y la apertura de enlaces desde un navegador.
