<?php
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

// Enlace con el plugin de Codection (RedSys Link Generator). No se modifica el
// plugin: se usan sus funciones para crear el enlace guardado y se pone un
// control propio antes de que abra la pasarela.

const TOKEN_PREFIX = 'lrp-';

function settings(): array {
    // Solo se activa si está encendido (Ajustes → Enlaces La Rambla o wp-config.php)
    // y con la versión de Codection que se ha probado.
    if (blockers_before_load()) { return []; }
    return [
        'profile' => (int) setting('perfil'),
        'limit'   => defined('IBERICA_RAMBLA_MAX_CENTS') ? max(0, (int) IBERICA_RAMBLA_MAX_CENTS) : 0, // 0 = sin tope
        'bizum'   => (bool) setting('bizum'),
        'hours'   => defined('IBERICA_RAMBLA_CADUCIDAD_HORAS') ? max(1, (int) IBERICA_RAMBLA_CADUCIDAD_HORAS) : 48,
    ];
}

function blockers_before_load(): bool {
    return !setting('activo') || setting('perfil') < 1 || codection_version() === '' || codection_version() !== expected_version();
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

/** Visita automática para hacer la vista previa del enlace (no es el cliente). */
function is_preview_request(string $ua, string $method): bool {
    if (in_array(strtoupper($method), ['HEAD', 'OPTIONS'], true)) { return true; }
    if (trim($ua) === '') { return true; }
    return (bool) preg_match('/whatsapp|facebookexternalhit|facebot|meta-externalagent|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|googlebot|bingbot|applebot|bot\b|crawler|spider|preview|curl|wget|python-requests|go-http-client/i', $ua);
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
    // Que WP Super Cache (u otra caché) no guarde la pasarela de este enlace:
    // si la guardara, seguiría abriéndose después de pagado o anulado.
    if (!defined('DONOTCACHEPAGE')) { define('DONOTCACHEPAGE', true); }
    // WhatsApp, Telegram, etc. visitan el enlace para hacer la vista previa. Si llegaran
    // a Codection, este abriría un pago y el cliente vería «pago en curso» (visto en la web
    // el 22/12/2026 con LR-PRUEBA-7). A esas visitas se les da una página neutra.
    if (is_preview_request($_SERVER['HTTP_USER_AGENT'] ?? '', $_SERVER['REQUEST_METHOD'] ?? 'GET')) {
        nocache_headers();
        status_header(200);
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Enlace de pago · Ibérica Seguridad</title>'
           . '<meta property="og:title" content="Enlace de pago · Ibérica Seguridad">'
           . '<meta property="og:description" content="Pago seguro con tarjeta o Bizum."><meta name="robots" content="noindex"></head>'
           . '<body><p>Enlace de pago de Ibérica Seguridad.</p></body></html>';
        exit;
    }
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
