<?php
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

// Registro de los enlaces de La Rambla. Cada enlace es una entrada de Codection
// (redsys_link) marcada con _iberica_rambla. Solo puede haber uno activo por
// referencia.

const EN_CURSO_MIN = 10; // minutos que se considera «pagando ahora»

function lock_key(string $ref): string { return 'iberica_rambla_ref_' . hash('sha256', $ref); }

function link_id_by_token(string $token): int {
    $ids = get_posts(['post_type' => 'redsys_link', 'post_status' => 'any', 'fields' => 'ids', 'numberposts' => 1,
        'meta_query' => [['key' => '_enlace', 'value' => $token], ['key' => '_iberica_rambla', 'value' => '1']]]);
    return $ids ? (int) $ids[0] : 0;
}

/** Pagos de Codection asociados al enlace, por estado. */
function payments(int $id, array $states): array {
    // Consulta directa: el control de los enlaces corre en «init» antes de que Codection
    // registre sus estados (rbw-completed…), y WP_Query ignora los estados no registrados,
    // con lo que un pago a medias contaba como pagado (visto en la web el 22/12/2026).
    global $wpdb;
    $states = array_values(array_filter($states, 'is_string'));
    if (!$id || !$states) { return []; }
    $in = implode(',', array_fill(0, count($states), '%s'));
    $sql = "SELECT p.ID FROM {$wpdb->posts} p INNER JOIN {$wpdb->postmeta} m ON m.post_id = p.ID
            WHERE p.post_type = 'rbw_pago' AND p.post_status IN ($in) AND m.meta_key = 'rbw-link_id' AND m.meta_value = %s";
    return array_map('intval', $wpdb->get_col($wpdb->prepare($sql, array_merge($states, [(string) $id]))));
}

/** Estado: pagado, en_curso, anulado, caducado o pendiente. */
function link_status(int $id): array {
    if (payments($id, ['rbw-completed', 'rbw-preauthorized'])) { return ['code' => 'pagado', 'label' => 'Pagado']; }
    foreach (payments($id, ['rbw-pending']) as $p) {
        $start = (int) get_post_meta($p, 'rbw-tiempo-comienzo-pago', true);
        if ($start && time() - $start < EN_CURSO_MIN * MINUTE_IN_SECONDS) { return ['code' => 'en_curso', 'label' => 'Pagando ahora']; }
    }
    if (get_post_meta($id, '_ir_estado', true) === 'anulado') { return ['code' => 'anulado', 'label' => 'Anulado']; }
    $exp = get_post_meta($id, '_caducidad', true);
    if ($exp && time() > strtotime($exp)) { return ['code' => 'caducado', 'label' => 'Caducado']; }
    $tried = payments($id, ['rbw-cancelled']) ? ' (intento fallido)' : '';
    return ['code' => 'pendiente', 'label' => 'Pendiente de pago' . $tried];
}

function active_link_for(string $ref): int {
    $id = (int) get_option(lock_key($ref), 0);
    if ($id && get_post_type($id) === 'redsys_link' && in_array(link_status($id)['code'], ['pendiente', 'en_curso'], true)) { return $id; }
    return 0;
}

function link_summary(int $id): array {
    $tipo = get_post_meta($id, '_tipo', true);
    return [
        'id' => $id,
        'ref' => get_post_meta($id, '_localizador', true),
        'amount' => get_post_meta($id, '_cantidad', true),
        'method' => $tipo === 'bizum' ? 'Bizum' : 'Tarjeta',
        'status' => link_status($id),
        'at' => (int) get_post_meta($id, '_ir_at', true),
        'actor' => (int) get_post_meta($id, '_ir_actor', true),
        'note' => get_post_meta($id, '_ir_nota', true),
        'url' => class_exists('RLG_Link', false) ? (new \RLG_Link())->get_enlace($id) : '',
    ];
}

/**
 * Emite un enlace para la referencia. Devuelve ['ok'=>true,'link'=>…] o ['ok'=>false,'error'=>…,'active'=>id].
 * Si ya hay uno activo con el mismo importe y método, devuelve ese mismo.
 */
function issue(array $req): array {
    $ref = $req['reference']; $sum = $req['amount']; $method = $req['method']; $actor = (int) $req['actor'];
    $active = active_link_for($ref);
    if ($active) {
        $s = link_summary($active);
        $same = $s['amount'] === $sum && $s['method'] === ($method === 'bizum' ? 'Bizum' : 'Tarjeta');
        if ($same && $s['status']['code'] === 'pendiente') { return ['ok' => true, 'link' => $s['url'], 'id' => $active, 'repeated' => true]; }
        return ['ok' => false, 'active' => $active, 'error' => sprintf('Esta referencia ya tiene un enlace activo de %s € por %s (%s). Anúlalo antes de crear otro.',
            number_format((float) $s['amount'], 2, ',', '.'), strtolower($s['method']), strtolower($s['status']['label']))];
    }
    if (paid_before($ref)) {
        return ['ok' => false, 'error' => 'Esta referencia ya tiene un pago hecho con un enlace anterior. Consulta con Oficina antes de cobrar otra vez.'];
    }
    // Reserva atómica de la referencia mientras se crea el enlace.
    delete_option(lock_key($ref));
    if (!add_option(lock_key($ref), -1, '', false)) {
        return ['ok' => false, 'error' => 'Se está creando otro enlace para esta referencia. Espera un momento y vuelve a intentarlo.'];
    }
    $made = apply_filters('iberica_rambla_issue_payment_link', null, $req);
    if (!is_array($made) || count($made) !== 2) {
        delete_option(lock_key($ref));
        return ['ok' => false, 'error' => 'No se ha podido generar el enlace. Avisa a Oficina.'];
    }
    [$id, $url] = $made;
    update_post_meta($id, '_iberica_rambla', '1');
    update_post_meta($id, '_ir_actor', $actor);
    update_post_meta($id, '_ir_at', time());
    update_post_meta($id, '_ir_estado', 'activo');
    wp_update_post(['ID' => $id, 'post_title' => 'La Rambla · ' . $ref]);
    update_option(lock_key($ref), $id, false);
    return ['ok' => true, 'link' => $url, 'id' => $id];
}

/** ¿Hay un pago completado con algún enlace anterior de esta referencia? */
function paid_before(string $ref): bool {
    $ids = get_posts(['post_type' => 'redsys_link', 'post_status' => 'any', 'fields' => 'ids', 'numberposts' => -1,
        'meta_query' => [['key' => '_localizador', 'value' => $ref], ['key' => '_iberica_rambla', 'value' => '1']]]);
    foreach ($ids as $id) { if (link_status((int) $id)['code'] === 'pagado') { return true; } }
    return false;
}

/** Anula un enlace si nadie lo está pagando ni lo ha pagado. */
function annul(int $id, int $actor, string $why): array {
    if (get_post_meta($id, '_iberica_rambla', true) !== '1') { return ['ok' => false, 'error' => 'Enlace no encontrado.']; }
    $code = link_status($id)['code'];
    if ($code === 'pagado') { return ['ok' => false, 'error' => 'Este enlace ya está pagado: no se puede anular. Avisa a Oficina si hay que devolver el importe.']; }
    if ($code === 'en_curso') { return ['ok' => false, 'error' => 'El cliente está pagando ahora mismo. Espera unos minutos y comprueba si se ha completado.']; }
    if ($code === 'anulado') { return ['ok' => true]; }
    expire_link($id);
    update_post_meta($id, '_ir_estado', 'anulado');
    add_post_meta($id, '_ir_anulado', ['by' => $actor, 'at' => time(), 'why' => $why]);
    $ref = get_post_meta($id, '_localizador', true);
    if ((int) get_option(lock_key($ref), 0) === $id) { delete_option(lock_key($ref)); }
    return ['ok' => true];
}

/** Enlaces de La Rambla desde una fecha (timestamp), más recientes primero. */
function links_since(int $since): array {
    $ids = get_posts(['post_type' => 'redsys_link', 'post_status' => 'any', 'fields' => 'ids', 'numberposts' => 500,
        'orderby' => 'ID', 'order' => 'DESC',
        'meta_query' => [['key' => '_iberica_rambla', 'value' => '1'], ['key' => '_ir_at', 'value' => $since, 'compare' => '>=', 'type' => 'NUMERIC']]]);
    return array_map(static function ($id) { return link_summary((int) $id); }, $ids);
}
