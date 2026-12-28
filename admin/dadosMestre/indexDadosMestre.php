<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
require __DIR__ . '/../includes/adminAuth.php';
require __DIR__ . '/../includes/adminMenu.php';

adminMenu('Dados mestre', 'Dados mestre', [
    [
        'title' => 'Entidades',
        'desc' => 'Consulta, criação e manutenção do registo de entidades.',
        'path' => 'dadosMestre/entidades/entidadesIndex.php',
    ],
    [
        'title' => 'Procedimentos',
        'desc' => 'Classificação e manutenção dos procedimentos de contratação.',
        'path' => 'dadosMestre/procedimentos/procedimentosIndex.php',
    ],
    [
        'title' => 'Descritivos',
        'desc' => 'Tipos de movimentos e classificação documental.',
        'path' => 'dadosMestre/descritivos/descritivosIndex.php',
    ],
]);
