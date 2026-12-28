<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
define('COMPRAS_ADMIN_HOME', true);
require __DIR__ . '/includes/adminAuth.php';
require __DIR__ . '/includes/adminMenu.php';

adminMenu('Administração da Aplicação', '', [
    [
        'title' => 'Dados Mestre',
        'desc' => 'Entidades, procedimentos, descritivos e tabelas de referência.',
        'path' => 'dadosMestre/indexDadosMestre.php',
    ],
    [
        'title' => 'Gestão',
        'desc' => 'Orçamento, processos e candidaturas.',
        'path' => 'gestao/indexGestao.php',
    ],
    [
        'title' => 'Parametrização',
        'desc' => 'Controlo documental e regras transversais da aplicação.',
        'path' => 'parametrizacao/indexParametrizacao.php',
    ],
]);
