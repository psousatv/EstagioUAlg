<?php
header('Content-Type: application/json; charset=utf-8');

$codigo = filter_input(INPUT_GET, 'codigoProcesso', FILTER_VALIDATE_INT);

if (!$codigo || $codigo < 1) {
    http_response_code(400);
    echo json_encode(['success'=>false,'message'=>'Código de processo inválido.']);
    exit;
}
try {
    require __DIR__ . '/../../../global/config/dbConn.php';

    $stmt = $myConn->prepare('SELECT 
                                mt_linha AS ordem, 
                                mt_conta AS tipo_conta, 
                                mt_item_papel AS item, 
                                mt_designacao AS designacao, 
                                mt_un AS unidades, 
                                mt_qt AS quantidade, 
                                mt_pu_orcamento AS preco_unitario_orcamento, 
                                mt_val_orcamento AS valor_orcamento, 
                                mt_pu_obra AS preco_unitario_empreiteiro, 
                                mt_val_obra AS valor_empreiteiro 
                                FROM mapa_trabalhos 
                                WHERE mt_check = :codigo 
                                ORDER BY mt_linha ASC');
    
    $stmt->execute(['codigo'=>$codigo]);
    
    echo json_encode(['success'=>true,'data'=>$stmt->fetchAll(PDO::FETCH_ASSOC)], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);

} catch (Throwable $e) {
    error_log($e->getMessage());
    http_response_code(500);
    echo json_encode(['success'=>false,'message'=>'Erro ao consultar o mapa de trabalhos.']);
}
