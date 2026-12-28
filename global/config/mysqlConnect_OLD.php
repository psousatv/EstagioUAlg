<?php

declare(strict_types=1);

/**
 * Ligação PDO ao servidor MySQL.
 * Aplicação Compras.
 */

$mysqlHost     = getenv('MYSQL_HOST') ?: 'mdb1';
$mysqlDatabase = getenv('MYSQL_DATABASE') ?: 'compras';
$mysqlPort     = getenv('MYSQL_PORT') ?: '3306';

$mysqlUser     = getenv('MYSQL_USER') ?: 'tv';
$mysqlPassword = getenv('MYSQL_PASSWORD') ?: 'taviraverde';

try {

    if ($mysqlUser === false || $mysqlPassword === false) {
        throw new RuntimeException(
            'Credenciais MySQL não configuradas.'
        );
    }

    $mysqlDsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=utf8mb4',
        $mysqlHost,
        $mysqlPort,
        $mysqlDatabase
    );

    $mysqlConn = new PDO(
        $mysqlDsn,
        $mysqlUser,
        $mysqlPassword,
        [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_PERSISTENT         => false,
            PDO::ATTR_TIMEOUT            => 5
        ]
    );

} catch (Throwable $e) {

    error_log('[MySQL] ' . $e->getMessage());

    throw new RuntimeException(
        'Não foi possível estabelecer ligação ao MySQL.'
    );
}