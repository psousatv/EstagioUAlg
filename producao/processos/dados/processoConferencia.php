<?php
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
try {
    $codigo = filter_input(INPUT_GET, 'codigoProcesso', FILTER_VALIDATE_INT, ['options'=>['min_range'=>1,'max_range'=>2147483647]]);
    if (!$codigo) { http_response_code(400); echo json_encode(['success'=>false,'message'=>'Processo inválido.']); exit; }
    require __DIR__.'/../../../global/config/mysqlConnect.php';
    if (!isset($mysqlConn) || !($mysqlConn instanceof PDO)) throw new RuntimeException('Ligação PDO indisponível.');
    $sql = "SELECT 'H' origem, h.historico_key id, h.historico_ent_cod fornecedor, e.ent_nome nome,
      CAST(h.historico_descr_cod AS CHAR) tipo, h.historico_dataemissao data, h.historico_datamov aprovacao,
      h.historico_doc expediente, h.historico_num documento, CAST(h.historico_valor AS DECIMAL(15,2)) valor, h.historico_proposta_key associacao_id
      FROM historico h LEFT JOIN entidade e ON e.ent_cod=h.historico_ent_cod
      WHERE h.historico_proces_check=? AND h.historico_descr_cod IN (9,10,14,15,100)
      UNION ALL
      SELECT 'F', f.fact_key, f.fact_ent_cod, e.ent_nome, f.fact_tipo, f.fact_data, NULL,
      f.fact_expediente, CAST(f.fact_num AS CHAR), CAST(f.fact_valor AS DECIMAL(15,2)), f.fact_adjudicacao_key
      FROM factura f LEFT JOIN entidade e ON e.ent_cod=f.fact_ent_cod
      WHERE f.fact_proces_check=? AND f.fact_tipo IN ('FTN','FTC','NC')";
    $stmt=$mysqlConn->prepare($sql); $stmt->execute([$codigo,$codigo]);
    echo json_encode(['success'=>true,'data'=>$stmt->fetchAll(PDO::FETCH_ASSOC)], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE);
} catch (Throwable $e) {
    error_log('processoConferencia: '.$e->getMessage()); http_response_code(500);
    echo json_encode(['success'=>false,'message'=>'Não foi possível consultar os movimentos.']);
}
