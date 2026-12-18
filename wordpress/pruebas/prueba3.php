<?php
require '/wordpress/wp-load.php'; add_filter('home_url', function($u){return preg_replace('~^https?://[^/]+~','https://ibericaseguridad.test',$u);});
use Iberica\RamblaPago as R;
$f = 0; function must($c, $l) { global $f; if (!$c) { $f++; echo "FALLO: $l\n"; } else echo "OK: $l\n"; }
function reload() { remove_all_filters('iberica_rambla_config'); remove_all_filters('iberica_rambla_issue_payment_link'); do_action('wp_loaded'); }
must(get_option(R\OPTION) === false && !R\config() && !R\available_methods(), 'Recién activado: apagado, no genera enlaces');
must(in_array('La generación de enlaces está apagada.', R\blockers(), true), 'La página de ajustes dice que está apagado');
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => false, 'correo' => '']); reload();
must(R\config() && array_keys(R\available_methods()) === ['card'] && !R\blockers(), 'Encendido sin Bizum: solo tarjeta');
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => true, 'correo' => 'oficina@example.invalid']); reload();
must(array_keys(R\available_methods()) === ['card', 'bizum'] && R\office_email() === 'oficina@example.invalid', 'Con Bizum y correo propio');
update_option(R\OPTION, ['activo' => false, 'perfil' => 1, 'bizum' => true]); reload();
must(!R\config() && apply_filters('iberica_rambla_issue_payment_link', null, []) === null, 'Apagar desde ajustes corta la generación al momento');
// versión distinta de Codection
$file = WP_PLUGIN_DIR . '/redsys-link-generator/redsys-link-generator.php';
$orig = file_get_contents($file); file_put_contents($file, str_replace('Version: 1.5.2', 'Version: 1.6.3', $orig));
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => true]); reload();
must(!R\config() && strpos(implode(' ', R\blockers()), '1.6.3') !== false, 'Con Codection 1.6.3 no se activa y lo explica');
file_put_contents($file, $orig);
// La página de ajustes se pinta para el administrador
wp_set_current_user(1); ob_start(); R\settings_page(); $html = ob_get_clean();
must(strpos($html, 'Activado') !== false && strpos($html, 'name="activo"') !== false, 'Página de ajustes visible para Oficina');
echo $f ? "\n$f FALLOS\n" : "\nTODO OK\n";
