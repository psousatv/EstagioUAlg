<?php
declare(strict_types=1);

/**
 * Compras — ligação MySQL de produção.
 * Ordem por omissão: localhost -> mdb1.
 * Nunca muda para o outro servidor por erro de autenticação ou de esquema.
 */

// Impede a ligação quando o conector é aberto diretamente pelo navegador.
if (PHP_SAPI !== 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    http_response_code(404);
    exit;
}

[$mysqlConn, $mysqlHost] = (static function (): array {
    $mysqlUser = 'tv';
    $mysqlDatabase = 'compras';
    $mysqlPort = 3306;

    // Configuração local não versionada, fora da raiz Web.
    $path = getenv('COMPRAS_MYSQL_CONFIG');
    if ($path === false || $path === '') {
        $path = PHP_OS_FAMILY === 'Windows'
            ? (getenv('ProgramData') ?: 'C:/ProgramData') . '/Compras/mysql.json'
            : '/etc/compras/mysql.json';
    }

    $raw = @file_get_contents($path, false, null, 0, 16385);
    if ($raw === false || strlen($raw) > 16384) {
        error_log('[MySQL] Configuração de produção inacessível.');
        throw new RuntimeException('Configuração da ligação MySQL indisponível.');
    }
    try {
        $config = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        error_log('[MySQL] Configuração de produção inválida.');
        throw new RuntimeException('Configuração da ligação MySQL inválida.');
    }
    if (!is_array($config) || !isset($config['password'])
        || !is_string($config['password']) || $config['password'] === '') {
        throw new RuntimeException('Credenciais MySQL de produção não configuradas.');
    }

    // Permite fixar um servidor por instalação para não confundir bases de dados.
    $hosts = $config['hosts'] ?? ['localhost', 'mdb1'];
    if (!is_array($hosts) || !in_array($hosts, [
        ['localhost', 'mdb1'], ['localhost'], ['mdb1']
    ], true)) {
        throw new RuntimeException('Ordem de servidores MySQL inválida.');
    }

    foreach ($hosts as $host) {
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            $host, $mysqlPort, $mysqlDatabase
        );
        try {
            $pdo = new PDO($dsn, $mysqlUser, $config['password'], [
                PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
                // Preservar compatibilidade com módulos antigos que usam índices numéricos.
                PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_BOTH,
                PDO::ATTR_PERSISTENT => false,
                PDO::ATTR_TIMEOUT => 3,
            ]);
            return [$pdo, $host];
        } catch (PDOException $e) {
            $code = (int)($e->errorInfo[1] ?? $e->getCode());
            error_log(sprintf('[MySQL] Falha de ligação a %s (código %d).', $host, $code));
            // Apenas indisponibilidade da ligação; não disfarça erros de credenciais.
            if (!in_array($code, [2002, 2003], true)) {
                throw new RuntimeException('Não foi possível estabelecer ligação ao MySQL.');
            }
        }
    }

    throw new RuntimeException('Nenhum servidor MySQL configurado está acessível.');
})();

// Compatibilidade com as variáveis não confidenciais do conector antigo.
$mysqlDatabase = 'compras';
$myHost = $mysqlHost;
$myDatabase = $mysqlDatabase;
$pgDatabase = 'cadastro';
