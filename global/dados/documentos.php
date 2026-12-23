<?php
// API documental de leitura; não expõe caminhos físicos.
function docErro(int $status, string $msg): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['success' => false, 'message' => $msg], JSON_UNESCAPED_UNICODE);
    exit;
}
function docId($v): int
{
    $n = filter_var($v, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$n) docErro(400, 'Identificador inválido.');
    return $n;
}
function docPath(array $cfg, array $d): ?string
{
    $root = realpath($cfg['raiz']);
    $nome = $d['doc_ficheiro'];
    if (!$root || !preg_match('/^\d{6}_' . preg_quote((string)$d['doc_processo'], '/') . '_[0-9]+(?:_[A-Za-z0-9-]+)*\.(pdf|png|jpe?g)$/iD', $nome)) return null;
    $path = realpath($root . DIRECTORY_SEPARATOR . $d['doc_processo'] . DIRECTORY_SEPARATOR . $nome);
    return $path && str_starts_with($path, $root . DIRECTORY_SEPARATOR) && is_file($path) && is_readable($path) ? $path : null;
}
try {
    require __DIR__ . '/../config/mysqlConnect.php';
    $cfg = require __DIR__ . '/../config/documentosConfig.php';
    $codigo = docId($_GET['codigoProcesso'] ?? null);
    if (!($cfg['autorizar'])($codigo)) docErro(403, 'Acesso documental não autorizado.');
    header('Cache-Control: private, no-store');
    header('X-Content-Type-Options: nosniff');
    $pk = $mysqlConn->query("SHOW KEYS FROM historico WHERE Key_name='PRIMARY'")->fetchAll(PDO::FETCH_ASSOC);
    $col = count($pk) === 1 ? $pk[0]['Column_name'] : '';
    if (!preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/D', $col)) docErro(503, 'Chave do histórico por configurar.');
    $join = ' FROM processo_documentos d INNER JOIN historico h ON h.`' . $col . '`=d.doc_historico_key AND h.historico_proces_check=d.doc_processo ';
    $acao = $_GET['acao'] ?? 'listar';
    if ($acao === 'listar') {
        $s = $mysqlConn->prepare('SELECT d.*' . $join . 'WHERE d.doc_processo=? AND d.doc_ativo=1 ORDER BY d.doc_principal DESC,d.doc_id');
        $s->execute([$codigo]);
        $out = [];
        foreach ($s->fetchAll(PDO::FETCH_ASSOC) as $d) {
            if (!docPath($cfg, $d)) continue;
            $out[] = ['id' => (string)$d['doc_id'], 'historico_key' => (string)$d['doc_historico_key'], 'nome' => $d['doc_nome'], 'ficheiro' => $d['doc_ficheiro']];
        }
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['success' => true, 'data' => $out], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        exit;
    }
    if ($acao !== 'visualizar') docErro(400, 'Ação inválida.');
    $id = docId($_GET['id'] ?? null);
    $s = $mysqlConn->prepare('SELECT d.*' . $join . 'WHERE d.doc_id=? AND d.doc_processo=? AND d.doc_ativo=1');
    $s->execute([$id, $codigo]);
    $d = $s->fetch(PDO::FETCH_ASSOC);
    if (!$d || !($path = docPath($cfg, $d))) docErro(404, 'Documento indisponível.');
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
    if (!in_array($mime, ['application/pdf', 'image/png', 'image/jpeg'], true)) docErro(415, 'Formato não permitido.');
    header('Content-Type: ' . $mime);
    header('Content-Disposition: inline; filename="' . $d['doc_ficheiro'] . '"');
    header('Content-Length: ' . filesize($path));
    header('X-Frame-Options: SAMEORIGIN');
    readfile($path);
} catch (Throwable $e) {
    error_log('Documentos: ' . $e->getMessage());
    docErro(500, 'Erro documental.');
}
