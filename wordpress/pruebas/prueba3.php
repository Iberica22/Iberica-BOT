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
// v0.4: referencias con espacios y mensajes claros
must(R\reference('prueba 1') === 'PRUEBA-1' && R\reference('  2412  alm ') === '2412-ALM', 'Referencia con espacios: se cambian por guiones');
must(R\reference('pr€ba') === null && R\reference('') === null, 'Referencia con símbolos raros: rechazada');
$raw = ['reference' => 'pr€ba', 'amount' => '1', 'method' => 'card', 'phone' => '', 'submission' => wp_generate_uuid4()];
must(strpos(R\invalid_reason($raw), 'referencia') !== false, 'El aviso dice que lo que falla es la referencia');
must(strpos(R\invalid_reason(['amount' => 'abc'] + $raw + ['reference' => 'X']), 'importe') !== false || strpos(R\invalid_reason(array_merge($raw, ['reference' => 'X', 'amount' => 'abc'])), 'importe') !== false, 'El aviso dice que lo que falla es el importe');
must(strpos(R\invalid_reason(array_merge($raw, ['reference' => 'X', 'phone' => '12'])), 'móvil') !== false, 'El aviso dice que lo que falla es el móvil');
// v0.4: si ya hay un enlace pendiente, se muestra para reenviarlo
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => true]); reload();
$r = R\issue(['reference' => 'LR-REENV', 'amount' => '75.00', 'method' => 'card', 'actor' => 1]);
must($r['ok'], 'Enlace creado para la prueba de reenvío');
$d = ['reference' => 'REENV', 'amount' => '75.00', 'method' => 'card', 'phone' => '34600000000', 'submission' => wp_generate_uuid4()];
ob_start(); R\show_active('Ya hay un enlace', $r['id'], $d); $html = ob_get_clean();
must(strpos($html, esc_attr($r['link'])) !== false && strpos($html, 'reenvía este mismo enlace') !== false, 'Con un enlace pendiente se muestra el enlace para reenviarlo');
must(strpos($html, 'wa.me/34600000000') !== false && strpos($html, 'Anular el enlace anterior') !== false, 'Con WhatsApp y la opción de anular');
wp_delete_post($r['id'], true); delete_option(R\OPTION); // dejar la web de pruebas limpia para prueba2-ajustes
// v0.5: acceso propio del portal (la web real esconde wp-login.php)
add_filter('login_url', function () { return '#'; }); // como WPOR Login en la web real
$lr = wp_create_user('larambla-acceso', 'Clave-Larga-De-Prueba-123', 'lra@example.invalid'); (new WP_User($lr))->set_role(R\ROLE);
$sub = wp_create_user('suscriptor-acceso', 'Clave-Larga-De-Prueba-123', 'sub@example.invalid');
wp_set_current_user(0);
ob_start(); R\show_login(); $html = ob_get_clean();
must(strpos($html, 'name="pwd"') !== false && strpos($html, 'action="' . esc_url(R\portal_url()) . '"') !== false, 'Sin sesión, el portal muestra su propia pantalla de acceso');
$n = wp_create_nonce('iberica_rambla_acceso');
must(R\login_attempt('larambla-acceso', 'mal', $n) === 'Usuario o contraseña incorrectos.', 'Contraseña equivocada: no entra');
wp_set_current_user(0);
must(@R\login_attempt('larambla-acceso', 'Clave-Larga-De-Prueba-123', 'codigo-caducado') === '' && get_current_user_id() === $lr, 'v0.5.4: con la pantalla de acceso abierta desde hace horas, entra igual (antes: «La página ha caducado»)');
must(R\login_attempt('larambla-acceso', 'mal', 'codigo-caducado') === 'Usuario o contraseña incorrectos.', 'v0.5.4: y con contraseña equivocada sigue sin entrar');
wp_set_current_user(0); $n = wp_create_nonce('iberica_rambla_acceso');
must(@R\login_attempt('suscriptor-acceso', 'Clave-Larga-De-Prueba-123', $n) === 'Este usuario no tiene acceso a los enlaces de pago.' && !is_user_logged_in(), 'Otro usuario de la web sin el rol: no entra');
wp_set_current_user(0); $n = wp_create_nonce('iberica_rambla_acceso');
must(@R\login_attempt('larambla-acceso', 'Clave-Larga-De-Prueba-123', $n) === '' && get_current_user_id() === $lr, 'La Rambla entra con su usuario y contraseña');
must(strpos(R\logout_url(), 'salir=') !== false, 'Tiene enlace para cerrar sesión');
require_once ABSPATH . 'wp-admin/includes/user.php'; remove_all_filters('login_url'); wp_delete_user($lr); wp_delete_user($sub); wp_set_current_user(1);
// v0.5.1: al abrir el enlace, el control corre en «init» ANTES de que Codection registre sus
// estados. Un pago a medias no debe contar como pagado (fallo visto en la web el 22/12).
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => true]); reload();
$r = R\issue(['reference' => 'LR-PRUEBA-5', 'amount' => '1.00', 'method' => 'card', 'actor' => 1]);
$p = wp_insert_post(['post_type' => 'rbw_pago', 'post_status' => 'rbw-pending', 'post_title' => 'intento']);
add_post_meta($p, 'rbw-link_id', $r['id']); add_post_meta($p, 'rbw-tiempo-comienzo-pago', time() - 3600);
global $wp_post_statuses; $guardados = $wp_post_statuses;
foreach (['rbw-completed', 'rbw-preauthorized', 'rbw-pending', 'rbw-cancelled'] as $st) { unset($wp_post_statuses[$st]); }
must(R\link_status($r['id'])['code'] === 'pendiente', 'Con los estados de Codection aún sin registrar, un intento a medias NO cuenta como pagado');
wp_update_post(['ID' => $p, 'post_status' => 'rbw-completed']);
must(R\link_status($r['id'])['code'] === 'pagado', 'Y un pago completado sí cuenta como pagado');
$wp_post_statuses = $guardados;
must(R\link_status($r['id'])['code'] === 'pagado', 'Igual con los estados registrados');
wp_delete_post($p, true); wp_delete_post($r['id'], true); delete_option(R\OPTION);
// v0.5.2: el bloqueo «pagando ahora» dura 10 minutos
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => true]); reload();
$r = R\issue(['reference' => 'LR-DIEZ', 'amount' => '1.00', 'method' => 'bizum', 'actor' => 1]);
$p = wp_insert_post(['post_type' => 'rbw_pago', 'post_status' => 'rbw-pending', 'post_title' => 'intento']);
add_post_meta($p, 'rbw-link_id', $r['id']); add_post_meta($p, 'rbw-tiempo-comienzo-pago', time() - 9 * 60);
must(R\link_status($r['id'])['code'] === 'en_curso', 'Intento de hace 9 minutos: «pagando ahora»');
update_post_meta($p, 'rbw-tiempo-comienzo-pago', time() - 11 * 60);
must(R\link_status($r['id'])['code'] === 'pendiente', 'Intento de hace 11 minutos: el enlace vuelve a servir');
wp_delete_post($p, true); wp_delete_post($r['id'], true); delete_option(R\OPTION);
// v0.5.3: las visitas de vista previa (WhatsApp…) no abren pago
must(R\is_preview_request('WhatsApp/2.23.20.0 A', 'GET'), 'WhatsApp (vista previa): no llega a la pasarela');
must(R\is_preview_request('facebookexternalhit/1.1 Facebot Twitterbot/1.0', 'GET'), 'Vista previa de iPhone/Facebook: no llega');
must(R\is_preview_request('TelegramBot (like TwitterBot)', 'GET') && R\is_preview_request('', 'GET') && R\is_preview_request('Mozilla/5.0', 'HEAD'), 'Telegram, sin navegador o HEAD: no llega');
must(!R\is_preview_request('Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36', 'GET'), 'Móvil Android normal: sí llega a pagar');
must(!R\is_preview_request('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', 'GET'), 'iPhone normal: sí llega a pagar');
must(!R\is_preview_request('Mozilla/5.0 (Linux; Android 14; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/450.0;]', 'GET'), 'Navegador dentro de una app: sí llega a pagar');
echo $f ? "\n$f FALLOS\n" : "\nTODO OK\n";
