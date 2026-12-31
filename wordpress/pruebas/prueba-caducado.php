<?php
// v0.5.4: formulario de generar enlace enviado con el código caducado.
require '/wordpress/wp-load.php';
use Iberica\RamblaPago as R;
update_option(R\OPTION, ['activo' => true, 'perfil' => 1, 'bizum' => true]);
remove_all_filters('iberica_rambla_config'); remove_all_filters('iberica_rambla_issue_payment_link'); do_action('wp_loaded');
$u = wp_create_user('lr-caducado', wp_generate_password(), 'lrc@example.invalid'); (new WP_User($u))->set_role(R\ROLE); wp_set_current_user($u);
$antes = count(get_posts(['post_type' => 'redsys_link', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids']));
$_SERVER['REQUEST_METHOD'] = 'POST';
$_POST = ['action' => R\ACTION, 'paso' => 'emitir', '_wpnonce' => 'codigo-caducado', 'reference' => 'CAD1', 'amount' => '25,00', 'method' => 'card', 'phone' => '', 'submission' => wp_generate_uuid4()];
// Al terminar con exit, PHP vacía el búfer antes de las funciones de cierre: se lee aquí.
ob_start(static function ($html) use ($antes) {
    $despues = count(get_posts(['post_type' => 'redsys_link', 'post_status' => 'any', 'numberposts' => -1, 'fields' => 'ids']));
    $ok1 = strpos($html, 'llevaba mucho rato abierta') !== false && strpos($html, 'value="CAD1"') !== false;
    $ok2 = $despues === $antes;
    file_put_contents('/lab/resultado-caducado.txt', ($ok1 ? 'OK' : 'FALLO') . ": formulario caducado: vuelve al formulario con los datos puestos\n" . ($ok2 ? 'OK' : 'FALLO') . ": con el código caducado no se crea ningún enlace\n" . ($ok1 && $ok2 ? "\nTODO OK\n" : "\nFALLOS\n"));
    return '';
});
do_action('admin_post_' . R\ACTION);
