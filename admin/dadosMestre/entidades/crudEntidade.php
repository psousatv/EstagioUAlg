<?php
declare(strict_types=1);

define('COMPRAS_ADMIN_ENTRY', true);
require __DIR__ . '/../../includes/adminAuth.php';

function entH($value): string {
    return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}
function entGet(string $key, string $default = ''): string {
    $v = $_GET[$key] ?? $default;
    if (!is_string($v) || !preg_match('//u', $v)) throw new InvalidArgumentException('Parâmetro inválido.');
    return trim($v);
}
function entPost(string $key): string {
    $v = $_POST[$key] ?? null;
    if (!is_string($v) || !preg_match('//u', $v)) throw new InvalidArgumentException('Campo inválido.');
    return $v;
}
function entId(string $v, bool $positive = false): int {
    $n = filter_var($v, FILTER_VALIDATE_INT, ['options'=>[
        'min_range'=>$positive ? 1 : -2147483648, 'max_range'=>2147483647]]);
    if ($n === false) throw new InvalidArgumentException('Código de entidade inválido.');
    return $n;
}
function entURL(string $file, array $params): string {
    return $file . '?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);
}
function entDisplay($value): string {
    return $value === null || (string)$value === '' ? '—' : (string)$value;
}
function entRow(PDO $db, int $id, bool $lock = false): ?array {
    $s = $db->prepare('SELECT ent_cod,ent_nome,ent_nif,ent_sitio,ent_morada,ent_apartado,ent_cpo,ent_local,ent_contacto,ent_tel,ent_fax,ent_mail,ent_alvara,ent_poc FROM entidade WHERE ent_cod=?' . ($lock ? ' FOR UPDATE' : ''));
    $s->execute([$id]);
    return $s->fetch(PDO::FETCH_ASSOC) ?: null;
}
function entSeal(array $r): string {
    ksort($r);
    return hash('sha256', json_encode($r, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
}
function entValidate(array $limits, ?array $old): array {
    $v = [];
    foreach ($limits as $col => $max) {
        $raw = entPost($col);
        $s = trim($raw);
        // A tabela existente é utf8mb3; não truncar nem substituir caracteres.
        if (preg_match_all('/./us', $s) > $max || preg_match('/[\x{10000}-\x{10FFFF}]/u', $s)) {
            throw new InvalidArgumentException('Campo ' . $col . ': excede o limite ou contém caracteres não suportados.');
        }
        if ($col === 'ent_nome' && $s === '') throw new InvalidArgumentException('A designação é obrigatória.');
        $v[$col] = $old !== null && $raw === (string)($old[$col] ?? '') ? $old[$col] : ($s === '' ? null : $s);
    }
    $nif = trim(entPost('ent_nif'));
    if ($old !== null && $nif === (string)($old['ent_nif'] ?? '')) {
        // Preservar dados históricos, incluindo zero, se não forem alterados.
        $v['ent_nif'] = $old['ent_nif'];
    } elseif ($nif === '') {
        $v['ent_nif'] = null;
    } else {
        $clean = preg_replace('/[\s-]+/u', '', $nif);
        if (!preg_match('/^[0-9]+(?:[\s-]+[0-9]+)*$/D', $nif) || !preg_match('/^[0-9]{1,10}$/D', $clean) || (int)$clean < 1 || (int)$clean > 2147483647) {
            throw new InvalidArgumentException('O NIF deve ser um inteiro positivo até 2147483647, ou ficar vazio.');
        }
        $v['ent_nif'] = (int)$clean;
    }
    return $v;
}
/**
 * Mesma regra do Access (DMax + 1), atribuída no momento da gravação.
 * As chaves únicas são a última proteção contra inserções concorrentes.
 */
function entCreate(PDO $db, array $v): int {
    for ($attempt=1; $attempt<=3; $attempt++) {
        $candidate = null;
        $commitStarted = false;
        try {
            $db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            $db->beginTransaction();
            $s = $db->query('SELECT ent_cod FROM entidade ORDER BY ent_cod DESC LIMIT 1 FOR UPDATE');
            $last = $s->fetchColumn();
            $max = $last === false ? 0 : (int)$last;
            if ($max >= 2147483647) throw new InvalidArgumentException('Esgotado o intervalo de códigos.');
            $candidate = max(0, $max) + 1;
            $values = ['ent_cod'=>$candidate] + $v;
            $cols = array_keys($values);
            $sql = 'INSERT INTO entidade (' . implode(',',$cols) . ') VALUES (' .
                implode(',',array_fill(0,count($cols),'?')) . ')';
            $s = $db->prepare($sql);
            $s->execute(array_values($values));
            $commitStarted = true;
            $db->commit();
            return $candidate;
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            // Uma falha durante o commit pode ter resultado indeterminado;
            // nunca repetir automaticamente uma gravação nesse caso.
            if ($commitStarted) {
                throw new RuntimeException('Estado da gravação por confirmar.', 0, $e);
            }
            if (!$e instanceof PDOException || $attempt === 3) throw $e;
            $code = (int)($e->errorInfo[1] ?? $e->getCode());
            if ($code === 1062 && $candidate !== null) {
                // NIF duplicado não é um conflito de alocação: não repetir.
                if ($v['ent_nif'] !== null) {
                    $s = $db->prepare('SELECT 1 FROM entidade WHERE ent_nif=? LIMIT 1');
                    $s->execute([$v['ent_nif']]);
                    if ($s->fetchColumn() !== false) throw $e;
                }
                $s = $db->prepare('SELECT 1 FROM entidade WHERE ent_cod=? LIMIT 1');
                $s->execute([$candidate]);
                if ($s->fetchColumn() === false) throw $e;
            } elseif (!in_array($code, [1205,1213], true)) {
                throw $e;
            }
            usleep(random_int(30000, 100000));
        }
    }
    throw new RuntimeException('Não foi possível gerar um código livre.');
}
function entRefs(PDO $db, int $id, array $refs): array {
    $data = [];
    foreach ($refs as $label => [$table, $col]) {
        try {
            // Identificadores exclusivamente provenientes da whitelist interna.
            $s = $db->prepare("SELECT COUNT(*) FROM `$table` WHERE `$col`=?");
            $s->execute([$id]);
            $data[$label] = (int)$s->fetchColumn();
        } catch (Throwable $e) {
            $data[$label] = null;
            error_log('[Entidades admin] Referências indisponíveis: ' . $label);
        }
    }
    return $data;
}
function entCheckDelete(PDO $db, int $id, array $refs): void {
    // Chamado apenas dentro de uma transação RR com a entidade bloqueada.
    if ($id <= 0) throw new InvalidArgumentException('Os códigos não positivos estão protegidos.');
    $known = ['entidade.ent_cod'];
    $tables = ['entidade'];
    foreach ($refs as [$table, $col]) { $known[] = "$table.$col"; $tables[] = $table; }

    // Se a estrutura tiver mudado desde a análise, bloquear em vez de assumir.
    $s = $db->query("SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA=DATABASE() AND LOCATE('ent_cod',COLUMN_NAME)>0");
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!in_array($r['TABLE_NAME'].'.'.$r['COLUMN_NAME'], $known, true)) {
            throw new InvalidArgumentException('Foi detetada uma possível referência adicional. Eliminação bloqueada.');
        }
    }
    // Qualquer nova FK, inclusive com outra nomenclatura, exige revisão.
    $s = $db->query("SELECT TABLE_NAME,COLUMN_NAME,(TABLE_SCHEMA=DATABASE()) AS local_schema FROM information_schema.KEY_COLUMN_USAGE
        WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='entidade'");
    foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if ((int)$r['local_schema'] !== 1 || $r['TABLE_NAME'].'.'.$r['COLUMN_NAME'] !== 'historico.historico_ent_cod') {
            throw new InvalidArgumentException('Existe uma relação adicional por avaliar. Eliminação bloqueada.');
        }
    }
    $placeholders = implode(',', array_fill(0, count($tables), '?'));
    $s = $db->prepare("SELECT TABLE_NAME,ENGINE FROM information_schema.TABLES
        WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ($placeholders)");
    $s->execute($tables);
    $engines = $s->fetchAll(PDO::FETCH_KEY_PAIR);
    foreach ($tables as $table) {
        if (strcasecmp((string)($engines[$table] ?? ''), 'InnoDB') !== 0) {
            throw new InvalidArgumentException('Não foi possível assegurar a verificação transacional das referências.');
        }
    }
    // Verificação atual, com bloqueio de registos/intervalos até ao commit.
    foreach ($refs as $label => [$table, $col]) {
        $s = $db->prepare("SELECT 1 FROM `$table` WHERE `$col`=? LIMIT 1 FOR UPDATE");
        $s->execute([$id]);
        if ($s->fetchColumn() !== false) {
            throw new InvalidArgumentException('Eliminação impedida: existem registos em ' . $label . '.');
        }
    }
}

$limits = [
    'ent_nome'=>255,'ent_sitio'=>255,'ent_morada'=>255,'ent_apartado'=>255,
    'ent_cpo'=>255,'ent_local'=>255,'ent_contacto'=>255,'ent_tel'=>255,
    'ent_fax'=>255,'ent_mail'=>255,'ent_alvara'=>50,'ent_poc'=>50,
];
$fields = [
    'Identificação'=>['ent_cod'=>'Código','ent_nome'=>'Designação','ent_nif'=>'NIF','ent_alvara'=>'Alvará','ent_poc'=>'Conta de contabilidade'],
    'Morada'=>['ent_sitio'=>'Sítio','ent_morada'=>'Morada','ent_apartado'=>'Apartado','ent_cpo'=>'Código postal','ent_local'=>'Localidade'],
    'Contactos'=>['ent_contacto'=>'Pessoa de contacto','ent_tel'=>'Telefone','ent_fax'=>'Fax','ent_mail'=>'Correio eletrónico'],
];
$refs = [
    'Processos'=>['processo','proces_ent_cod'],
    'Faturas'=>['factura','fact_ent_cod'],
    'Histórico'=>['historico','historico_ent_cod'],
    'Encerramentos'=>['processo_encerramento','encerra_ent_cod'],
    'Relações secundárias'=>['processo_relacoes','proces_rel_sec_ent_cod'],
];

$back = [];
$mode = 'view';
$id = null;
$row = null;
$counts = [];
$error = '';
$fatal = false;
$display = [];
$flash = '';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if (!in_array($method, ['GET','POST'], true)) {
        http_response_code(405);
        header('Allow: GET, POST');
        exit('Método inválido.');
    }
    $q = entGet('q');
    if (preg_match_all('/./us', $q) > 100) $q = '';
    $f = entGet('f','todos');
    if (!in_array($f,['todos','com_nif','sem_nif','com_processos'],true)) $f='todos';
    $n = entGet('n','25');
    if (!in_array($n,['25','50'],true)) $n='25';
    $p = entGet('p','1');
    if (!ctype_digit($p) || strlen($p)>9) $p='1';
    $back = ['q'=>$q,'f'=>$f,'n'=>$n,'p'=>max(1,(int)$p)];
    $mode = entGet('mode','view');
    if (!in_array($mode, ['view','edit','new'], true)) throw new InvalidArgumentException('Modo inválido.');
    if ($mode !== 'new') $id = entId(entGet('ent'));

    require __DIR__ . '/../../../global/config/mysqlConnectAdmin.php';
    if (!isset($mysqlConn) || !$mysqlConn instanceof PDO) throw new RuntimeException('Ligação indisponível.');
    $mysqlConn->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $mysqlConn->setAttribute(PDO::ATTR_EMULATE_PREPARES, false);

    if ($method === 'POST') {
        $csrf = $_POST['csrf'] ?? null;
        if (!is_string($csrf) || !hash_equals($_SESSION['admin_csrf'], $csrf)) {
            http_response_code(403);
            exit('Pedido não autorizado. Reabra a administração.');
        }
        $op = entPost('op');
        if (!in_array($op,['create','update','delete'],true)) throw new InvalidArgumentException('Operação inválida.');
        if (($op === 'create') !== ($mode === 'new') || ($op === 'update' && $mode !== 'edit') || ($op === 'delete' && $mode !== 'view')) {
            throw new InvalidArgumentException('Operação não permitida neste modo.');
        }
        if ($op !== 'create' && ($id === null || $id <= 0 || entId(entPost('id'), true) !== $id)) {
            throw new InvalidArgumentException('Código protegido ou inconsistente.');
        }

        try {
            if ($op === 'create') {
                $v = entValidate($limits, null);
                $newId = entCreate($mysqlConn, $v);
                $_SESSION['ent_flash'] = 'Entidade criada com sucesso.';
                header('Location: '.entURL('crudEntidade.php',$back+['ent'=>$newId]),true,303);
                exit;
            }

            if ($op === 'delete') {
                if (entPost('confirmar') !== '1' || trim(entPost('confirmacao_codigo')) !== (string)$id) {
                    throw new InvalidArgumentException('Confirme expressamente a eliminação e escreva o código.');
                }
                $mysqlConn->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
            }
            $mysqlConn->beginTransaction();
            $locked = entRow($mysqlConn, $id, true);
            if ($locked === null) throw new InvalidArgumentException('A entidade já não existe.');
            if (!hash_equals(entSeal($locked), entPost('selo'))) {
                throw new InvalidArgumentException('A entidade foi alterada entretanto. Consulte os valores atuais e tente novamente.');
            }
            if ($op === 'update') {
                $v = entValidate($limits, $locked);
                $set = array_map(static fn(string $k): string=>$k.'=?', array_keys($v));
                $s = $mysqlConn->prepare('UPDATE entidade SET '.implode(', ',$set).' WHERE ent_cod=?');
                $s->execute(array_merge(array_values($v),[$id]));
                $mysqlConn->commit();
                $_SESSION['ent_flash'] = 'Entidade atualizada com sucesso.';
                header('Location: '.entURL('crudEntidade.php',$back+['ent'=>$id]),true,303);
                exit;
            }

            entCheckDelete($mysqlConn,$id,$refs);
            $s = $mysqlConn->prepare('DELETE FROM entidade WHERE ent_cod=?');
            $s->execute([$id]);
            if ($s->rowCount() !== 1) throw new RuntimeException('Eliminação não confirmada.');
            $mysqlConn->commit();
            $_SESSION['ent_flash'] = 'Entidade eliminada.';
            header('Location: '.entURL('entidadesIndex.php',$back),true,303);
            exit;
        } catch (Throwable $e) {
            if ($mysqlConn->inTransaction()) $mysqlConn->rollBack();
            if ($e instanceof InvalidArgumentException) {
                $error = $e->getMessage();
            } elseif ($e instanceof PDOException && (int)($e->errorInfo[1] ?? $e->getCode()) === 1062) {
                $error = 'O código ou NIF já está atribuído a uma entidade. Nenhuma gravação foi efetuada.';
            } else {
                error_log('[Entidades admin CRUD] Falha na operação: '.get_class($e).' / '.(string)$e->getCode());
                $error = 'Não foi possível concluir a operação. Confirme o estado atual, as permissões e os registos associados.';
            }
            // Não renovar um selo de conflito com valores desatualizados.
            if ($op === 'create') {
                foreach (array_merge(['ent_nif'],array_keys($limits)) as $key) {
                    if (isset($_POST[$key]) && is_string($_POST[$key])) $display[$key] = $_POST[$key];
                }
            }
        }
    }

    if ($mode !== 'new') {
        $row = entRow($mysqlConn,$id);
        if ($row === null) {
            http_response_code(404);
            $error = 'Entidade não encontrada.';
            $fatal = true;
        } else {
            if ($id <= 0) $mode = 'view';
            $display = $row;
            $counts = entRefs($mysqlConn,$id,$refs);
        }
    }
    $flash = (string)($_SESSION['ent_flash'] ?? '');
    unset($_SESSION['ent_flash']);
} catch (InvalidArgumentException $e) {
    http_response_code(400);
    $error = $e->getMessage();
    $fatal = true;
} catch (Throwable $e) {
    http_response_code(500);
    error_log('[Entidades admin CRUD] '.get_class($e).' / '.(string)$e->getCode());
    $error = 'Ficha indisponível. Confirme a ligação administrativa e as permissões.';
    $fatal = true;
}
$backURL = entURL('entidadesIndex.php',$back);
$viewURL = $id === null ? $backURL : entURL('crudEntidade.php',$back+['ent'=>$id]);
$editURL = $id === null ? $backURL : entURL('crudEntidade.php',$back+['ent'=>$id,'mode'=>'edit']);
$formURL = $mode === 'new' ? entURL('crudEntidade.php',$back+['mode'=>'new']) : $editURL;
$canDelete = $row !== null && $id > 0 && count($counts) === count($refs) && count(array_filter($counts,static fn($v)=>$v !== 0)) === 0;
?>
<!doctype html>
<html lang="pt-PT">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ficha de entidade · Compras</title>
<link rel="stylesheet" href="<?=ADMIN_CSS?>">

</head>
<body>
<?php adminCabecalho('Dados mestre / Entidades'); ?>
<main class="admin-page">
    <div class="between admin-page-title">
        <div>
            <h1><?= $mode === 'new' ? 'Nova entidade' : ($mode === 'edit' ? 'Editar entidade' : 'Ficha de entidade') ?></h1>
            <?php if ($row !== null): ?><p class="muted"><?=entH($row['ent_cod'])?> · <?=entH(entDisplay($row['ent_nome']))?></p><?php endif; ?>
        </div>
        <div class="admin-actions">
            <a href="<?=entH($backURL)?>">Voltar às entidades</a>
            <?php if (!$fatal && $mode === 'view' && $id > 0): ?><a href="<?=entH($editURL)?>" class="primary admin-button">Editar</a><?php endif; ?>
        </div>
    </div>
    <?php if ($error !== ''): ?><p class="notice danger" role="alert"><?=entH($error)?></p><?php endif; ?>
    <?php if ($flash !== ''): ?><p class="notice success" role="status"><?=entH($flash)?></p><?php endif; ?>
    <?php if (!$fatal): ?>
        <?php if ($mode === 'view'): ?>
            <section class="panel admin-detail">
                <?php foreach ($fields as $group=>$groupFields): ?>
                    <h3><?=entH($group)?></h3>
                    <dl class="admin-detail-grid">
                        <?php foreach ($groupFields as $col=>$label): ?>
                            <div><dt><?=entH($label)?></dt><dd><?=entH(entDisplay($row[$col]))?></dd></div>
                        <?php endforeach; ?>
                    </dl>
                <?php endforeach; ?>
            </section>
        <?php else: ?>
            <section class="panel">
                <form method="post" action="<?=entH($formURL)?>" class="admin-form-grid">
                    <input type="hidden" name="csrf" value="<?=entH($_SESSION['admin_csrf'])?>">
                    <input type="hidden" name="op" value="<?=$mode === 'new' ? 'create' : 'update'?>">
                    <?php if ($mode === 'edit'): ?>
                        <input type="hidden" name="id" value="<?=entH($id)?>">
                        <input type="hidden" name="selo" value="<?=entH(entSeal($row))?>">
                    <?php endif; ?>
                    <?php foreach ($fields as $group=>$groupFields): ?>
                        <h2 class="admin-form-section"><?=entH($group)?></h2>
                        <?php foreach ($groupFields as $col=>$label): ?>
                            <div<?=in_array($col,['ent_nome','ent_morada'],true) ? ' class="admin-field-wide"' : ''?>>
                                <label for="<?=entH($col)?>"><?=entH($label)?></label>
                                <?php if ($col === 'ent_cod'): ?>
                                    <?php if ($mode === 'new'): ?>
                                        <input id="ent_cod" type="text" value="Automático" readonly>
                                        <small>Atribuído ao guardar: último código existente + 1.</small>
                                    <?php else: ?>
                                        <input id="ent_cod" type="text" value="<?=entH($display[$col] ?? '')?>" readonly>
                                    <?php endif; ?>
                                <?php else: ?>
                                    <input id="<?=entH($col)?>" name="<?=entH($col)?>" type="text"
                                           <?= $col === 'ent_nif' ? 'inputmode="numeric" maxlength="24"' : 'maxlength="'.(int)$limits[$col].'"' ?>
                                           <?= $col === 'ent_nome' ? 'required' : '' ?>
                                           value="<?=entH($display[$col] ?? '')?>">
                                <?php endif; ?>
                            </div>
                        <?php endforeach; ?>
                    <?php endforeach; ?>
                    <div class="admin-form-actions">
                        <button class="primary" type="submit">Guardar entidade</button>
                        <a href="<?=entH($viewURL)?>">Cancelar</a>
                    </div>
                </form>
            </section>
        <?php endif; ?>

        <?php if ($row !== null): ?>
            <section class="panel">
                <h2>Registos associados</h2>
                <div class="admin-reference-grid">
                    <?php foreach ($counts as $label=>$number): ?>
                        <div><strong><?=$number === null ? '—' : entH($number)?></strong><span><?=entH($label)?></span>
                            <?php if ($number === null): ?><small>Indisponível</small><?php endif; ?></div>
                    <?php endforeach; ?>
                </div>
                <?php if ($id <= 0): ?><p class="notice warning">Código protegido; manutenção indisponível. As referências podem corresponder a entidade por definir.</p><?php endif; ?>
            </section>
        <?php endif; ?>

        <?php if ($mode === 'view' && $row !== null && $id > 0): ?>
            <section class="panel admin-danger-zone">
                <h2>Eliminar entidade</h2>
                <?php if ($canDelete): ?>
                    <p class="muted">Operação definitiva. Apenas execute após confirmar que não existem outras operações em curso no Access ou na aplicação.</p>
                    <form method="post" action="<?=entH($viewURL)?>" class="admin-delete-form">
                        <input type="hidden" name="csrf" value="<?=entH($_SESSION['admin_csrf'])?>">
                        <input type="hidden" name="op" value="delete">
                        <input type="hidden" name="id" value="<?=entH($id)?>">
                        <input type="hidden" name="selo" value="<?=entH(entSeal($row))?>">
                        <div><label for="confirmacao_codigo">Escreva o código <?=entH($id)?> para confirmar</label>
                            <input id="confirmacao_codigo" name="confirmacao_codigo" inputmode="numeric" required></div>
                        <label class="check"><input type="checkbox" name="confirmar" value="1" required>Confirmo a eliminação definitiva e que não existem outras operações em curso.</label>
                        <button class="admin-button-danger" type="submit">Eliminar entidade</button>
                    </form>
                <?php else: ?>
                    <p class="notice warning">Eliminação indisponível: existem registos associados ou uma das verificações não está disponível.</p>
                <?php endif; ?>
            </section>
        <?php endif; ?>
    <?php endif; ?>
</main>
</body>
</html>
