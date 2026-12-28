<?php
declare(strict_types=1);
// Este ficheiro só pode ser carregado pelos pontos de entrada da administração.
if (!defined('COMPRAS_ADMIN_ENTRY')) {
    http_response_code(404);
    exit;
}
const ADMIN_BASE = '/compras/admin/';
const ADMIN_CSS = ADMIN_BASE . 'assets/css/admin.css?v=1.5';
const ADMIN_CONSULTA = '/compras/index.html';

// Autenticação própria, separada do MySQL. Não depende da política HTTP Basic.
ini_set('display_errors', '0');
header('Content-Type: text/html; charset=UTF-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header("Content-Security-Policy: default-src 'self'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
if (!in_array(strtolower((string)($_SERVER['HTTPS'] ?? '')), ['on','1'], true)) {
    http_response_code(403);
    exit('Acesso reservado. Utilize a ligação HTTPS.');
}

const ADMIN_USER = 'psousa';
const ADMIN_CRED = '/etc/apache2/compras-matriz-admin.htpasswd';
const ADMIN_LIMIT = '/var/lib/compras-matriz-admin/limite.json';
const ADMIN_IDLE = 900;
const ADMIN_ABSOLUTE = 28800;
const ADMIN_WINDOW = 900;
const ADMIN_MAX_TRIES = 5;

function authUnavailable(): void {
    http_response_code(503);
    exit('Autenticação indisponível. Contacte o administrador.');
}
function authHash(): string {
    // Ler exclusivamente o hash bcrypt já criado por htpasswd -B.
    $raw = @file_get_contents(ADMIN_CRED, false, null, 0, 4097);
    if ($raw === false || strlen($raw) > 4096) {
        error_log('[Compras admin auth] Ficheiro de credenciais inacessível.');
        authUnavailable();
    }
    $hashes = [];
    foreach (preg_split('/\r?\n/', $raw) as $line) {
        if (strpos($line, ADMIN_USER . ':') === 0) {
            $hashes[] = substr($line, strlen(ADMIN_USER) + 1);
        }
    }
    if (count($hashes) !== 1 || !preg_match('~^\$2[aby]\$(?:0[4-9]|1[0-6])\$[./A-Za-z0-9]{53}$~D', $hashes[0])) {
        error_log('[Compras admin auth] Credencial bcrypt inexistente ou inválida.');
        authUnavailable();
    }
    return $hashes[0];
}
function authPersist($fp, array $state): void {
    $data = json_encode($state, JSON_THROW_ON_ERROR);
    if (!rewind($fp) || !ftruncate($fp, 0) || fwrite($fp, $data) !== strlen($data) || !fflush($fp)) {
        throw new RuntimeException('Estado de tentativas indisponível.');
    }
}
// Contador único, persistente e partilhado entre sessões/IPs. Bloqueio exclusivo
// durante a verificação evita tentativas paralelas. Nunca é reiniciado pelo browser.
function authAttempt(string $username, string $password, string $hash): array {
    $fp = @fopen(ADMIN_LIMIT, 'r+');
    if ($fp === false) throw new RuntimeException('Ficheiro de tentativas inacessível.');
    try {
        if (!flock($fp, LOCK_EX)) throw new RuntimeException('Bloqueio indisponível.');
        $raw = stream_get_contents($fp, 1024);
        $state = json_decode($raw === false ? '' : $raw, true, 8, JSON_THROW_ON_ERROR);
        if (!is_array($state) || !isset($state['start'], $state['count']) ||
            !is_int($state['start']) || !is_int($state['count']) ||
            $state['start'] < 0 || $state['count'] < 0 || $state['count'] > ADMIN_MAX_TRIES) {
            throw new RuntimeException('Estado de tentativas inválido.');
        }
        $now = time();
        if ($state['start'] > $now) throw new RuntimeException('Relógio inconsistente.');
        if ($now - $state['start'] >= ADMIN_WINDOW) $state = ['start'=>$now, 'count'=>0];
        if ($state['count'] >= ADMIN_MAX_TRIES) {
            return [false, max(1, ADMIN_WINDOW - ($now - $state['start']))];
        }
        // Registar antes de verificar; falha de escrita impede a autenticação.
        $state['count']++;
        authPersist($fp, $state);
        $validInput = strlen($password) >= 1 && strlen($password) <= 72 && strpos($password, "\0") === false;
        $matches = password_verify($validInput ? $password : 'entrada-invalida', $hash);
        if ($validInput && $matches && hash_equals(ADMIN_USER, $username)) {
            authPersist($fp, ['start'=>$now, 'count'=>0]);
            return [true, 0];
        }
        return [false, $state['count'] >= ADMIN_MAX_TRIES ? max(1, ADMIN_WINDOW - ($now - $state['start'])) : 0];
    } finally {
        fclose($fp);
    }
}
function authEscape(string $s): string {
    return htmlspecialchars($s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function authLoginForm(string $message = '', int $status = 200): void {
    http_response_code($status);
    ?>
<!doctype html>
<html lang="pt-PT">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Autenticação · Compras</title><link rel="stylesheet" href="<?=ADMIN_CSS?>"></head>
<body>
<header><div>Compras <span> / Administração</span></div></header>
<main class="login-main">
<section class="panel login-panel">
<h1>Administração Compras</h1>
<p class="muted">Introduza as credenciais de administração.</p>
<?php if ($message !== ''): ?><p class="notice danger" role="alert"><?=authEscape($message)?></p><?php endif; ?>
<form method="post" action="<?=ADMIN_BASE?>indexAdmin.php" class="login-form">
<input type="hidden" name="auth_action" value="login">
<input type="hidden" name="csrf" value="<?=authEscape($_SESSION['admin_csrf'])?>">
<div><label for="username">Utilizador</label><input id="username" name="username" type="text" autocomplete="username" maxlength="64" required></div>
<div><label for="password">Palavra-passe</label><input id="password" name="password" type="password" autocomplete="current-password" maxlength="72" required></div>
<div class="login-actions">
    <button type="submit" class="primary">Iniciar sessão</button>
    <a class="login-cancel" href="<?=ADMIN_CONSULTA?>">Cancelar</a>
</div>
</form>
</section>
</main></body></html>
<?php
    exit;
}
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET','POST'], true)) {
    header('Allow: GET, POST');
    http_response_code(405);
    exit('Método inválido.');
}
session_name('COMPRAS_ADMIN_PORTAL_V1');
if (!session_start([
    'use_strict_mode'=>1, 'use_only_cookies'=>1, 'use_trans_sid'=>0,
    'cookie_lifetime'=>0, 'cookie_secure'=>true, 'cookie_httponly'=>true, 'cookie_samesite'=>'Strict',
    'cookie_path'=>ADMIN_BASE
])) authUnavailable();
$hash = authHash();
$fingerprint = hash('sha256', $hash);
$now = time();
$auth = $_SESSION['admin_auth'] ?? null;
$authenticated = is_array($auth) &&
    ($auth['user'] ?? null) === ADMIN_USER &&
    is_string($auth['fingerprint'] ?? null) &&
    hash_equals($fingerprint, $auth['fingerprint']) &&
    is_int($auth['since'] ?? null) && is_int($auth['last'] ?? null) &&
    $auth['since'] <= $auth['last'] && $auth['last'] <= $now &&
    $now - $auth['since'] < ADMIN_ABSOLUTE &&
    $now - $auth['last'] < ADMIN_IDLE;
$expired = !$authenticated && $auth !== null;
if ($expired) {
    $_SESSION = [];
    if (!session_regenerate_id(true)) authUnavailable();
}
if (!isset($_SESSION['admin_csrf']) || !is_string($_SESSION['admin_csrf'])) {
    $_SESSION['admin_csrf'] = bin2hex(random_bytes(32));
}
$action = $_POST['auth_action'] ?? null;
$adminHome = defined('COMPRAS_ADMIN_HOME') && COMPRAS_ADMIN_HOME === true;
if ($method === 'POST' && !$adminHome && ($action !== null || !$authenticated)) {
    http_response_code(403);
    exit('Pedido não autorizado. Reabra a administração.');
}
if ($method === 'POST' && ($action !== null || !$authenticated)) {
    $csrf = $_POST['csrf'] ?? null;
    if (!is_string($csrf) || !hash_equals($_SESSION['admin_csrf'], $csrf)) {
        http_response_code(403);
        exit('Pedido não autorizado. Reabra a página.');
    }
    if ($action === 'logout' && $authenticated) {
        $_SESSION = [];
        if (!session_regenerate_id(true)) authUnavailable();
        header('Location: ' . ADMIN_CONSULTA, true, 303);
        exit;
    }
    if ($action !== 'login' || $authenticated) {
        http_response_code(403);
        exit('Pedido não autorizado. Reabra a página.');
    }
    $username = $_POST['username'] ?? '';
    $password = $_POST['password'] ?? '';
    try {
        [$success,$retry] = authAttempt(is_string($username)?$username:'', is_string($password)?$password:'', $hash);
    } catch (Throwable $e) {
        error_log('[Compras admin auth] Contador de tentativas indisponível.');
        authUnavailable();
    }
    if (!$success) {
        error_log('[Compras admin auth] Tentativa de autenticação recusada.');
        if ($retry > 0) {
            header('Retry-After: ' . $retry);
            authLoginForm('Demasiadas tentativas. Aguarde e volte a tentar.', 429);
        }
        authLoginForm('Credenciais inválidas.', 403);
    }
    // A sessão antiga não recebe a identidade autenticada.
    $_SESSION = [];
    if (!session_regenerate_id(true)) authUnavailable();
    $_SESSION['admin_auth'] = ['user'=>ADMIN_USER,'fingerprint'=>$fingerprint,'since'=>$now,'last'=>$now];
    $_SESSION['admin_csrf'] = bin2hex(random_bytes(32));
    error_log('[Compras admin auth] Sessão iniciada para ' . ADMIN_USER . '.');
    header('Location: ' . ADMIN_BASE . 'indexAdmin.php', true, 303);
    exit;
}
if (!$authenticated) {
    if (!$adminHome) {
        header('Location: ' . ADMIN_BASE . 'indexAdmin.php', true, 303);
        exit;
    }
    authLoginForm($expired ? 'A sessão terminou. Volte a autenticar-se.' : '');
}
$_SESSION['admin_auth']['last'] = $now;
// A partir daqui, e só aqui, o ponto de entrada tem sessão autorizada.
// Cabeçalho comum para todos os módulos administrativos.
function adminCabecalho(string $secao = ''): void {
    ?>
<header class="admin-header">
    <div><a class="admin-home" href="<?=ADMIN_BASE?>indexAdmin.php">Compras / Administração</a><?php if ($secao !== ''): ?><span> / <?=authEscape($secao)?></span><?php endif; ?></div>
    <div class="user-area"><span class="user">Paulo Sousa</span>
        <a class="logout consulta-link" href="<?=ADMIN_CONSULTA?>">Voltar à consulta</a>
        <form method="post" action="<?=ADMIN_BASE?>indexAdmin.php" class="logout-form">
            <input type="hidden" name="auth_action" value="logout">
            <input type="hidden" name="csrf" value="<?=authEscape($_SESSION['admin_csrf'])?>">
            <button type="submit" class="logout">Terminar sessão</button>
        </form>
    </div>
</header>
<?php
}


