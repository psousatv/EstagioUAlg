<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
require __DIR__ . '/../../includes/adminAuth.php';

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    exit('Método inválido.');
}

function entH($value): string
{
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function entParam(string $name, string $default = ''): string
{
    $v = $_GET[$name] ?? $default;
    if (!is_string($v) || !preg_match('//u', $v)) {
        throw new InvalidArgumentException('Parâmetro inválido.');
    }
    return trim($v);
}

function entLink(array $params): string
{
    return 'entidadesIndex.php?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
}

function entLike(string $v): string
{
    return '%' . strtr($v, ['!' => '!!', '%' => '!%', '_' => '!_']) . '%';
}

function entDisplay($value): string
{
    $v = trim((string)($value ?? ''));
    return $v === '' ? '—' : $v;
}

function entNumber(int $n): string
{
    return number_format($n, 0, ',', ' ');
}

$filters = [
    'todos' => 'Todas as entidades',
    'com_nif' => 'Com NIF registado',
    'sem_nif' => 'Sem NIF positivo',
    'com_processos' => 'Com processos',
];

$error = '';
$kpis = [];
$rows = [];
$q = '';
$filter = 'todos';
$page = 1;
$size = 25;
$maxPage = 1;
$total = 0;
$params = [];

try {
    $q = entParam('q');
    if (preg_match_all('/./us', $q) > 100) {
        throw new InvalidArgumentException('A pesquisa não pode exceder 100 caracteres.');
    }
    $filter = entParam('f', 'todos');
    if (!array_key_exists($filter, $filters)) {
        throw new InvalidArgumentException('Filtro inválido.');
    }
    $pageRaw = entParam('p', '1');
    $sizeRaw = entParam('n', '25');
    if (!in_array($sizeRaw, ['25', '50'], true) || !ctype_digit($pageRaw) || strlen($pageRaw) > 9) {
        throw new InvalidArgumentException('Paginação inválida.');
    }
    $size = (int)$sizeRaw;
    $page = max(1, (int)$pageRaw);
    require __DIR__ . '/../../../global/config/mysqlConnectAdmin.php';
    if (!isset($mysqlConn) || !$mysqlConn instanceof PDO) {
        throw new RuntimeException('Ligação MySQL indisponível.');
    }
    $mysqlConn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $mysqlConn->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);

    // KPIs globais, independentes da pesquisa e da página.
    $kpiSql = 'SELECT COUNT(*) AS total,
        COALESCE(SUM(CASE WHEN e.ent_nif > 0 THEN 1 ELSE 0 END), 0) AS com_nif,
        COALESCE(SUM(CASE WHEN e.ent_nif IS NULL OR e.ent_nif <= 0 THEN 1 ELSE 0 END), 0) AS sem_nif,
        COALESCE(SUM(CASE WHEN EXISTS (
            SELECT 1 FROM processo p WHERE p.proces_ent_cod = e.ent_cod
        ) THEN 1 ELSE 0 END), 0) AS com_processos
        FROM entidade e';
    $kpis = $mysqlConn->query($kpiSql)->fetch(PDO::FETCH_ASSOC);

    $where = [];
    $args = [];
    if ($q !== '') {
        $where[] = "(e.ent_nome LIKE ? ESCAPE '!' OR CAST(e.ent_nif AS CHAR) LIKE ? ESCAPE '!')";
        $args[] = entLike($q);
        // Permitir NIF com espaços ou hífen; nome continua a pesquisar o texto original.
        $nifTerm = preg_match('/^[0-9\s-]+$/u', $q)
            ? preg_replace('/[\s-]+/u', '', $q) : $q;
        $args[] = entLike($nifTerm === '' ? $q : $nifTerm);
    }
    if ($filter === 'com_nif') {
        $where[] = 'e.ent_nif > 0';
    } elseif ($filter === 'sem_nif') {
        $where[] = '(e.ent_nif IS NULL OR e.ent_nif <= 0)';
    } elseif ($filter === 'com_processos') {
        $where[] = 'EXISTS (SELECT 1 FROM processo p WHERE p.proces_ent_cod = e.ent_cod)';
    }
    $whereSql = $where ? ' WHERE ' . implode(' AND ', $where) : '';
    $stmt = $mysqlConn->prepare('SELECT COUNT(*) FROM entidade e' . $whereSql);
    $stmt->execute($args);
    $total = (int)$stmt->fetchColumn();

    $maxPage = max(1, (int)ceil($total / $size));
    $page = min($page, $maxPage);
    $offset = ($page - 1) * $size;
    // Os dois limites são inteiros calculados e o tamanho pertence à whitelist.
    $sql = 'SELECT e.ent_cod, e.ent_nome, e.ent_nif, e.ent_local,
        (SELECT COUNT(*) FROM processo p WHERE p.proces_ent_cod = e.ent_cod) AS n_processos
        FROM entidade e' . $whereSql .
        ' ORDER BY (e.ent_nome IS NULL), e.ent_nome, e.ent_cod LIMIT ' . $size . ' OFFSET ' . $offset;
    $stmt = $mysqlConn->prepare($sql);
    $stmt->execute($args);
    $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);

} catch (InvalidArgumentException $e) {
    http_response_code(400);
    $error = $e->getMessage();
} catch (Throwable $e) {
    http_response_code(500);
    error_log('[Entidades admin] ' . $e->getMessage());
    $error = 'Não foi possível consultar as entidades. Verifique a ligação administrativa e as permissões no servidor.';
}

$params = ['q' => $q, 'f' => $filter, 'n' => $size, 'p' => $page];
$flash = $_SESSION['ent_flash'] ?? '';
unset($_SESSION['ent_flash']);
$kpiCards = [
    ['total', 'Total de entidades', 'todos'],
    ['com_nif', 'Com NIF registado', 'com_nif'],
    ['sem_nif', 'Sem NIF positivo', 'sem_nif'],
    ['com_processos', 'Com processos', 'com_processos'],
];
?>
<!doctype html>
<html lang="pt-PT">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Gestão de Entidades · Compras</title>
    <link rel="stylesheet" href="<?=ADMIN_CSS?>">

</head>
<body>
<?php adminCabecalho('Dados mestre / Entidades'); ?>
<main class="admin-page">
    <div class="between admin-page-title">
        <div><h1>Gestão de Entidades</h1><p class="muted">Consulta e manutenção do registo de entidades.</p></div>
        <div class="admin-actions">
            <a href="<?=ADMIN_BASE?>dadosMestre/indexDadosMestre.php">Voltar a Dados mestre</a>
            <a class="primary admin-button" href="<?=entH('crudEntidade.php?' . http_build_query($params + ['mode'=>'new'], '', '&', PHP_QUERY_RFC3986))?>">Nova entidade</a>
        </div>
    </div>

    <?php if (is_string($flash) && $flash !== ''): ?><p class="notice success" role="status"><?=entH($flash)?></p><?php endif; ?>
    <?php if ($error !== ''): ?>
        <section class="panel">
            <p class="notice danger" role="alert"><?=entH($error)?></p>
            <a href="entidadesIndex.php">Tentar novamente</a>
        </section>
    <?php else: ?>
        <div class="admin-kpis" aria-label="Indicadores globais">
            <?php foreach ($kpiCards as [$key, $label, $target]): ?>
                <a class="admin-kpi<?= $filter === $target ? ' admin-kpi-selected' : '' ?>"
                   href="<?=entH(entLink(['q' => '', 'f' => $target, 'n' => $size, 'p' => 1]))?>"
                   <?= $filter === $target ? 'aria-current="true"' : '' ?>>
                    <strong><?=entH(entNumber((int)$kpis[$key]))?></strong>
                    <span><?=entH($label)?></span>
                </a>
            <?php endforeach; ?>
        </div>

        <section class="panel admin-search-panel">
            <form method="get" action="entidadesIndex.php" class="admin-search">
                <div class="admin-search-query">
                    <label for="q">Pesquisar por nome ou NIF</label>
                    <input type="search" name="q" id="q" value="<?=entH($q)?>" maxlength="100"
                           placeholder="Designação da entidade ou NIF">
                </div>
                <div>
                    <label for="f">Filtro</label>
                    <select id="f" name="f">
                        <?php foreach ($filters as $key => $label): ?>
                            <option value="<?=entH($key)?>"<?=$filter === $key ? ' selected' : ''?>><?=entH($label)?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div>
                    <label for="n">Por página</label>
                    <select id="n" name="n">
                        <?php foreach ([25, 50] as $n): ?>
                            <option value="<?=$n?>"<?=$size === $n ? ' selected' : ''?>><?=$n?></option>
                        <?php endforeach; ?>
                    </select>
                </div>
                <div class="admin-search-actions">
                    <button class="primary" type="submit">Pesquisar</button>
                    <a href="entidadesIndex.php">Limpar</a>
                </div>
            </form>

            <div id="listagem" class="admin-list-summary between">
                <div><strong><?=entH(entNumber($total))?></strong> entidades encontradas
                    <span class="muted">(<?= $total === 0 ? '0' : entH(entNumber($offset + 1) . '–' . entNumber(min($total, $offset + $size))) ?> de <?=entH(entNumber($total))?>)</span>
                </div>
            </div>

            <div class="table-wrap">
                <table class="admin-table-compact">
                    <thead>
                        <tr><th scope="col">Código</th><th scope="col">Designação</th><th scope="col">NIF</th>
                            <th scope="col">Localidade</th><th scope="col">Processos</th><th scope="col">Ações</th></tr>
                    </thead>
                    <tbody>
                        <?php if (!$rows): ?>
                            <tr><td colspan="6" class="muted">Não foram encontradas entidades.</td></tr>
                        <?php endif; ?>
                        <?php foreach ($rows as $row): ?>
                            <tr>
                                <td><?=entH($row['ent_cod'])?></td>
                                <td class="admin-cell-wrap"><strong><?=entH(entDisplay($row['ent_nome']))?></strong></td>
                                <td class="admin-cell-nowrap"><?=entH(entDisplay($row['ent_nif']))?></td>
                                <td><?=entH(entDisplay($row['ent_local']))?></td>
                                <td class="admin-cell-number"><?=entH(entNumber((int)$row['n_processos']))?></td>
                                <td><a class="edit" href="<?=entH('crudEntidade.php?' . http_build_query($params + ['ent' => $row['ent_cod']], '', '&', PHP_QUERY_RFC3986))?>">Consultar</a></td>
                            </tr>
                        <?php endforeach; ?>
                    </tbody>
                </table>
            </div>
            <?php if ($maxPage > 1): ?>
                <nav class="pagination" aria-label="Paginação">
                    <?php if ($page > 1): ?>
                        <a href="<?=entH(entLink(array_replace($params, ['p' => 1])))?>#listagem">Primeira</a>
                        <a href="<?=entH(entLink(array_replace($params, ['p' => $page - 1])))?>#listagem">Anterior</a>
                    <?php endif; ?>
                    <span>Página <?=$page?> de <?=$maxPage?></span>
                    <?php if ($page < $maxPage): ?>
                        <a href="<?=entH(entLink(array_replace($params, ['p' => $page + 1])))?>#listagem">Seguinte</a>
                        <a href="<?=entH(entLink(array_replace($params, ['p' => $maxPage])))?>#listagem">Última</a>
                    <?php endif; ?>
                </nav>
            <?php endif; ?>
        </section>
    <?php endif; ?>
</main>
</body>
</html>
