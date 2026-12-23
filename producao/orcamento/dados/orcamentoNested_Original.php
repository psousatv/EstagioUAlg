<?php

include "../../../global/config/mysqlConnect.php";

header('Content-Type: application/json; charset=utf-8');

$itemProcurado = $_GET['itemProcurado'] ?? null;
$anoCorrente   = $_GET['anoCorrente'] ?? date('Y');
$orcTipo = strtoupper(trim((string) ($_GET['orcTipo'] ?? '')));
if ($orcTipo === 'PRT') $orcTipo = 'CTR';
if (!in_array($orcTipo, ['INV', 'FSE', 'CTR'], true)) {
    http_response_code(400);
    echo json_encode(['error' => 'Parâmetro orcTipo inválido ou em falta.'], JSON_UNESCAPED_UNICODE);
    exit;
}
$nomesGrupos = ['INV' => 'Investimentos', 'FSE' => 'Gastos', 'CTR' => 'Protocolos e Contratos'];

if (!$itemProcurado) {
    http_response_code(400);

    echo json_encode([
        "error" => "Parâmetro 'itemProcurado' é obrigatório."
    ], JSON_UNESCAPED_UNICODE);

    exit;
}

try {
    $sqlGrupo = "CASE
        WHEN UPPER(COALESCE(o.orc_tipo, '')) LIKE '%INV%' THEN 'INV'
        WHEN UPPER(COALESCE(o.orc_tipo, '')) LIKE '%FSE%' THEN 'FSE'
        WHEN UPPER(COALESCE(o.orc_tipo, '')) LIKE '%CTR%'
          OR UPPER(COALESCE(o.orc_tipo, '')) LIKE '%PRT%' THEN 'CTR'
        ELSE 'OUTRO'
    END";

    // ==========================================================
    // 1. RUBRICA
    // ==========================================================
    $sqlRubrica = "
        SELECT
            rub_cod AS rubrica,
            rub_tipo AS rubrica_tipo,
            rub_item AS rubrica_descritivo
        FROM rubricas
        WHERE rub_cod = :itemProcurado
    ";

    $stmtRubrica = $mysqlConn->prepare($sqlRubrica);
    $stmtRubrica->execute([
        ':itemProcurado' => $itemProcurado
    ]);

    $rubrica = $stmtRubrica->fetch(PDO::FETCH_ASSOC);

    if (!$rubrica) {
        http_response_code(404);

        echo json_encode([
            "error" => "Rubrica não encontrada."
        ], JSON_UNESCAPED_UNICODE);

        exit;
    }


    // ==========================================================
    // 2. ORÇAMENTOS
    // ==========================================================
    $sqlOrcamentos = "
        SELECT
            orc_check,
            orc_ano AS orcamento_ano,
            orc_tipo AS orcamento_tipo,
            ($sqlGrupo) AS orcamento_grupo,
            orc_regime AS orcamento_regime,
            orc_conta_descritiva AS orcamento_descritivo,
            orc_valor_previsto AS orcamento_valor
        FROM orcamento o
        WHERE orc_rubrica = :itemProcurado
          AND orc_ano = :anoCorrente
          AND ($sqlGrupo) = :orcTipo
        ORDER BY
            orc_regime,
            orc_tipo
    ";

    $stmtOrcamentos = $mysqlConn->prepare($sqlOrcamentos);
    $stmtOrcamentos->execute([
        ':itemProcurado' => $itemProcurado,
        ':anoCorrente'   => $anoCorrente,
        ':orcTipo'      => $orcTipo
    ]);

    $orcamentos = $stmtOrcamentos->fetchAll(PDO::FETCH_ASSOC);
    $rubrica['grupo'] = $orcTipo;
    $rubrica['rubrica_grupo'] = $nomesGrupos[$orcTipo];
    $rubrica['ano'] = $anoCorrente;


    // ==========================================================
    // 3. PROCESSOS
    // ==========================================================
    $sqlProcessos = "
        SELECT
            p.proces_check,
            p.proces_orc_check,
            p.proces_linha_orc AS processo_LOR,
            p.proces_linha_se AS processo_LSE,
            p.proces_padm AS processo_padm,
            proc.proced_regime AS processo_regime,
            p.proces_nome AS processo_designacao,
            p.proces_val_max AS processo_valor_max,
            p.proces_report_valores AS processo_reporta
        FROM processo p
        LEFT JOIN procedimento proc
            ON proc.proced_cod = p.proces_proced_cod
        INNER JOIN orcamento o
            ON o.orc_check = p.proces_orc_check
        WHERE o.orc_rubrica = :itemProcurado
          AND o.orc_ano = :anoCorrente
          AND ($sqlGrupo) = :orcTipo
          AND p.proces_report_valores = 1
        ORDER BY p.proces_nome
    ";

    $stmtProcessos = $mysqlConn->prepare($sqlProcessos);
    $stmtProcessos->execute([
        ':itemProcurado' => $itemProcurado,
        ':anoCorrente'   => $anoCorrente,
        ':orcTipo'      => $orcTipo
    ]);

    $processos = $stmtProcessos->fetchAll(PDO::FETCH_ASSOC);


    // ==========================================================
    // 4. VALORES ADJUDICADOS POR PROCESSO
    // ==========================================================
    $sqlAdjudicados = "
        SELECT
            h.historico_proces_check AS proces_check,
            COALESCE(SUM(h.historico_valor), 0) AS adjudicado
        FROM historico h
        INNER JOIN processo p
            ON p.proces_check = h.historico_proces_check
        INNER JOIN orcamento o
            ON o.orc_check = p.proces_orc_check
        WHERE o.orc_rubrica = :itemProcurado
          AND o.orc_ano = :anoCorrente
          AND ($sqlGrupo) = :orcTipo
          AND p.proces_report_valores = 1
          AND h.historico_descr_cod IN (9, 14, 15, 100)
        GROUP BY h.historico_proces_check
    ";

    $stmtAdjudicados = $mysqlConn->prepare($sqlAdjudicados);
    $stmtAdjudicados->execute([
        ':itemProcurado' => $itemProcurado,
        ':anoCorrente'   => $anoCorrente,
        ':orcTipo'      => $orcTipo
    ]);

    $adjudicados = $stmtAdjudicados->fetchAll(PDO::FETCH_ASSOC);


    // ==========================================================
    // 5. FATURAS DOS PROCESSOS
    // ==========================================================
    $sqlFaturas = "
        SELECT
            f.fact_proces_check,
            e.ent_nome,
            f.fact_auto_num,
            f.fact_auto_data,
            f.fact_tipo,
            f.fact_expediente,
            f.fact_num,
            f.fact_data,
            f.fact_iva,
            f.fact_valor
        FROM factura f
        INNER JOIN processo p
            ON p.proces_check = f.fact_proces_check
        INNER JOIN orcamento o
            ON o.orc_check = p.proces_orc_check
        INNER JOIN entidade e
            ON e.ent_cod = f.fact_ent_cod
        WHERE o.orc_rubrica = :itemProcurado
          AND o.orc_ano = :anoCorrente
          AND ($sqlGrupo) = :orcTipo
          AND p.proces_report_valores = 1
          AND f.fact_tipo IN ('FTN', 'FTC', 'NC', 'REF', 'IND')
          AND YEAR(f.fact_data) = :anoFatura
        ORDER BY
            f.fact_proces_check,
            f.fact_data,
            f.fact_num
    ";

    $stmtFaturas = $mysqlConn->prepare($sqlFaturas);
    $stmtFaturas->execute([
        ':itemProcurado' => $itemProcurado,
        ':anoCorrente'   => $anoCorrente,
        ':orcTipo'      => $orcTipo,
        ':anoFatura'     => $anoCorrente
    ]);

    $faturas = $stmtFaturas->fetchAll(PDO::FETCH_ASSOC);


    // ==========================================================
    // 6. MAPA DE ADJUDICAÇÕES POR PROCESSO
    // ==========================================================
    $mapAdjudicados = [];

    foreach ($adjudicados as $item) {
        $mapAdjudicados[$item['proces_check']] =
            (float) $item['adjudicado'];
    }


    // ==========================================================
    // 7. MAPA DE FATURAS POR PROCESSO
    // ==========================================================
    $mapFaturas = [];

    foreach ($faturas as $fatura) {
        $procesCheck = $fatura['fact_proces_check'];

        if (!isset($mapFaturas[$procesCheck])) {
            $mapFaturas[$procesCheck] = [];
        }

        $mapFaturas[$procesCheck][] = $fatura;
    }


    // ==========================================================
    // 8. ASSOCIAR ADJUDICAÇÃO E FATURAS AOS PROCESSOS
    // ==========================================================
    $mapProcessos = [];

    foreach ($processos as $processo) {
        $procesCheck = $processo['proces_check'];
        $orcCheck    = $processo['proces_orc_check'];

        $processo['adjudicado'] =
            $mapAdjudicados[$procesCheck] ?? 0;

        $processo['faturas'] =
            $mapFaturas[$procesCheck] ?? [];

        if (!isset($mapProcessos[$orcCheck])) {
            $mapProcessos[$orcCheck] = [];
        }

        $mapProcessos[$orcCheck][] = $processo;
    }


    // ==========================================================
    // 9. ASSOCIAR PROCESSOS AOS ORÇAMENTOS
    // ==========================================================
    foreach ($orcamentos as &$orcamento) {
        $orcCheck = $orcamento['orc_check'];

        $orcamento['processos'] =
            $mapProcessos[$orcCheck] ?? [];
    }

    unset($orcamento);


    // ==========================================================
    // 10. RETORNO FINAL
    // Rubrica -> Orçamento -> Processo -> Faturas
    // ==========================================================
    echo json_encode([
        "rubrica" => $rubrica,
        "data"    => $orcamentos
    ], JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
} catch (PDOException $e) {
    http_response_code(500);

    echo json_encode([
        "error"   => "Erro ao consultar a base de dados.",
        "details" => $e->getMessage()
    ], JSON_UNESCAPED_UNICODE);
}
