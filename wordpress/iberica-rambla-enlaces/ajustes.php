<?php
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

// Ajustes → Enlaces La Rambla. Sustituye a las constantes de wp-config.php
// (si alguna está definida en wp-config.php, manda la constante).

const OPTION = 'iberica_rambla_ajustes';
const TESTED_VERSION = '1.5.2';

function stored(): array {
    $o = get_option(OPTION, []);
    $o = is_array($o) ? $o : [];
    return [
        'activo' => !empty($o['activo']),
        'perfil' => max(0, (int) ($o['perfil'] ?? 1)),
        'bizum'  => !empty($o['bizum']),
        'correo' => (string) ($o['correo'] ?? ''),
    ];
}

/** Valor efectivo: constante de wp-config.php si existe; si no, el ajuste guardado. */
function setting(string $key) {
    $const = ['activo' => 'IBERICA_RAMBLA_CODECTION_ENABLED', 'perfil' => 'IBERICA_RAMBLA_CODECTION_PROFILE',
              'bizum' => 'IBERICA_RAMBLA_BIZUM_ENABLED', 'correo' => 'IBERICA_RAMBLA_CORREO_OFICINA'][$key];
    if (defined($const)) {
        $v = constant($const);
        if ($key === 'perfil') { return (int) $v; }
        if ($key === 'correo') { return (string) $v; }
        return $v === true;
    }
    return stored()[$key];
}

function locked(string $key): bool {
    return defined(['activo' => 'IBERICA_RAMBLA_CODECTION_ENABLED', 'perfil' => 'IBERICA_RAMBLA_CODECTION_PROFILE',
                    'bizum' => 'IBERICA_RAMBLA_BIZUM_ENABLED', 'correo' => 'IBERICA_RAMBLA_CORREO_OFICINA'][$key]);
}

function expected_version(): string {
    return defined('IBERICA_RAMBLA_CODECTION_VERSION') ? (string) IBERICA_RAMBLA_CODECTION_VERSION : TESTED_VERSION;
}

function codection_version(): string {
    $file = WP_PLUGIN_DIR . '/redsys-link-generator/redsys-link-generator.php';
    if (!is_readable($file)) { return ''; }
    return (string) (get_file_data($file, ['version' => 'Version'])['version'] ?? '');
}

/** Motivos por los que no se pueden generar enlaces (vacío = todo listo). */
function blockers(): array {
    $out = [];
    if (!setting('activo')) { $out[] = 'La generación de enlaces está apagada.'; }
    if (setting('perfil') < 1) { $out[] = 'Falta el número de perfil de Codection.'; }
    $v = codection_version();
    if ($v === '') { $out[] = 'No se encuentra el plugin RedSys Link Generator de Codection.'; }
    elseif ($v !== expected_version()) { $out[] = sprintf('Codection está en la versión %s y el módulo solo está probado con la %s. Hay que revisarlo antes de usarlo.', $v, expected_version()); }
    elseif (!class_exists('RLG_Link', false) || !post_type_exists('redsys_link')) { $out[] = 'El plugin de Codection no está activo.'; }
    return $out;
}

add_action('admin_menu', static function () {
    add_options_page('Enlaces La Rambla', 'Enlaces La Rambla', 'manage_options', 'iberica-rambla-ajustes', __NAMESPACE__ . '\\settings_page');
});

function settings_page(): void {
    if (!current_user_can('manage_options')) { return; }
    $s = stored();
    $lock = static function (string $k): string { return locked($k) ? ' disabled' : ''; };
    $note = static function (string $k): string { return locked($k) ? ' <em>(fijado en wp-config.php)</em>' : ''; };
    echo '<div class="wrap"><h1>Enlaces de pago de La Rambla</h1>';
    if (isset($_GET['guardado'])) { echo '<div class="notice notice-success"><p>Ajustes guardados.</p></div>'; }
    $b = blockers();
    if ($b) {
        echo '<div class="notice notice-warning inline"><p><b>La Rambla no puede generar enlaces ahora.</b></p><ul style="list-style:disc;margin-left:2em">';
        foreach ($b as $m) { echo '<li>' . esc_html($m) . '</li>'; }
        echo '</ul></div>';
    } else {
        echo '<div class="notice notice-success inline"><p><b>Activado:</b> La Rambla puede generar enlaces en <a href="' . esc_url(portal_url()) . '">' . esc_html(portal_url()) . '</a>.</p></div>';
    }
    ?>
    <form method="post" action="<?php echo esc_url(admin_url('admin-post.php')); ?>">
      <input type="hidden" name="action" value="iberica_rambla_ajustes"><?php wp_nonce_field('iberica_rambla_ajustes'); ?>
      <table class="form-table" role="presentation">
        <tr><th scope="row">Generación de enlaces</th><td><label><input type="checkbox" name="activo" value="1"<?php checked(setting('activo')); echo $lock('activo'); ?>> Permitir que La Rambla genere enlaces</label><?php echo $note('activo'); ?>
          <p class="description">Si lo apagas, el portal deja de generar enlaces al momento. Los enlaces ya enviados siguen funcionando hasta que caduquen o los anules en Herramientas → Cobros La Rambla.</p></td></tr>
        <tr><th scope="row"><label for="perfil">Perfil de Codection</label></th><td><input id="perfil" name="perfil" type="number" min="1" step="1" class="small-text" value="<?php echo (int) setting('perfil'); ?>"<?php echo $lock('perfil'); ?>><?php echo $note('perfil'); ?>
          <p class="description">Número del perfil del TPV que usa el plugin de pago (normalmente 1).</p></td></tr>
        <tr><th scope="row">Bizum</th><td><label><input type="checkbox" name="bizum" value="1"<?php checked(setting('bizum')); echo $lock('bizum'); ?>> Ofrecer Bizum además de tarjeta</label><?php echo $note('bizum'); ?></td></tr>
        <tr><th scope="row"><label for="correo">Correo del resumen diario</label></th><td><input id="correo" name="correo" type="email" class="regular-text" value="<?php echo esc_attr(setting('correo')); ?>" placeholder="<?php echo esc_attr(office_email()); ?>"<?php echo $lock('correo'); ?>><?php echo $note('correo'); ?>
          <p class="description">Vacío: el correo de administración del plugin de pago o, si no hay, el de la web. Se envía a las 8:00 si hubo enlaces en las últimas 24 horas.</p></td></tr>
        <tr><th scope="row">Codection</th><td>Versión instalada: <b><?php echo esc_html(codection_version() ?: '—'); ?></b> · probada: <?php echo esc_html(expected_version()); ?></td></tr>
      </table>
      <p class="submit"><button class="button button-primary">Guardar</button></p>
    </form></div>
    <?php
}

add_action('admin_post_iberica_rambla_ajustes', static function () {
    if (!current_user_can('manage_options') || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { wp_die('Acceso reservado a Oficina.', '', ['response' => 403]); }
    check_admin_referer('iberica_rambla_ajustes');
    $correo = sanitize_email(wp_unslash((string) ($_POST['correo'] ?? '')));
    update_option(OPTION, [
        'activo' => !empty($_POST['activo']),
        'perfil' => max(1, (int) ($_POST['perfil'] ?? 1)),
        'bizum'  => !empty($_POST['bizum']),
        'correo' => is_email($correo) ? $correo : '',
    ], false);
    wp_safe_redirect(admin_url('options-general.php?page=iberica-rambla-ajustes&guardado=1')); exit;
});
