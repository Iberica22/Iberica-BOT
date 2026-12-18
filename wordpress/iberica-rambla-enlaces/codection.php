<?php
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

// Enlace con el plugin de Codection (RedSys Link Generator). No se modifica el
// plugin: se usan sus funciones para crear el enlace guardado y se pone un
// control propio antes de que abra la pasarela.

const TOKEN_PREFIX = 'lrp-';

function settings(): array {
    $ready = defined('IBERICA_RAMBLA_CODECTION_ENABLED') && IBERICA_RAMBLA_CODECTION_ENABLED === true;
    $profile = defined('IBERICA_RAMBLA_CODECTION_PROFILE') ? (int) IBERICA_RAMBLA_CODECTION_PROFILE : 0;
    if (!$ready || $profile < 1) { return []; }
    $file = WP_PLUGIN_DIR . '/redsys-link-generator/redsys-link-generator.php';
    if (!is_readable($file)) { return []; }
    // Solo se activa con la versión de Codection que se ha probado.
    $expected = defined('IBERICA_RAMBLA_CODECTION_VERSION') ? (string) IBERICA_RAMBLA_CODECTION_VERSION : '1.5.2';
    $version = get_file_data($file, ['version' => 'Version']);
    if (($version['version'] ?? '') !== $expected) { return []; }
    return [
        'profile' => $profile,
        'limit'   => defined('IBERICA_RAMBLA_MAX_CENTS') ? max(0, (int) IBERICA_RAMBLA_MAX_CENTS) : 0, // 0 = sin tope
        'bizum'   => defined('IBERICA_RAMBLA_BIZUM_ENABLED') && IBERICA_RAMBLA_BIZUM_ENABLED === true,
        'hours'   => defined('IBERICA_RAMBLA_CADUCIDAD_HORAS') ? max(1, (int) IBERICA_RAMBLA_CADUCIDAD_HORAS) : 48,
    ];
}

function token_from_path($uri): ?string {
    if (!is_string($uri)) { return null; }
    $path = (string) wp_parse_url($uri, PHP_URL_PATH);
    return preg_match('~(?:^|/)(lrp-[a-f0-9]{32})/?$~D', $path, $m) ? $m[1] : null;
}

function valid_saved_url($link, string $token): bool {
    if (!is_pay_link($link) || !preg_match('/\Alrp-[a-f0-9]{32}\z/', $token)) { return false; }
    $path = (string) wp_parse_url($link, PHP_URL_PATH);
    return wp_parse_url($link, PHP_URL_QUERY) === null && basename(rtrim($path, '/')) === $token;
}

/** Crea el enlace guardado en Codection. Devuelve [id, url] o null. */
function issue_codection_link($vendor, array $request, array $config): ?array {
    if (!is_object($vendor) || !is_callable([$vendor, 'new_from_get']) || !is_callable([$vendor, 'get_enlace'])) { return null; }
    if (!in_array($request['method'] ?? '', ['card', 'bizum'], true)) { return null; }
    $token = TOKEN_PREFIX . bin2hex(random_bytes(16));
    $kind = $request['method'] === 'bizum' ? 'bizum' : 'pago';
    // Codection compara la caducidad con time() y strtotime() en la zona de PHP (UTC en WordPress).
    $expires = gmdate('Y-m-d H:i:s', time() + $config['hours'] * HOUR_IN_SECONDS);
    $link_id = $vendor->new_from_get('', '', $request['amount'], $request['reference'], $kind, $config['profile'], '1', $expires);
    if (is_wp_error($link_id) || !$link_id || get_post_type($link_id) !== 'redsys_link') { return null; }
    $id = (int) $link_id;
    if (!update_post_meta($id, '_enlace', $token)) { wp_trash_post($id); return null; }
    if (get_post_meta($id, '_cantidad', true) !== $request['amount'] ||
        get_post_meta($id, '_localizador', true) !== $request['reference'] ||
        get_post_meta($id, '_tipo', true) !== $kind ||
        (int) get_post_meta($id, '_perfil', true) !== $config['profile'] ||
        get_post_meta($id, '_pago_unico', true) !== '1' ||
        get_post_meta($id, '_caducidad', true) !== $expires) { expire_link($id); return null; }
    $link = $vendor->get_enlace($id);
    if (!valid_saved_url($link, $token)) { expire_link($id); return null; }
    return [$id, $link];
}

/** Deja el enlace inservible en Codection: caducidad en el pasado. */
function expire_link(int $id): void {
    update_post_meta($id, '_caducidad', gmdate('Y-m-d H:i:s', time() - 60));
}

// Control antes de abrir la pasarela, solo en los enlaces nuevos (lrp-…).
// Los enlaces actuales de Ibérica no pasan por aquí.
add_action('init', static function () {
    $uri = $_SERVER['REQUEST_URI'] ?? '';
    $token = token_from_path($uri);
    if ($token === null) { return; }
    if (wp_parse_url($uri, PHP_URL_QUERY) !== null) {
        nocache_headers();
        wp_die('Abre el enlace de pago tal como te lo enviaron.', 'Enlace de pago', ['response' => 400]);
    }
    $id = link_id_by_token($token);
    if (!$id) { return; } // no es nuestro: lo decide Codection
    $estado = link_status($id);
    if ($estado['code'] === 'pendiente') { return; }
    nocache_headers();
    $msg = [
        'pagado'   => 'Este enlace ya está pagado. Gracias.',
        'en_curso' => 'Hay un pago en curso con este enlace. Si no lo has completado, inténtalo de nuevo en unos minutos.',
        'anulado'  => 'Este enlace ya no está disponible. Pide uno nuevo a quien te lo envió.',
        'caducado' => 'Este enlace ha caducado. Pide uno nuevo a quien te lo envió.',
    ][$estado['code']] ?? 'Este enlace no está disponible.';
    wp_die(esc_html($msg), 'Enlace de pago · Ibérica Seguridad', ['response' => 410]);
}, 0);

add_action('wp_loaded', static function () {
    $config = settings();
    if (!$config || !class_exists('RLG_Link', false) || !post_type_exists('redsys_link')) { return; }
    $vendor = new \RLG_Link();
    add_filter('iberica_rambla_config', static function () use ($config) { return $config; });
    add_filter('iberica_rambla_issue_payment_link', static function ($ignored, array $request) use ($vendor, $config) {
        return issue_codection_link($vendor, $request, $config);
    }, 10, 2);
}, 20);
