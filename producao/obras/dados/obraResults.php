<?php
header('Content-Type: application/json; charset=utf-8');
$codigo = filter_input(INPUT_GET, 'codigoProcesso', FILTER_VALIDATE_INT);
$acao = $_GET['acao'] ?? 'inicial';
function consultar(PDO $db, string $sql, array $params): array
{
    $stmt = $db->prepare($sql);
    $stmt->execute($params);
    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}
try {
    if (!$codigo || $codigo < 1 || !in_array($acao, ['inicial', 'trabalhos', 'situacao', 'metricas'], true)) {
        http_response_code(400);
        echo json_encode(['success' => false, 'message' => 'Pedido inválido.']);
        exit;
    }
    require __DIR__ . '/../../../global/config/mysqlConnect.php';
    $base = 'SELECT mt_linha AS ordem, mt_conta AS tipo_conta, mt_item_papel AS item, mt_designacao AS designacao, mt_un AS unidades, mt_qt AS quantidade, mt_pu_orcamento AS preco_unitario_orcamento, mt_val_orcamento AS valor_orcamento, mt_pu_obra AS preco_unitario_empreiteiro, mt_val_obra AS valor_empreiteiro';
    switch ($acao) {
        case 'inicial':
            $data = consultar($mysqlConn, 'SELECT p.proces_check,p.proces_padm,p.proces_nome,p.proces_data_enquadramento,p.proces_data_aprovacao,p.proces_obs,p.proces_data_estado,p.proces_estado_nome,p.proces_data_csgn,p.proces_prz_exec,p.proces_data_fim,p.proces_data_rp,p.proces_data_rd,e.ent_cod,e.ent_nome,e.ent_nif,e.ent_alvara FROM processo p LEFT JOIN entidade e ON e.ent_cod=p.proces_ent_cod WHERE p.proces_check=:codigo AND p.proces_cod>0', ['codigo' => $codigo]);
            if (!$data) {
                http_response_code(404);
                echo json_encode(['success' => false, 'message' => 'Processo não encontrado.']);
                exit;
            }
            $data = $data[0];
            break;
        case 'trabalhos':
            $data = consultar($mysqlConn, $base . ' FROM mapa_trabalhos WHERE mt_check=:codigo ORDER BY mt_linha', ['codigo' => $codigo]);
            break;
        case 'situacao':
            $data = consultar($mysqlConn, $base . ', mt_indexador AS indexador, COALESCE(a.qt,0) AS quantidade_executado, COALESCE(a.valor,0) AS valor_executado FROM mapa_trabalhos LEFT JOIN (SELECT auto_check,auto_indexador,SUM(auto_qt) AS qt,SUM(auto_valor) AS valor FROM obra_autos WHERE auto_num<90 AND auto_check=:autos GROUP BY auto_check,auto_indexador) a ON a.auto_check=mt_check AND a.auto_indexador=mt_indexador WHERE mt_check=:codigo ORDER BY mt_linha', ['autos' => $codigo, 'codigo' => $codigo]);
            break;
        case 'metricas':
            $data = consultar($mysqlConn, 'SELECT mt.mt_check AS obra, mt.objecto_grupo AS metrica, ROUND(SUM(mt.mt_val_obra),2) AS valor_proposto, COALESCE(ROUND(SUM(oa.auto_valor),2),0) AS valor_trabalhos FROM (SELECT mt_check,mt_objecto,ob.objecto_grupo,SUM(mt_val_obra) AS mt_val_obra FROM mapa_trabalhos mt INNER JOIN projecto_objectos ob ON ob.objecto_cod=mt.mt_objecto_cod WHERE mt.mt_check=:codigo AND mt.mt_objecto_cod>0 GROUP BY mt_check,mt_objecto,ob.objecto_grupo) mt LEFT JOIN (SELECT auto_check,auto_objecto,SUM(auto_valor) AS auto_valor FROM obra_autos WHERE auto_num<90 AND auto_check=:autos GROUP BY auto_check,auto_objecto) oa ON oa.auto_check=mt.mt_check AND oa.auto_objecto=mt.mt_objecto GROUP BY mt.mt_check,mt.objecto_grupo ORDER BY mt.objecto_grupo', ['codigo' => $codigo, 'autos' => $codigo]);
            break;
    }
    echo json_encode(['success' => true, 'data' => $data], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    error_log($e->getMessage());
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => 'Erro ao consultar a obra.']);
}
