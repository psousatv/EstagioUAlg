<?php
declare(strict_types=1);

/** Ligação PDO PostgreSQL/PostGIS — independente da ligação MySQL. */
$pgHost     = getenv('PG_HOST') ?: 'mdb1';
$pgDatabase = getenv('PG_DATABASE') ?: 'cadastro';
$pgPort     = getenv('PG_PORT') ?: '5432';
$pgUser     = getenv('PG_USER') ?: 'tv';
$pgPassword = getenv('PG_PASSWORD') ?: 'taviraverde';
$pgSslMode  = getenv('PG_SSLMODE') ?: 'prefer';

try {
    if ($pgHost === false || $pgHost === '' || $pgDatabase === false || $pgDatabase === ''
        || $pgUser === false || $pgUser === '' || $pgPassword === false) {
        throw new RuntimeException('Parâmetros PostgreSQL não configurados.');
    }
    if (!in_array($pgSslMode, ['disable', 'allow', 'prefer', 'require', 'verify-ca', 'verify-full'], true)) {
        throw new RuntimeException('PG_SSLMODE inválido.');
    }
    $pgDsn = sprintf('pgsql:host=%s;port=%s;dbname=%s;sslmode=%s;connect_timeout=5',
        $pgHost, $pgPort, $pgDatabase, $pgSslMode);

    $pgConn = new PDO($pgDsn, $pgUser, $pgPassword, [
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES   => false,
        PDO::ATTR_PERSISTENT         => false
    ]);
} catch (Throwable $e) {
    error_log('[PostgreSQL] ' . $e->getMessage());
    throw new RuntimeException('Não foi possível estabelecer ligação ao PostgreSQL.');
}
