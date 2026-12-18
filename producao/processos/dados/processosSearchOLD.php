<?php
header('Content-Type: application/json; charset=utf-8');
try {
require __DIR__.'/../../../global/config/dbConn.php';
$q=trim((string)($_GET['q']??''));
if(strlen($q)<3 || strlen($q)>200){echo json_encode(['success'=>true,'data'=>[]]);exit;}
$words=preg_split('/\s+/u',$q,-1,PREG_SPLIT_NO_EMPTY); $params=[];$where=[];
foreach($words as $i=>$word){$parts=[];foreach(['p.proces_nome','p.proces_padm','e.ent_nome','e.ent_nif'] as $j=>$col){$key="v{$i}_{$j}";$parts[]="$col LIKE :$key";$params[$key]='%'.$word.'%';}$key="h$i";$parts[]="EXISTS (SELECT 1 FROM historico h WHERE h.historico_proces_check=p.proces_check AND h.historico_num LIKE :$key)";$params[$key]='%'.$word.'%';$where[]='('.implode(' OR ',$parts).')';}
$sql='SELECT p.proces_check,p.proces_padm,p.proces_nome,p.proces_estado_nome,e.ent_nome,e.ent_nif FROM processo p LEFT JOIN entidade e ON e.ent_cod=p.proces_ent_cod WHERE '.implode(' AND ',$where).' ORDER BY p.proces_nome,p.proces_check LIMIT 101';
$stmt=$myConn->prepare($sql);$stmt->execute($params);$rows=$stmt->fetchAll(PDO::FETCH_ASSOC);echo json_encode(['success'=>true,'data'=>array_slice($rows,0,100),'mais'=>count($rows)>100],JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
}catch(Throwable $e){error_log($e->getMessage());http_response_code(500);echo json_encode(['success'=>false,'message'=>'Erro na pesquisa.']);}
