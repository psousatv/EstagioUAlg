<?php
header('Content-Type: application/json; charset=utf-8');
$codigo = filter_input(INPUT_GET, 'codigoProcesso', FILTER_VALIDATE_INT);
$acao = $_GET['acao'] ?? 'planeamento';
function consultar(PDO $db, string $sql, array $params): array
{
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}
try {
    if (!$codigo || $codigo < 1 || !in_array($acao, ['autos', 'planeamento'], true)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Pedido inválido.']);
        exit;
    }
    require __DIR__ . '/../../../global/config/mysqlConnect.php';
    $params = ['codigo' => $codigo];
    $processo = consultar($mysqlConn, 'SELECT pr.proced_contrato AS contrato, DATE(p.proces_data_csgn) AS consignacao_original, p.proces_prz_exec AS prazo_original, CASE WHEN p.proces_data_csgn IS NOT NULL AND YEAR(p.proces_data_csgn)>0 AND p.proces_prz_exec>0 THEN DATE_ADD(DATE(p.proces_data_csgn), INTERVAL p.proces_prz_exec DAY) ELSE NULL END AS termo_original FROM processo p LEFT JOIN procedimento pr ON pr.proced_cod=p.proces_proced_cod WHERE p.proces_check=:codigo', $params);
    if (!$processo) {
        http_response_code(404);
        echo json_encode(['success' => false, 'message' => 'Processo inexistente.']);
        exit;
    }
    $contrato = $processo[0]['contrato'];
    $original = consultar($mysqlConn, 'SELECT pp_ano AS ano, pp_mes_previsto AS mes_previsto, pp_auto_num AS auto_num, pp_valor_previsto AS valor_previsto FROM plano_pagamentos WHERE pp_proces_check=:codigo ORDER BY pp_ano,pp_mes_previsto,pp_auto_num', $params);
    $autos = consultar($mysqlConn, 'SELECT auto_num AS numero, DATE(auto_data) AS data, YEAR(auto_data) AS ano, MONTH(auto_data) AS mes, SUM(auto_valor) AS valor FROM obra_autos WHERE auto_check=:codigo AND auto_num < 90 GROUP BY auto_num,DATE(auto_data),YEAR(auto_data),MONTH(auto_data) ORDER BY data,numero', $params);
    $faturas = consultar($mysqlConn, "SELECT fact_auto_num AS numero, DATE(fact_data) AS data, YEAR(fact_data) AS ano, MONTH(fact_data) AS mes, SUM(fact_valor) AS valor FROM factura WHERE fact_proces_check=:codigo AND fact_tipo IN ('FTN','FTC','NC') GROUP BY fact_auto_num,DATE(fact_data),YEAR(fact_data),MONTH(fact_data) ORDER BY data,numero", $params);
    $data = ['original' => $original, 'autos' => $autos, 'faturas' => $faturas, 'contrato' => $contrato, 'termo_original' => $processo[0]['termo_original'], 'consignacao_original' => $processo[0]['consignacao_original'], 'prazo_original' => $processo[0]['prazo_original'], 'revisoes' => []];
    if ($acao === 'planeamento') {
        $revisoes = consultar($mysqlConn, 'SELECT * FROM plano_pagamentos_revisoes WHERE ppr_proces_check=:codigo ORDER BY ppr_numero DESC', ['codigo' => $codigo]);
        $detalhes = consultar($mysqlConn, 'SELECT d.* FROM plano_pagamentos_revisoes_detalhe d INNER JOIN plano_pagamentos_revisoes r ON r.ppr_id=d.pprd_revisao_id WHERE r.ppr_proces_check=:codigo ORDER BY d.pprd_ano,d.pprd_mes', ['codigo' => $codigo]);
        $porRevisao = [];
        foreach ($detalhes as $linha) $porRevisao[$linha['pprd_revisao_id']][] = $linha;
        foreach ($revisoes as &$rev) $rev['detalhe'] = $porRevisao[$rev['ppr_id']] ?? [];
        unset($rev);
        $data['revisoes'] = $revisoes;
    }
    echo json_encode(['success' => true, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    error_log($e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Erro ao consultar a obra.']);
}
