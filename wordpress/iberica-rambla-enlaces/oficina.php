<?php
namespace Iberica\RamblaPago;

if (!defined('ABSPATH')) { exit; }

// Oficina: listado de enlaces de La Rambla, anulación y resumen diario por correo.

function office_email(): string {
    if (defined('IBERICA_RAMBLA_CORREO_OFICINA') && is_email(IBERICA_RAMBLA_CORREO_OFICINA)) { return IBERICA_RAMBLA_CORREO_OFICINA; }
    $o = get_option('rlg_options');
    return (is_array($o) && !empty($o['correo_administrador']) && is_email($o['correo_administrador'])) ? $o['correo_administrador'] : get_option('admin_email');
}

function actor_name(int $id): string { $u = $id ? get_userdata($id) : null; return $u ? $u->display_name : '—'; }

function fecha(int $ts): string { return $ts ? wp_date('d/m H:i', $ts) : '—'; }

add_action('admin_menu', static function () {
    add_management_page('Cobros La Rambla', 'Cobros La Rambla', 'manage_options', 'iberica-rambla', static function () {
        if (!current_user_can('manage_options')) { return; }
        $days = 30;
        $rows = links_since(time() - $days * DAY_IN_SECONDS);
        echo '<div class="wrap"><h1>Enlaces de pago de La Rambla</h1>';
        if (isset($_GET['anulado'])) { echo '<div class="notice notice-success"><p>Enlace anulado.</p></div>'; }
        if (isset($_GET['error'])) { echo '<div class="notice notice-error"><p>' . esc_html(wp_unslash($_GET['error'])) . '</p></div>'; }
        echo '<p>Últimos ' . $days . ' días. Comprueba el cobro real en el listado de pagos del plugin o en el TPV antes de facturar.</p>';
        echo '<table class="widefat striped"><thead><tr><th>Creado</th><th>Referencia</th><th>Importe</th><th>Método</th><th>Estado</th><th>Quién</th><th></th></tr></thead><tbody>';
        if (!$rows) { echo '<tr><td colspan="7">Todavía no hay enlaces.</td></tr>'; }
        foreach ($rows as $r) {
            echo '<tr><td>' . esc_html(fecha($r['at'])) . '</td><td>' . esc_html($r['ref']) . '</td><td>' . esc_html(euros($r['amount'])) . '</td><td>' . esc_html($r['method']) . '</td><td><b>' . esc_html($r['status']['label']) . '</b></td><td>' . esc_html(actor_name($r['actor'])) . '</td><td>';
            if ($r['status']['code'] === 'pendiente') {
                echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:flex;gap:4px">';
                wp_nonce_field('iberica_rambla_anular_oficina');
                echo '<input type="hidden" name="action" value="iberica_rambla_anular_oficina"><input type="hidden" name="link" value="' . (int) $r['id'] . '"><input name="why" placeholder="Motivo" required maxlength="120"><button class="button">Anular</button></form>';
            }
            echo '</td></tr>';
        }
        echo '</tbody></table></div>';
    });
});

add_action('admin_post_iberica_rambla_anular_oficina', static function () {
    if (!current_user_can('manage_options') || ($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { wp_die('Acceso reservado a Oficina.', '', ['response' => 403]); }
    check_admin_referer('iberica_rambla_anular_oficina');
    $r = annul((int) ($_POST['link'] ?? 0), get_current_user_id(), sanitize_text_field(wp_unslash((string) ($_POST['why'] ?? ''))));
    $arg = $r['ok'] ? ['anulado' => 1] : ['error' => rawurlencode($r['error'])];
    wp_safe_redirect(add_query_arg($arg, admin_url('tools.php?page=iberica-rambla'))); exit;
});

// Resumen diario a Oficina (por defecto a las 8:00 hora de la web).
function schedule_summary(): void {
    if (wp_next_scheduled('iberica_rambla_resumen')) { return; }
    $next = new \DateTimeImmutable('tomorrow 08:00', wp_timezone());
    wp_schedule_event($next->getTimestamp(), 'daily', 'iberica_rambla_resumen');
}
add_action('init', __NAMESPACE__ . '\\schedule_summary');

function summary_text(int $since): ?string {
    $rows = links_since($since);
    if (!$rows) { return null; }
    $lines = ['Enlaces de pago generados por La Rambla desde ' . wp_date('d/m/Y H:i', $since) . ':', ''];
    $total = 0.0;
    foreach (array_reverse($rows) as $r) {
        $lines[] = sprintf('- %s · %s · %s · %s · %s', fecha($r['at']), $r['ref'], euros($r['amount']), $r['method'], $r['status']['label']);
        if ($r['status']['code'] === 'pagado') { $total += (float) $r['amount']; }
    }
    $lines[] = '';
    $lines[] = 'Cobrado con estos enlaces: ' . euros((string) $total) . '.';
    $lines[] = 'Revisa cada importe con su parte y su albarán. Detalle: ' . admin_url('tools.php?page=iberica-rambla');
    return implode("\n", $lines);
}

add_action('iberica_rambla_resumen', static function () {
    $text = summary_text(time() - DAY_IN_SECONDS);
    if ($text === null) { return; }
    wp_mail(office_email(), 'La Rambla · enlaces de pago de las últimas 24 horas', $text);
});
