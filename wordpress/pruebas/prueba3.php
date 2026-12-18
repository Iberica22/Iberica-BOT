<?php
require '/wordpress/wp-load.php';
require_once ABSPATH . 'wp-admin/includes/admin.php';
use Iberica\RamblaPago as R;
$fallos = 0;
function must($c, $l) { global $fallos; if (!$c) { $fallos++; echo 'FALLO: ' . $l . PHP_EOL; } else { echo 'OK: ' . $l . PHP_EOL; } }
$stubdir = WP_PLUGIN_DIR . '/redsys-link-generator';
@mkdir($stubdir);
$stub = static function ($v) use ($stubdir) { file_put_contents($stubdir . '/redsys-link-generator.php', "<?php\n/**\n * Plugin Name: RedSys Link Generator (simulado)\n * Version: $v\n */\n"); };
$stub('1.5.2');
$r = activate_plugin('iberica-rambla-enlaces/iberica-rambla-enlaces.php');
must(!is_wp_error($r), 'Módulo activado en Playground');
must(get_role(R\ROLE) !== null, 'Rol «La Rambla: enlaces de pago» creado al activar');
must(R\settings() === [], 'Recién activado sin ajustes: no genera enlaces');
must(R\available_methods() === [], 'Sin métodos de pago disponibles por defecto');

$admin = get_users(['role' => 'administrator'])[0];
wp_set_current_user($admin->ID);
do_action('admin_init');
must(isset(get_registered_settings()[R\OPTION]), 'Ajuste registrado para guardarse desde Ajustes');
ob_start(); R\render_settings(); $html = ob_get_clean();
must(strpos($html, 'Desactivado') !== false && strpos($html, '1.5.2') !== false, 'La página de ajustes muestra «Desactivado» y la versión de Codection');

update_option(R\OPTION, R\sanitize_settings(['activo' => '1', 'perfil' => '1', 'bizum' => '1', 'correo' => 'no-es-correo']));
$s = R\settings();
must($s && $s['profile'] === 1 && $s['bizum'] === true && $s['limit'] === 0 && $s['hours'] === 48, 'Activado desde la página: perfil 1, Bizum, sin tope y 48 h');
must(get_option(R\OPTION)['correo'] === '', 'Un correo no válido no se guarda');
update_option(R\OPTION, R\sanitize_settings(['activo' => '1', 'perfil' => '1', 'correo' => 'oficina@example.com']));
must(R\office_email() === 'oficina@example.com' && R\settings()['bizum'] === false, 'Correo de Oficina desde la página; Bizum desmarcado');
update_option(R\OPTION, R\sanitize_settings(['activo' => '1', 'perfil' => '0']));
must(R\settings() === [], 'Sin perfil no se activa');
update_option(R\OPTION, R\sanitize_settings(['activo' => '1', 'perfil' => '1']));
$stub('1.6.3');
must(R\settings() === [], 'Con otra versión de Codection (1.6.3) no se activa');
ob_start(); R\render_settings(); $html = ob_get_clean();
must(strpos($html, '1.6.3') !== false && strpos($html, 'no se activará') !== false, 'La página avisa de la versión no probada');
unlink($stubdir . '/redsys-link-generator.php');
must(R\settings() === [], 'Sin Codection no se activa');
$stub('1.5.2');

$u = wp_create_user('larambla-prueba', wp_generate_password(), 'lr@example.invalid');
(new WP_User($u))->set_role(R\ROLE);
must(user_can($u, R\CAP) && !user_can($u, 'manage_options'), 'El usuario de La Rambla no puede abrir los ajustes');

deactivate_plugins('iberica-rambla-enlaces/iberica-rambla-enlaces.php');
must(!wp_next_scheduled('iberica_rambla_resumen'), 'Al desactivar se quita el correo diario');
echo $fallos ? "FALLOS: $fallos" . PHP_EOL : 'TODO OK' . PHP_EOL;
