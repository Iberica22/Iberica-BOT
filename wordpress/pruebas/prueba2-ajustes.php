<?php



require '/wordpress/wp-load.php'; add_filter('home_url', function($u){return preg_replace('~^https?://[^/]+~','https://ibericaseguridad.test',$u);}); update_option('iberica_rambla_ajustes', ['activo'=>true,'perfil'=>1,'bizum'=>true,'correo'=>'']); remove_all_filters('iberica_rambla_config'); remove_all_filters('iberica_rambla_issue_payment_link'); do_action('wp_loaded');
use Iberica\RamblaPago as R;
add_filter('pre_http_request', static function () { return new WP_Error('disabled', 'sin red'); }, PHP_INT_MAX);
$mails = [];
add_filter('pre_wp_mail', static function ($null, $atts) use (&$mails) { $mails[] = $atts; return true; }, PHP_INT_MAX, 2);
$fallos = 0;
function must($c, $l) { global $fallos; if (!$c) { $fallos++; echo 'FALLO: ' . $l . PHP_EOL; } else { echo 'OK: ' . $l . PHP_EOL; } }
function pago(int $link, string $estado, int $haceSeg = 0): int {
    $id = wp_insert_post(['post_type' => 'rbw_pago', 'post_status' => $estado, 'post_title' => 'prueba']);
    add_post_meta($id, 'rbw-link_id', $link);
    add_post_meta($id, 'rbw-tiempo-comienzo-pago', time() - $haceSeg);
    return $id;
}

$cfg = get_option('rlg_options');
must(empty($cfg['fuc']) && empty($cfg['clave']), 'WordPress de pruebas sin datos del TPV');
must(R\config() && R\config()['limit'] === 0 && R\config()['hours'] === 48, 'Activo sin tope de importe y con caducidad de 48 h');

$u = wp_create_user('larambla-prueba', wp_generate_password(), 'lr@example.invalid');
(new WP_User($u))->set_role(R\ROLE);
wp_set_current_user($u);
must(current_user_can(R\CAP) && !current_user_can('manage_options') && !current_user_can('edit_posts') && !current_user_can('edit_redsys_links'), 'Usuario de La Rambla sin permisos de administración');
must(array_keys(R\available_methods()) === ['card', 'bizum'], 'Tarjeta y Bizum disponibles');

// Importe alto sin tope
$a = R\issue(['reference' => 'LR-EXP1', 'amount' => '1850.00', 'method' => 'card', 'actor' => $u]);
must($a['ok'] && R\is_pay_link($a['link']) && parse_url($a['link'], PHP_URL_QUERY) === null && strpos($a['link'], '1850') === false, 'Enlace de 1.850 € creado; el importe no va en la dirección');
must(get_post_meta($a['id'], '_cantidad', true) === '1850.00' && get_post_meta($a['id'], '_pago_unico', true) === '1', 'Importe guardado en el servidor y pago único');
$cad = strtotime(get_post_meta($a['id'], '_caducidad', true));
must(abs($cad - (time() + 48 * 3600)) < 120, 'Caduca a las 48 horas');

// Repetir
$b = R\issue(['reference' => 'LR-EXP1', 'amount' => '1850.00', 'method' => 'card', 'actor' => $u]);
must($b['ok'] && $b['link'] === $a['link'] && !empty($b['repeated']), 'Repetir la solicitud devuelve el mismo enlace');
$c = R\issue(['reference' => 'LR-EXP1', 'amount' => '185.00', 'method' => 'card', 'actor' => $u]);
must(!$c['ok'] && (int) $c['active'] === $a['id'], 'Otro importe en la misma referencia: bloqueado hasta anular');
$d = R\issue(['reference' => 'LR-EXP1', 'amount' => '1850.00', 'method' => 'bizum', 'actor' => $u]);
must(!$d['ok'], 'Cambiar a Bizum con un enlace de tarjeta activo: bloqueado');
must(count(get_posts(['post_type' => 'redsys_link', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids'])) === 1, 'Solo existe un enlace');

// Anular y emitir nuevo
must(R\annul($a['id'], $u, 'importe equivocado')['ok'], 'Anular el enlace');
must(R\link_status($a['id'])['code'] === 'anulado' && time() > strtotime(get_post_meta($a['id'], '_caducidad', true)), 'El anulado queda caducado para el plugin de pago');
$e = R\issue(['reference' => 'LR-EXP1', 'amount' => '185.00', 'method' => 'bizum', 'actor' => $u]);
must($e['ok'] && $e['link'] !== $a['link'] && get_post_meta($e['id'], '_tipo', true) === 'bizum', 'Nuevo enlace de Bizum tras anular');

// Pago en curso: no se puede anular ni crear otro
pago($e['id'], 'rbw-pending', 60);
must(R\link_status($e['id'])['code'] === 'en_curso', 'Pago iniciado hace 1 minuto: «pagando ahora»');
must(!R\annul($e['id'], $u, 'x')['ok'], 'No se puede anular mientras el cliente paga');
// Pago completado
pago($e['id'], 'rbw-completed');
must(R\link_status($e['id'])['code'] === 'pagado', 'Tras la notificación de Redsys: pagado');
must(!R\annul($e['id'], $u, 'x')['ok'], 'Un enlace pagado no se puede anular');
$f = R\issue(['reference' => 'LR-EXP1', 'amount' => '185.00', 'method' => 'card', 'actor' => $u]);
must(!$f['ok'], 'Referencia ya pagada: no deja crear otro enlace');

// Intento abandonado hace una hora: vuelve a estar disponible
$g = R\issue(['reference' => 'LR-EXP2', 'amount' => '60.50', 'method' => 'card', 'actor' => $u]);
pago($g['id'], 'rbw-pending', 3600);
must(R\link_status($g['id'])['code'] === 'pendiente', 'Intento abandonado hace una hora: el enlace sigue sirviendo');

// Caducado
$h = R\issue(['reference' => 'LR-EXP3', 'amount' => '90.00', 'method' => 'card', 'actor' => $u]);
update_post_meta($h['id'], '_caducidad', gmdate('Y-m-d H:i:s', time() - 10));
must(R\link_status($h['id'])['code'] === 'caducado', 'Pasadas las 48 h: caducado');
$i = R\issue(['reference' => 'LR-EXP3', 'amount' => '90.00', 'method' => 'card', 'actor' => $u]);
must($i['ok'] && $i['id'] !== $h['id'], 'Con el anterior caducado se puede crear uno nuevo');

// Control de apertura
must(R\token_from_path('/redsys-link/' . get_post_meta($a['id'], '_enlace', true)) === get_post_meta($a['id'], '_enlace', true), 'Se reconoce el enlace nuevo al abrirlo');
must(R\token_from_path('/pagar/?email=x&localizador=1&cantidad=10') === null, 'Los enlaces actuales de Ibérica (/pagar/?…) no pasan por el módulo');

// Datos de otros
$otro = wp_insert_post(['post_type' => 'redsys_link', 'post_status' => 'publish', 'post_title' => 'enlace normal de Ibérica']);
add_post_meta($otro, '_localizador', 'LR-EXP2');
must(!R\annul($otro, $u, 'x')['ok'], 'No puede anular enlaces que no son de La Rambla');

// Resumen de Oficina
$txt = R\summary_text(time() - DAY_IN_SECONDS);
must(is_string($txt) && strpos($txt, 'LR-EXP1') !== false && strpos($txt, 'Pagado') !== false && strpos($txt, 'Anulado') !== false && strpos($txt, 'Cobrado con estos enlaces: 185,00 €') !== false, 'Resumen de la mañana con estados y total cobrado');
do_action('iberica_rambla_resumen');
must(count($mails) === 1, 'Se envía el correo del resumen');
must((bool) wp_next_scheduled('iberica_rambla_resumen'), 'Resumen diario programado');

echo $fallos ? "\n$fallos FALLOS\n" : "\nTODO OK\n";
echo "\n--- Resumen de ejemplo ---\n" . $txt . "\n";
