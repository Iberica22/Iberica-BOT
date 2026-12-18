# Enlaces de pago de La Rambla (módulo de WordPress)

Módulo independiente `iberica-rambla-enlaces` (v0.2) que usa el plugin de pago que ya tiene la web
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

## Activación (wp-config.php)
```php
define('IBERICA_RAMBLA_CODECTION_ENABLED', true);
define('IBERICA_RAMBLA_CODECTION_PROFILE', 1);   // perfil de Codection a usar
define('IBERICA_RAMBLA_BIZUM_ENABLED', true);
// define('IBERICA_RAMBLA_CORREO_OFICINA', 'correo@dominio');
// define('IBERICA_RAMBLA_CODECTION_VERSION', '1.5.2'); // versión de Codection probada
```

## Pruebas
`wordpress/pruebas`: WordPress Playground aislado, sin red ni TPV. Hace falta el ZIP de Codection
(`redsys-link-generator.zip`, no incluido) y el ZIP del módulo (`ire2.zip`) junto al blueprint.
Pendiente: pagos reales en el entorno de pruebas de Redsys y la apertura de enlaces desde un navegador.
