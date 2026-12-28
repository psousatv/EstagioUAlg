<?php
declare(strict_types=1);

/**
 * Ligação PDO exclusiva dos módulos administrativos.
 * Carregar após adminAuth.php. A configuração fica fora da raiz Web.
 * O conector operacional mysqlConnect.php não é utilizado.
 */
if (!defined('COMPRAS_ADMIN_ENTRY') || COMPRAS_ADMIN_ENTRY !== true) {
    http_response_code(404);
    exit;
}

$mysqlConn = (static function (): PDO {
    $path = '/etc/compras-admin/mysql.json';
    $raw = @file_get_contents($path, false, null, 0, 16385);
    if ($raw === false || strlen($raw) > 16384) {
        throw new RuntimeException('Configuração MySQL administrativa inacessível.');
    }
    try {
        $config = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
    } catch (JsonException $e) {
        throw new RuntimeException('Configuração MySQL administrativa inválida.');
    }
    if (!is_array($config)
        || !isset($config['host'], $config['port'], $config['database'], $config['user'], $config['password'])
        || !is_string($config['host'])
        || !preg_match('/^[A-Za-z0-9._-]+$/D', $config['host'])
        || !is_int($config['port'])
        || $config['port'] < 1 || $config['port'] > 65535
        || $config['database'] !== 'compras'
        || !is_string($config['user'])
        || !preg_match('/^[A-Za-z0-9_.-]+$/D', $config['user'])
        || strtolower($config['user']) === 'root'
        || !is_string($config['password'])
        || $config['password'] === '') {
        throw new RuntimeException('Configuração MySQL administrativa incompleta ou inválida.');
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        $config['host'], $config['port'], $config['database']
    );

    return new PDO($dsn, $config['user'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
        PDO::ATTR_PERSISTENT => false,
        PDO::ATTR_TIMEOUT => 5,
    ]);
})();
