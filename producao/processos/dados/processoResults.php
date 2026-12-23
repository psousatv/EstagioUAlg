<?php
declare(strict_types=1);

// API apenas JSON do módulo Processos.
ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

function obterProcesso(PDO $mysqlConn, int $codigoProcesso): ?array
{
    $stmt = $mysqlConn->prepare('SELECT p.*, pr.proced_cod AS proced_cod_real, pr.proced_estado, pr.proced_regime, pr.proced_contrato, pr.proced_escolha, pr.proced_limite, e.ent_cod, e.ent_nome, e.ent_nif, e.ent_alvara, c1.cpv1_nome, c1.cpv1_referencia, c2.cpv2_nome, d.dep_nome, d.dep_sigla FROM processo p LEFT JOIN procedimento pr ON pr.proced_cod=p.proces_proced_cod LEFT JOIN entidade e ON e.ent_cod=p.proces_ent_cod LEFT JOIN 18cpv1 c1 ON c1.cpv1_cod=p.proces_18cpv1 LEFT JOIN 18cpv2 c2 ON c2.cpv2_cod=p.proces_18cpv2 LEFT JOIN departamento d ON d.dep_cod=p.proces_departamento WHERE p.proces_check=? AND p.proces_cod>0');
    $stmt->execute([$codigoProcesso]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

function obterHistorico(PDO $mysqlConn, int $codigoProcesso): array
{
    $stmt = $mysqlConn->prepare('SELECT historico_key, historico_descr_cod, historico_dataemissao, historico_datamov, historico_descr_nome, historico_doc, historico_num, historico_valor, historico_obs, historico_notas, historico_pendente, historico_pendente_data, historico_pendente_motivo, historico_pendente_colaborador, historico_pendente_resolvido FROM historico WHERE historico_proces_check=? ORDER BY historico_dataemissao DESC, historico_descr_cod, historico_key DESC');
    $stmt->execute([$codigoProcesso]);
    $movimentos = $stmt->fetchAll(PDO::FETCH_ASSOC);
    return $movimentos;
}

function obterRelacoes(PDO $mysqlConn, int $codigoProcesso): array
{
    // Processos Relacionados
    $processosRelacionados = 'SELECT proces_rel_sec, proces_estado_nome, proces_padm, proces_nome
                          FROM processo_relacoes
                          INNER JOIN processo ON proces_check = proces_rel_sec
                          WHERE proces_rel_prin = :codigoProcesso
                          ORDER BY proces_cod, proces_sub';
    $stmt = $mysqlConn->prepare($processosRelacionados);
    $stmt->execute(['codigoProcesso' => $codigoProcesso]);
    $relacoes = $stmt->fetchAll(PDO::FETCH_ASSOC);
    return $relacoes;
}

function buscarResultados(PDO $mysqlConn, int $codigoProcesso, array $descritivos): array
{
    $placeholders = implode(',', array_fill(0, count($descritivos), '?'));

    $sql = "
        SELECT
            d.descr_cod AS codigo,
            d.descr_nome AS documento,

            h.historico_dataemissao AS data_documento,
            h.historico_datamov AS data_validacao_documento,
            h.historico_valor AS valor_documento,
            h.historico_doc AS referencias,
            h.historico_notas AS notas

        FROM descritivos d
        LEFT JOIN (
            SELECT *
            FROM (
                SELECT
                    h1.*,
                    ROW_NUMBER() OVER (
                        PARTITION BY
                            h1.historico_descr_cod
                        ORDER BY
                            CASE
                                WHEN h1.historico_descr_cod = 14
                                THEN h1.historico_dataemissao
                            END ASC,
                            CASE
                                WHEN h1.historico_descr_cod <> 14
                                THEN h1.historico_datamov
                            END DESC
                    ) AS rn
                FROM historico h1
                WHERE h1.historico_proces_check = ?
            ) x
            WHERE x.rn = 1
        ) h
            ON h.historico_descr_cod = d.descr_cod

        WHERE d.descr_cod IN ($placeholders)

        ORDER BY d.descr_cod
    ";

    $stmt = $mysqlConn->prepare($sql);

    $params = array_merge([$codigoProcesso], $descritivos);

    $stmt->execute($params);

    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

// Prorrogações - podem existir múltiplas para o mesmo processo
function obterValoresMovimento21(PDO $mysqlConn, int $codigo): array
{
    $stmt = $mysqlConn->prepare('SELECT historico_valor FROM historico
        WHERE historico_proces_check = ? AND historico_descr_cod = 21');
    $stmt->execute([$codigo]);
    return $stmt->fetchAll(PDO::FETCH_COLUMN);
}

function dadosProcesso(array $p): array
{
    // Não expor indiscriminadamente todas as colunas de processo.
    return array_intersect_key($p, array_flip([
        'cpv1_nome',
        'cpv1_referencia',
        'cpv2_nome',
        'dep_nome',
        'dep_sigla',
        'ent_alvara',
        'ent_cod',
        'ent_nif',
        'ent_nome',
        'proced_contrato',
        'proced_escolha',
        'proced_limite',
        'proced_regime',
        'proces_18cpv1',
        'proces_18cpv2',
        'proces_cand',
        'proces_cand_cnt',
        'proces_cand_elegivel',
        'proces_cand_fundo',
        'proces_cand_nao_elegivel',
        'proces_cand_recebido',
        'proces_check',
        'proces_estado',
        'proces_contrato',
        'proces_data_adjudicacao',
        'proces_data_aprovacao',
        'proces_data_csgn',
        'proces_data_enquadramento',
        'proces_data_pub_se',
        'proces_estado_nome',
        'proces_linha_orc',
        'proces_linha_se',
        'proces_nome',
        'proces_obs',
        'proces_orc_actividade',
        'proces_orc_ano',
        'proces_orc_rubrica',
        'proces_padm',
        'proces_proced_cod',
        'proces_prz_exec',
        'proces_rub_cod',
        'proces_val_adjudicacoes',
        'proces_val_base',
        'proces_val_faturacao',
        'proces_val_max'
    ]));
}

function responder(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
}

try {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') {
        header('Allow: GET');
        responder(['success' => false, 'message' => 'Método inválido.'], 405);
        exit;
    }
    $codigo = filter_var($_GET['codigoProcesso'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $acao = $_GET['acao'] ?? 'inicial';
    if (!$codigo || !in_array($acao, ['inicial', 'historico', 'ficha'], true)) {
        responder(['success' => false, 'message' => 'Código ou ação inválida.'], 400);
        exit;
    }

    require __DIR__ . '/../../../global/config/mysqlConnect.php';
    $p = obterProcesso($mysqlConn, $codigo);
    if (!$p) {
        responder(['success' => false, 'message' => 'Processo não encontrado.'], 404);
        exit;
    }

    if ($acao === 'ficha') {
        $stmt = $mysqlConn->prepare('SELECT historico_dataemissao, historico_datamov, historico_descr_nome, historico_doc, historico_num, historico_valor, historico_obs, historico_notas FROM historico WHERE historico_proces_check=? ORDER BY historico_dataemissao, historico_descr_cod');
        $stmt->execute([$codigo]);
        responder(['success' => true, 'historico' => $stmt->fetchAll(PDO::FETCH_ASSOC), 'financeiro' => [
            'adjudicado' => $p['proces_val_adjudicacoes'] ?? null,
            'faturado' => $p['proces_val_faturacao'] ?? null
        ]]);
        exit;
    }

    if ($acao === 'historico') {
        $movimentos = obterHistorico($mysqlConn, $codigo);
        $catalogo = $mysqlConn->query('SELECT descr_cod, descr_nome, descr_ctrl_fase, descr_ctrl_natureza, descr_ctrl_ordem FROM descritivos ORDER BY descr_ctrl_ordem, descr_cod')->fetchAll(PDO::FETCH_ASSOC);
        try {
            require_once __DIR__ . '/controloDocumental.php';
            $controlo = ControloDocumental::consultar($mysqlConn, $p, $catalogo, $movimentos);
        } catch (Throwable $e) {
            error_log('[Processos/controlo documental] ' . $e->getMessage());
            $controlo = ['disponivel'=>false, 'avisos'=>['Controlo documental indisponível. O histórico mantém-se acessível.'], 'itens'=>[]];
        }
        responder(['success' => true, 'data' => ['movimentos'=>$movimentos, 'catalogo'=>$catalogo, 'controloDocumental'=>$controlo]]);
        exit;
    }

    $erros = [];
    $resultados = $valores21 = $relacoes = [];
    try {
        $resultados = buscarResultados($mysqlConn, $codigo, [1, 4, 5, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 21, 26, 27, 28, 29, 30, 60]);
        $valores21 = obterValoresMovimento21($mysqlConn, $codigo);
    } catch (Throwable $e) {
        error_log('[Processos/fases] ' . $e->getMessage());
        $erros['fases'] = 'Erro ao carregar fases.';
    }
    try {
        $relacoes = obterRelacoes($mysqlConn, $codigo);
    } catch (Throwable $e) {
        error_log('[Processos/relações] ' . $e->getMessage());
        $erros['relacoes'] = 'Erro ao carregar processos relacionados.';
    }

    responder(['success' => true, 'data' => [
        'processo' => dadosProcesso($p),
        'resultados' => $resultados,
        'valoresMovimento21' => $valores21,
        'relacoes' => $relacoes,
        'geografia' => null,
        'erros' => $erros
    ]]);
} catch (Throwable $e) {
    error_log('[Processos] ' . $e->getMessage());
    responder(['success' => false, 'message' => 'Erro ao carregar o processo.'], 500);
}
