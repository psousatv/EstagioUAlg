<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
require __DIR__ . '/../includes/adminAuth.php';
require __DIR__ . '/../includes/adminMenu.php';

adminMenu('Parametrização', 'Parametrização', [
    [
        'title' => 'Controlo documental',
        'desc' => 'Matriz de regras, exigibilidade, condições e fases dos procedimentos.',
        'path' => 'parametrizacao/controloDocumental/controloDocumental.php',
    ],
    [
        'title' => 'Regras de negócio',
        'desc' => 'Configuração transversal das regras da aplicação.',
    ],
    [
        'title' => 'Configurações',
        'desc' => 'Parâmetros gerais de funcionamento.',
    ],
]);
