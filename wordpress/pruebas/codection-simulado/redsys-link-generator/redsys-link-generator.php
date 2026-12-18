<?php
/**
 * Plugin Name: RedSys Link Generator (SIMULADO para pruebas)
 * Version: 1.5.2
 */
add_action('init', function () { register_post_type('redsys_link', ['public' => false]); register_post_type('rbw_pago', ['public' => false]);
  foreach (['rbw-completed','rbw-preauthorized','rbw-pending','rbw-cancelled'] as $st) register_post_status($st, ['internal' => true]); });
class RLG_Link {
  function new_from_get($email, $nombre, $cantidad, $loc, $tipo, $perfil, $unico, $cad) {
    $id = wp_insert_post(['post_type' => 'redsys_link', 'post_status' => 'publish', 'post_title' => $loc]);
    foreach (['_cantidad' => $cantidad, '_localizador' => $loc, '_tipo' => $tipo, '_perfil' => $perfil, '_pago_unico' => $unico, '_caducidad' => $cad, '_enlace' => wp_generate_password(20, false)] as $k => $v) update_post_meta($id, $k, $v);
    return $id; }
  function get_enlace($id) { return home_url('/redsys-link/' . get_post_meta($id, '_enlace', true) . '/'); }
}
