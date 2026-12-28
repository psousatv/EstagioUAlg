<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
require __DIR__ . '/../includes/adminAuth.php';
require __DIR__ . '/../includes/adminMenu.php';

adminMenu('Gestão', 'Gestão', [
    [
        'title' => 'Processos',
        'desc' => 'Criação, edição e eliminação controlada de processos; histórico, documentos, faturação, execução e planeamento contratual.',
    ],
    [
        'title' => 'Orçamento',
        'desc' => 'Programação orçamental e planeamento financeiro inicial; afetação a processos.',
    ],
    [
        'title' => 'Candidaturas',
        'desc' => 'Financiamento, associação de processos, pedidos de reembolso e recebimentos.',
    ],
]);
