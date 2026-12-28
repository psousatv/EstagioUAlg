<?php
declare(strict_types=1);

if (!defined('COMPRAS_ADMIN_ENTRY') || !function_exists('adminCabecalho')) {
    http_response_code(404);
    exit;
}

/**
 * $cards: arrays with title, desc and optionally path (relative to ADMIN_BASE).
 * Without a path, the card is informational and cannot be opened.
 */
function adminMenu(string $title, string $section, array $cards): void
{
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        http_response_code(405);
        header('Allow: GET');
        exit('Método inválido.');
    }
    ?>
<!doctype html>
<html lang="pt-PT">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title><?=authEscape($title)?> · Compras</title>
    <link rel="stylesheet" href="<?=ADMIN_CSS?>">
</head>
<body>
<?php adminCabecalho($section); ?>
<main class="admin-menu">
    <div class="admin-title">
        <h1><?=authEscape($title)?></h1>
        <?php if ($section !== ''): ?>
            <a class="back-app" href="<?=ADMIN_BASE?>indexAdmin.php">Voltar à Administração</a>
        <?php endif; ?>
    </div>

    <section class="admin-modules" aria-label="<?=authEscape($title)?>">
        <?php foreach ($cards as $card): ?>
            <?php $available = isset($card['path']); ?>
            <?php if ($available): ?>
                <a class="module-card module-live" href="<?=authEscape(ADMIN_BASE . $card['path'])?>">
            <?php else: ?>
                <article class="module-card module-future">
            <?php endif; ?>
                <?php if (!$available): ?>
                    <div class="module-top"><span class="pill neutral">Por implementar</span></div>
                <?php endif; ?>
                <h2><?=authEscape($card['title'])?></h2>
                <p><?=authEscape($card['desc'])?></p>
                <?php if ($available): ?>
                    <span class="module-action">Abrir <span aria-hidden="true">→</span></span>
                </a>
                <?php else: ?>
                </article>
                <?php endif; ?>
        <?php endforeach; ?>
    </section>
</main>
</body>
</html>
    <?php
}
