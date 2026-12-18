<?php
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

// Ajustes → Cobros La Rambla: activar el módulo sin editar wp-config.php.
// Si una constante IBERICA_RAMBLA_* está definida en wp-config.php, manda ella
// y la casilla correspondiente aparece bloqueada.

const OPTION = 'iberica_rambla_ajustes';
const SETTINGS_PAGE = 'iberica-rambla-ajustes';
const TESTED_VERSION = '1.5.2';

function constants(): array {
    return [
        'activo' => 'IBERICA_RAMBLA_CODECTION_ENABLED',
        'perfil' => 'IBERICA_RAMBLA_CODECTION_PROFILE',
        'bizum'  => 'IBERICA_RAMBLA_BIZUM_ENABLED',
        'correo' => 'IBERICA_RAMBLA_CORREO_OFICINA',
    ];
}

function fixed_in_config(string $key): bool {
    $c = constants();
    return isset($c[$key]) && defined($c[$key]);
}

/** Valor de un ajuste: primero wp-config.php, si no, la página de ajustes. */
function setting(string $key) {
    if (fixed_in_config($key)) {
        $v = constant(constants()[$key]);
        if ($key === 'perfil') { return (int) $v; }
        if ($key === 'correo') { return is_string($v) ? $v : ''; }
        return $v === true;
    }
    $o = get_option(OPTION, []);
    $o = is_array($o) ? $o : [];
    if ($key === 'perfil') { return (int) ($o['perfil'] ?? 0); }
    if ($key === 'correo') { return (string) ($o['correo'] ?? ''); }
    return !empty($o[$key]);
}

function expected_codection_version(): string {
    return defined('IBERICA_RAMBLA_CODECTION_VERSION') ? (string) IBERICA_RAMBLA_CODECTION_VERSION : TESTED_VERSION;
}

/** Versión de Codection instalada, o '' si no está. */
function codection_version(): string {
    $file = WP_PLUGIN_DIR . '/redsys-link-generator/redsys-link-generator.php';
    if (!is_readable($file)) { return ''; }
    $v = get_file_data($file, ['version' => 'Version']);
    return (string) ($v['version'] ?? '');
}

function sanitize_settings($in): array {
    $in = is_array($in) ? $in : [];
    $correo = sanitize_email((string) ($in['correo'] ?? ''));
    return [
        'activo' => !empty($in['activo']),
        'perfil' => max(0, (int) ($in['perfil'] ?? 0)),
        'bizum'  => !empty($in['bizum']),
        'correo' => is_email($correo) ? $correo : '',
    ];
}

add_action('admin_init', static function () {
    register_setting('iberica_rambla', OPTION, [
        'type' => 'array',
        'sanitize_callback' => __NAMESPACE__ . '\\sanitize_settings',
        'default' => ['activo' => false, 'perfil' => 1, 'bizum' => false, 'correo' => ''],
        'show_in_rest' => false,
    ]);
});

add_action('admin_menu', static function () {
    add_options_page('Cobros La Rambla', 'Cobros La Rambla', 'manage_options', SETTINGS_PAGE, __NAMESPACE__ . '\\render_settings');
});

function render_settings(): void {
    if (!current_user_can('manage_options')) { return; }
    $installed = codection_version();
    $expected = expected_codection_version();
    $version_ok = $installed !== '' && $installed === $expected;
    $working = (bool) config();
    $locked = static function (string $key): string {
        return fixed_in_config($key) ? ' disabled' : '';
    };
    $note = static function (string $key): void {
        if (fixed_in_config($key)) { echo ' <em>(fijado en wp-config.php)</em>'; }
    };
    ?>
    <div class="wrap">
      <h1>Cobros La Rambla</h1>
      <div class="notice <?php echo $working ? 'notice-success' : 'notice-warning'; ?> inline"><p>
        <?php echo $working
            ? '<b>Activo.</b> El usuario de La Rambla puede generar enlaces en ' . esc_html(portal_url())
            : '<b>Desactivado.</b> La Rambla no puede generar enlaces. Los cobros habituales de la web no se ven afectados.'; ?>
      </p></div>
      <p>Plugin de pago Codection: <?php echo $installed === '' ? '<b>no encontrado</b>' : 'versión <b>' . esc_html($installed) . '</b>'; ?>
        (probada: <?php echo esc_html($expected); ?>)
        <?php echo $version_ok ? '✔' : '<b style="color:#a3261b">✘ El módulo no se activará hasta probar esta versión.</b>'; ?></p>
      <form method="post" action="options.php">
        <?php settings_fields('iberica_rambla'); ?>
        <table class="form-table" role="presentation">
          <tr><th scope="row">Generación de enlaces</th><td>
            <label><input type="checkbox" name="<?php echo esc_attr(OPTION); ?>[activo]" value="1"<?php checked(setting('activo')); echo $locked('activo'); ?>>
            Permitir que La Rambla genere enlaces de pago</label><?php $note('activo'); ?></td></tr>
          <tr><th scope="row"><label for="irp-perfil">Perfil de Codection</label></th><td>
            <input id="irp-perfil" type="number" min="1" step="1" class="small-text" name="<?php echo esc_attr(OPTION); ?>[perfil]" value="<?php echo (int) setting('perfil'); ?>"<?php echo $locked('perfil'); ?>><?php $note('perfil'); ?>
            <p class="description">El perfil del TPV que ya usan los enlaces de la web (normalmente 1).</p></td></tr>
          <tr><th scope="row">Bizum</th><td>
            <label><input type="checkbox" name="<?php echo esc_attr(OPTION); ?>[bizum]" value="1"<?php checked(setting('bizum')); echo $locked('bizum'); ?>>
            Ofrecer Bizum además de tarjeta</label><?php $note('bizum'); ?></td></tr>
          <tr><th scope="row"><label for="irp-correo">Correo de Oficina</label></th><td>
            <input id="irp-correo" type="email" class="regular-text" name="<?php echo esc_attr(OPTION); ?>[correo]" value="<?php echo esc_attr(setting('correo')); ?>"<?php echo $locked('correo'); ?>><?php $note('correo'); ?>
            <p class="description">Recibe el resumen diario a las 8:00. Si se deja vacío, se usa el correo del plugin de pago o el de la web.</p></td></tr>
        </table>
        <?php submit_button('Guardar'); ?>
      </form>
      <p><a href="<?php echo esc_url(admin_url('tools.php?page=iberica-rambla')); ?>">Ver los enlaces generados (Herramientas → Cobros La Rambla)</a></p>
    </div>
    <?php
}
