<?php

declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
ini_set('display_errors', '0');
try {
  $ano = filter_var($_GET['anoCorrente'] ?? date('Y'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1900, 'max_range' => 9999]]);
  if ($ano === false) {
    http_response_code(400);
    echo json_encode(['error' => 'Ano inválido.']);
    exit;
  }
  require __DIR__ . '/../../../global/config/mysqlConnect.php';
  $anos = $mysqlConn->query('SELECT DISTINCT se_ano FROM setores_especiais WHERE se_ano IS NOT NULL ORDER BY se_ano DESC')->fetchAll(PDO::FETCH_COLUMN);
  $stmt = $mysqlConn->prepare('SELECT se_check, se_linha_se AS linha_se, se_linha_orcamento AS linha_orcamento, se_data_publicacao AS data_publicacao, se_descritivo AS descritivo, se_valor AS valor_publicado, se_estado AS estado FROM setores_especiais WHERE se_ano = :ano ORDER BY se_linha_se');
  $stmt->execute(['ano' => $ano]);
  $linhas = $stmt->fetchAll(PDO::FETCH_ASSOC);
  $stmt = $mysqlConn->prepare("SELECT s.se_check, p.proces_check, p.proces_padm,
        p.proces_contrato, p.proces_estado_nome, p.proces_nome, p.proces_val_max,
        COALESCE((SELECT SUM(h.historico_valor) FROM historico h
            WHERE h.historico_proces_check = p.proces_check
              AND h.historico_descr_cod IN (9,14,100)), 0) AS proces_val_adjudicacoes,
        COALESCE((SELECT SUM(CASE WHEN f.fact_tipo = 'NC' THEN -ABS(f.fact_valor)
            ELSE f.fact_valor END) FROM factura f
            WHERE f.fact_proces_check = p.proces_check
              AND f.fact_tipo IN ('FTN','FTC','NC')), 0) AS proces_val_faturacao,
        po.proced_regime, p.proces_proced_cod
        FROM setores_especiais s
        JOIN processo p ON p.proces_linha_se = s.se_check
        JOIN procedimento po ON p.proces_proced_cod = po.proced_cod
        WHERE s.se_ano = :ano AND p.proces_report_valores = 1
          AND po.proced_regime = 'Setores Especiais'
        ORDER BY s.se_linha_se, p.proces_proced_cod, p.proces_check");
  $stmt->execute(['ano' => $ano]);
  echo json_encode(['ano' => $ano, 'anos' => $anos, 'listagem' => $linhas, 'processos' => $stmt->fetchAll(PDO::FETCH_ASSOC)], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
  error_log('Setores Especiais: ' . $e->getMessage());
  http_response_code(500);
  echo json_encode(['error' => 'Não foi possível consultar os dados.']);
}
