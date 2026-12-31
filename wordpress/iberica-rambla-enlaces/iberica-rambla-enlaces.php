<?php
/**
 * Plugin Name: Ibérica · Enlaces de pago La Rambla
 * Description: Página privada para que La Rambla genere enlaces de tarjeta o Bizum con la pasarela existente. Módulo independiente: se puede desactivar sin afectar a los cobros habituales.
 * Version: 0.5.4
 * Requires PHP: 7.4
 */
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

const CAP = 'iberica_rambla_emitir_enlace';
const ROLE = 'iberica_rambla_cobros';
const ACTION = 'iberica_rambla_crear_enlace';
const ANULAR = 'iberica_rambla_anular';
const FORM = 'portal-pagos-rambla';
require_once __DIR__ . '/ajustes.php';
require_once __DIR__ . '/registro.php';
require_once __DIR__ . '/codection.php';
require_once __DIR__ . '/oficina.php';

register_activation_hook(__FILE__, static function () {
    add_role(ROLE, 'La Rambla: enlaces de pago', ['read' => true, CAP => true]);
    schedule_summary();
});
register_deactivation_hook(__FILE__, static function () {
    wp_clear_scheduled_hook('iberica_rambla_resumen');
});

function amount($raw): ?string {
    if (!is_string($raw) || !preg_match('/\A([0-9]{1,6})(?:[,.]([0-9]{1,2}))?\z/', trim($raw), $parts)) { return null; }
    $euros = (int) $parts[1];
    $cents = (int) str_pad($parts[2] ?? '', 2, '0', STR_PAD_RIGHT);
    return ($euros || $cents) ? sprintf('%d.%02d', $euros, $cents) : null;
}

function reference($raw): ?string {
    if (!is_string($raw)) { return null; }
    // Los espacios se cambian por guiones: «prueba 1» → «PRUEBA-1».
    $ref = preg_replace('/\s+/', '-', trim($raw));
    if (!preg_match('/\A[A-Za-z0-9][A-Za-z0-9\/-]{0,31}\z/', $ref)) { return null; }
    return strtoupper($ref);
}

/** Explica qué dato del formulario está mal (para no dejar a nadie adivinando). */
function invalid_reason(array $raw): string {
    if (!reference($raw['reference'])) { return 'La <b>referencia</b> solo puede llevar letras, números, guiones (-) y barras (/), hasta 32 caracteres. Ejemplo: 2412-ALM o PRUEBA1.'; }
    if (!amount($raw['amount'])) { return 'Revisa el <b>importe</b>: solo números, con coma o punto para los céntimos. Ejemplo: 125,50.'; }
    if (mobile($raw['phone']) === null) { return 'Revisa el <b>móvil</b>: 9 cifras (o con prefijo, como +34…). Si no lo tienes, déjalo vacío.'; }
    if (!isset(available_methods()[$raw['method']])) { return 'Elige el <b>método de pago</b>.'; }
    return 'El formulario ha caducado. Vuelve a rellenarlo.';
}

function mobile($raw): ?string {
    if (!is_string($raw) || !preg_match('/\A[+0-9(). -]{0,25}\z/', trim($raw))) { return null; }
    $digits = preg_replace('/[^0-9]/', '', $raw);
    if ($digits === '') { return ''; }
    if (strlen($digits) === 9) { $digits = '34' . $digits; }
    if (substr($digits, 0, 2) === '00') { $digits = substr($digits, 2); }
    return preg_match('/\A[1-9][0-9]{8,14}\z/', $digits) ? $digits : null;
}

function euros(string $a): string { return number_format((float) $a, 2, ',', '.') . ' €'; }

function portal_url(): string { return home_url('/' . FORM . '/'); }

function is_pay_link($url): bool {
    if (!is_string($url) || strlen($url) > 1024 || preg_match('/[\x00-\x20]/', $url)) { return false; }
    $parsed = wp_parse_url($url);
    $home = wp_parse_url(home_url('/'));
    return is_array($parsed) && ($parsed['scheme'] ?? '') === 'https' &&
        strcasecmp($home['host'] ?? '', $parsed['host'] ?? '') === 0 &&
        !isset($parsed['user']) && !isset($parsed['pass']) && !isset($parsed['port']) && !isset($parsed['fragment']) &&
        isset($parsed['path']) && $parsed['path'] !== '/' && !isset($parsed['query']) &&
        !preg_match('~(?:^|/)(?:wp-admin|wp-json|wp-login\\.php)(?:/|$)~i', $parsed['path']);
}

function config(): array { $c = apply_filters('iberica_rambla_config', []); return is_array($c) ? $c : []; }

function available_methods(): array {
    $c = config();
    if (!$c) { return []; }
    return $c['bizum'] ? ['card' => 'Tarjeta', 'bizum' => 'Bizum'] : ['card' => 'Tarjeta'];
}

function page_start(): void {
    nocache_headers();
    header('X-Robots-Tag: noindex, nofollow', true);
    header('Referrer-Policy: no-referrer', true);
    header('X-Frame-Options: DENY', true);
    header('Content-Type: text/html; charset=UTF-8', true);
    ?><!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Enlaces de pago · La Rambla</title>
    <style>body{font:17px/1.5 system-ui;background:#f3f5f3;color:#17221a;margin:0;padding:16px}main{max-width:31rem;margin:3vh auto;background:#fff;border-radius:20px;padding:24px;box-shadow:0 6px 24px #17221a18}h1{line-height:1.15;margin:.3em 0}label{display:block;font-weight:650;margin-top:14px}input,select{box-sizing:border-box;width:100%;font:inherit;padding:12px;border:1px solid #728178;border-radius:8px}input[type=checkbox]{width:auto;margin-right:8px}.check{font-weight:400;display:flex;align-items:flex-start}button,.button{display:inline-block;font:inherit;font-weight:650;margin-top:16px;padding:12px 16px;background:#166c29;color:#fff;border:0;border-radius:8px;text-decoration:none;cursor:pointer}.sec{background:#e9eee9;color:#17221a}.danger{background:#a3261b}.notice{padding:12px;background:#fff2d6;border-radius:8px}.ok{padding:12px;background:#e3f3e6;border-radius:8px}.big{font-size:2.2rem;font-weight:750;margin:.2em 0}.fine{color:#4b5950;font-size:15px}dl{display:grid;grid-template-columns:auto 1fr;gap:4px 12px}dt{color:#4b5950}dd{margin:0;font-weight:650}</style>
    <main><strong>IBÉRICA SEGURIDAD · LA RAMBLA</strong><?php
}
function page_end(): void { echo '</main></html>'; }

function hidden_fields(array $d): void {
    foreach (['reference', 'amount', 'method', 'phone', 'submission'] as $k) {
        echo '<input type="hidden" name="' . esc_attr($k) . '" value="' . esc_attr($d[$k] ?? '') . '">';
    }
}

/** Paso 1: formulario. */
function show_form(string $error = '', array $d = []): void {
    page_start();
    $methods = available_methods();
    echo '<h1>Generar enlace de pago</h1>';
    echo '<p class="fine">Solo para trabajos que <b>factura Ibérica</b>. Si el trabajo lo factura La Rambla o lo paga entero el seguro, no generes enlace.</p>';
    if ($error) { echo '<p class="notice" role="alert">' . wp_kses($error, ['b' => []]) . '</p>'; }
    if (!$methods) { echo '<p class="notice">La generación de enlaces aún no está activada.</p>'; page_end(); return; }
    ?>
    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
      <input type="hidden" name="action" value="<?php echo esc_attr(ACTION); ?>">
      <input type="hidden" name="paso" value="revisar">
      <input type="hidden" name="submission" value="<?php echo esc_attr($d['submission'] ?? wp_generate_uuid4()); ?>">
      <?php wp_nonce_field(ACTION); ?>
      <label for="ref">Referencia del trabajo</label><input id="ref" name="reference" maxlength="32" required value="<?php echo esc_attr($d['reference'] ?? ''); ?>">
      <label for="amount">Importe que paga el cliente (€)</label><input id="amount" name="amount" inputmode="decimal" maxlength="9" placeholder="125,50" required value="<?php echo esc_attr($d['amount'] ?? ''); ?>">
      <label for="method">Método de pago</label><select id="method" name="method"><?php foreach ($methods as $v => $l) { echo '<option value="' . esc_attr($v) . '"' . selected($d['method'] ?? '', $v, false) . '>' . esc_html($l) . '</option>'; } ?></select>
      <label for="phone">Móvil del cliente (opcional, para abrir WhatsApp)</label><input id="phone" name="phone" type="tel" maxlength="25" autocomplete="off" value="<?php echo esc_attr($d['phone'] ?? ''); ?>">
      <label class="check"><input type="checkbox" name="factura_iberica" value="1" required> Confirmo que este trabajo lo factura Ibérica y que el importe es lo que le falta por pagar al cliente.</label>
      <button>Revisar</button>
    </form>
    <p class="fine">Has entrado como <?php echo esc_html(wp_get_current_user()->display_name); ?> · <a href="<?php echo esc_url(logout_url()); ?>">Cerrar sesión</a></p>
    <?php
    page_end();
}

/** Paso 2: confirmar importe. */
function show_review(array $d): void {
    page_start();
    ?>
    <h1>Revisa antes de generar</h1>
    <p class="big"><?php echo esc_html(euros($d['amount'])); ?></p>
    <dl><dt>Referencia</dt><dd><?php echo esc_html($d['reference']); ?></dd>
        <dt>Método</dt><dd><?php echo esc_html(available_methods()[$d['method']]); ?></dd>
        <?php if ($d['phone']) { ?><dt>Móvil</dt><dd>+<?php echo esc_html($d['phone']); ?></dd><?php } ?></dl>
    <p class="fine">El enlace es de un solo pago y caduca en <?php echo (int) (config()['hours'] ?? 48); ?> horas.</p>
    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
      <input type="hidden" name="action" value="<?php echo esc_attr(ACTION); ?>"><input type="hidden" name="paso" value="emitir">
      <?php hidden_fields($d); wp_nonce_field(ACTION); ?>
      <button>Sí, generar enlace</button>
    </form>
    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
      <input type="hidden" name="action" value="<?php echo esc_attr(ACTION); ?>"><input type="hidden" name="paso" value="corregir">
      <?php hidden_fields($d); wp_nonce_field(ACTION); ?>
      <button class="sec">Corregir</button>
    </form>
    <?php
    page_end();
}

/** Paso 3: enlace listo. */
function whatsapp_url(string $phone, string $amount, string $link): string {
    if ($phone === '') { return ''; }
    return 'https://wa.me/' . $phone . '?text=' . rawurlencode("Hola, le escribimos de Ibérica Seguridad. Este es su enlace para pagar " . euros($amount) . " del servicio: " . $link);
}

function show_link(string $link, string $phone, array $d, bool $repeated): void {
    page_start();
    $share = whatsapp_url($phone, $d['amount'], $link);
    ?>
    <h1>Enlace preparado</h1>
    <p class="ok"><?php echo $repeated ? 'Ya existía este mismo enlace: te lo mostramos otra vez, no se ha creado otro.' : 'Enlace creado. Cópialo o abre WhatsApp para enviarlo.'; ?></p>
    <p class="big"><?php echo esc_html(euros($d['amount'])); ?></p>
    <label for="pago">Enlace de pago</label><input id="pago" readonly value="<?php echo esc_attr($link); ?>" onclick="this.select()">
    <button type="button" class="sec" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('pago').value).then(()=>{this.textContent='Copiado'})">Copiar enlace</button>
    <?php if ($share) { ?><a class="button" rel="noopener noreferrer" target="_blank" href="<?php echo esc_url($share); ?>">Abrir WhatsApp</a><?php } ?>
    <p><a href="<?php echo esc_url(portal_url()); ?>">Generar otro enlace</a></p>
    <?php
    page_end();
}

/** Referencia con enlace activo: ofrecer anular. */
function show_active(string $error, int $active, array $d): void {
    page_start();
    $s = link_summary($active);
    ?>
    <h1>Ya hay un enlace</h1>
    <p class="notice" role="alert"><?php echo esc_html($error); ?></p>
    <dl><dt>Referencia</dt><dd><?php echo esc_html($s['ref']); ?></dd><dt>Importe</dt><dd><?php echo esc_html(euros($s['amount'])); ?></dd>
        <dt>Método</dt><dd><?php echo esc_html($s['method']); ?></dd><dt>Estado</dt><dd><?php echo esc_html($s['status']['label']); ?></dd></dl>
    <?php if ($s['status']['code'] === 'pendiente') { ?>
    <?php if (is_pay_link($s['url'])) { $share = whatsapp_url($d['phone'] ?? '', $s['amount'], $s['url']); ?>
    <p class="ok">Si el importe y el método están bien, <b>reenvía este mismo enlace</b> al cliente:</p>
    <label for="pago">Enlace de pago</label><input id="pago" readonly value="<?php echo esc_attr($s['url']); ?>" onclick="this.select()">
    <button type="button" class="sec" onclick="navigator.clipboard&&navigator.clipboard.writeText(document.getElementById('pago').value).then(()=>{this.textContent='Copiado'})">Copiar enlace</button>
    <?php if ($share) { ?><a class="button" rel="noopener noreferrer" target="_blank" href="<?php echo esc_url($share); ?>">Abrir WhatsApp</a><?php } ?>
    <p class="fine">Si el importe o el método están mal, anúlalo y crea uno nuevo:</p>
    <?php } ?>
    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
      <input type="hidden" name="action" value="<?php echo esc_attr(ANULAR); ?>"><input type="hidden" name="link" value="<?php echo (int) $active; ?>">
      <?php hidden_fields($d); wp_nonce_field(ANULAR); ?>
      <label for="why">Motivo</label><input id="why" name="why" maxlength="120" required placeholder="Importe equivocado, el cliente prefiere Bizum…">
      <button class="danger">Anular el enlace anterior</button>
    </form>
    <p class="fine">Después de anularlo, el enlace anterior deja de funcionar aunque el cliente ya lo tenga.</p>
    <?php } ?>
    <p><a href="<?php echo esc_url(portal_url()); ?>">Volver</a></p>
    <?php
    page_end();
}

add_action('template_redirect', static function () {
    $path = rtrim((string) wp_parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
    if ($path !== rtrim((string) wp_parse_url(portal_url(), PHP_URL_PATH), '/')) { return; }
    nocache_headers();
    if (!defined('DONOTCACHEPAGE')) { define('DONOTCACHEPAGE', true); }
    // La web esconde wp-login.php (WPOR Login devuelve «#» como dirección de acceso),
    // así que el portal tiene su propio acceso. Las comprobaciones de seguridad de
    // WordPress y Wordfence se aplican igual, porque se entra con wp_signon().
    if (!is_user_logged_in()) {
        status_header(200);
        // Una sesión vieja guardada en el móvil (caducada o cerrada) no deja entrar
        // y descuadra el código del formulario: se borra antes de enseñar el acceso.
        if (!empty($_COOKIE[LOGGED_IN_COOKIE]) || !empty($_COOKIE[SECURE_AUTH_COOKIE]) || !empty($_COOKIE[AUTH_COOKIE])) { wp_clear_auth_cookie(); }
        if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['iberica_rambla_acceso'])) {
            $r = login_attempt(wp_unslash((string) ($_POST['log'] ?? '')), (string) wp_unslash($_POST['pwd'] ?? ''), (string) ($_POST['_wpnonce'] ?? ''));
            if ($r === '') { wp_safe_redirect(portal_url()); exit; }
            show_login($r); exit;
        }
        show_login(); exit;
    }
    if (isset($_GET['salir'])) {
        wp_logout(); // cerrar sesión siempre, aunque la página lleve horas abierta
        wp_safe_redirect(portal_url()); exit;
    }
    if (!current_user_can(CAP) && !current_user_can('manage_options')) { wp_die('No tienes acceso a esta página.', '', ['response' => 403]); }
    status_header(200);
    show_form(); exit;
}, 0);

/** Entrada al portal. Devuelve '' si ha entrado o el motivo si no. */
function login_attempt(string $login, string $password, string $nonce): string {
    // No se exige el código del formulario: si la página llevaba horas abierta
    // daba «La página ha caducado» y no dejaba entrar. Entrar sigue pasando por
    // wp_signon() (contraseña, Wordfence y bloqueo por intentos).
    unset($nonce);
    if (trim($login) === '' || $password === '') { return 'Escribe el usuario y la contraseña.'; }
    $user = wp_signon(['user_login' => trim($login), 'user_password' => $password, 'remember' => true], is_ssl());
    if (is_wp_error($user)) { return 'Usuario o contraseña incorrectos.'; }
    if (!user_can($user, CAP) && !user_can($user, 'manage_options')) {
        wp_logout();
        return 'Este usuario no tiene acceso a los enlaces de pago.';
    }
    wp_set_current_user($user->ID);
    return '';
}

function show_login(string $error = ''): void {
    page_start();
    echo '<h1>Acceso</h1><p class="fine">Enlaces de pago para trabajos que factura Ibérica.</p>';
    if ($error) { echo '<p class="notice" role="alert">' . esc_html($error) . '</p>'; }
    ?>
    <form method="post" action="<?php echo esc_url(portal_url()); ?>">
      <input type="hidden" name="iberica_rambla_acceso" value="1">
      <input type="hidden" name="_wpnonce" value="<?php echo esc_attr(wp_create_nonce('iberica_rambla_acceso')); ?>">
      <label for="log">Usuario</label><input id="log" name="log" autocomplete="username" autocapitalize="none" required>
      <label for="pwd">Contraseña</label><input id="pwd" name="pwd" type="password" autocomplete="current-password" required>
      <button>Entrar</button>
    </form>
    <p class="fine">¿Has olvidado la contraseña? Llama a Oficina en horario de mañana.</p>
    <?php
    page_end();
}

function logout_url(): string { return add_query_arg('salir', wp_create_nonce('iberica_rambla_salir'), portal_url()); }

function guard(string $nonce): array {
    if (!current_user_can(CAP) && !current_user_can('manage_options')) { wp_die('No tienes acceso a esta función.', '', ['response' => 403]); }
    if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { wp_die('Método no permitido.', '', ['response' => 405]); }
    $data = wp_unslash($_POST);
    $raw = ['reference' => (string) ($data['reference'] ?? ''), 'amount' => (string) ($data['amount'] ?? ''), 'method' => (string) ($data['method'] ?? ''), 'phone' => (string) ($data['phone'] ?? ''), 'submission' => (string) ($data['submission'] ?? '')];
    // Si el formulario llevaba mucho rato abierto, en vez del «El enlace que has
    // seguido ha caducado» de WordPress se vuelve al formulario con los datos puestos.
    // No se genera ni se anula nada sin un código válido.
    if (!wp_verify_nonce((string) ($data['_wpnonce'] ?? ''), $nonce)) {
        status_header(200);
        show_form('La página llevaba mucho rato abierta. Revisa los datos y vuelve a pulsar <b>Revisar</b>.', $raw); exit;
    }
    return ['raw' => $raw, 'data' => $data];
}

function validate(array $raw): ?array {
    $a = amount($raw['amount']); $r = reference($raw['reference']); $p = mobile($raw['phone']); $m = $raw['method'];
    if (!$a || !$r || $p === null || !isset(available_methods()[$m]) || !wp_is_uuid($raw['submission'], 4)) { return null; }
    return ['reference' => $r, 'amount' => $a, 'method' => $m, 'phone' => $p, 'submission' => $raw['submission']];
}

add_action('admin_post_' . ACTION, static function () {
    $in = guard(ACTION);
    $paso = $in['data']['paso'] ?? '';
    if ($paso === 'corregir') { show_form('', $in['raw']); exit; }
    $d = validate($in['raw']);
    if (!$d) { show_form(invalid_reason($in['raw']), $in['raw']); exit; }
    $limit = (int) (config()['limit'] ?? 0);
    if ($limit > 0 && (int) round((float) $d['amount'] * 100) > $limit) { show_form('El importe supera el límite configurado. Consulta con Oficina.', $in['raw']); exit; }
    if ($paso === 'revisar') {
        if (($in['data']['factura_iberica'] ?? '') !== '1') { show_form('Marca la casilla para confirmar que lo factura Ibérica.', $in['raw']); exit; }
        show_review($d); exit;
    }
    if ($paso !== 'emitir') { show_form(); exit; }
    $r = issue(['reference' => 'LR-' . $d['reference'], 'amount' => $d['amount'], 'method' => $d['method'], 'actor' => get_current_user_id()]);
    if (!$r['ok']) {
        if (!empty($r['active'])) { show_active($r['error'], (int) $r['active'], $d); exit; }
        show_form($r['error'], $in['raw']); exit;
    }
    show_link($r['link'], $d['phone'], $d, !empty($r['repeated'])); exit;
});

add_action('admin_post_' . ANULAR, static function () {
    $in = guard(ANULAR);
    $id = (int) ($in['data']['link'] ?? 0);
    $why = sanitize_text_field((string) ($in['data']['why'] ?? ''));
    $d = validate($in['raw']);
    if (!$id || $why === '' || !$d) { show_form('Indica el motivo para anular.', $in['raw']); exit; }
    // La Rambla solo puede anular enlaces de La Rambla con la misma referencia.
    if (get_post_meta($id, '_localizador', true) !== 'LR-' . $d['reference']) { wp_die('Enlace no válido.', '', ['response' => 400]); }
    $r = annul($id, get_current_user_id(), $why);
    if (!$r['ok']) { show_active($r['error'], $id, $d); exit; }
    show_form('Enlace anterior anulado. Revisa los datos y genera el nuevo.', $d); exit;
});
