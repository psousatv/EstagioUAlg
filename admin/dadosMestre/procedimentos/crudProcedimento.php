<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
require __DIR__ . '/../../includes/adminAuth.php';
require __DIR__ . '/../../includes/adminDadosMestre.php';
mdRun('procedimentos', 'record');
