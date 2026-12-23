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
            o.orc_ano AS ano_origem, o.orc_tipo AS tipo_origem,
            o.orc_regime AS regime_origem, o.orc_rubrica AS rubrica_origem,
            o.orc_conta_descritiva AS descritivo_origem,
            ($sqlGrupo) AS grupo_origem,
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
          AND o.orc_ano <= :anoCorrente
          AND ($sqlGrupo) = :orcTipo
          AND p.proces_report_valores = 1
          AND (o.orc_ano = :anoOrigem 
          OR EXISTS (SELECT 1 FROM plano_pagamentos pp WHERE pp.pp_proces_check = p.proces_check AND pp.pp_ano = :anoPlano) 
          OR EXISTS (SELECT 1 FROM factura fx WHERE fx.fact_proces_check = p.proces_check AND YEAR(fx.fact_data) = :anoExecucao 
          AND fx.fact_tipo IN ('FTN','FTC','NC','IND','IVA')))
        ORDER BY p.proces_nome
    ";

    $stmtProcessos = $mysqlConn->prepare($sqlProcessos);
    $stmtProcessos->execute([
        ':itemProcurado' => $itemProcurado,
        ':anoPlano' => $anoCorrente,
        ':anoOrigem' => $anoCorrente,
        ':anoExecucao' => $anoCorrente,
        ':anoCorrente'   => $anoCorrente,
        ':orcTipo'      => $orcTipo
    ]);

    $processos = $stmtProcessos->fetchAll(PDO::FETCH_ASSOC);

    // Planos agregados por processo, sem multiplicar faturas.
    $sqlPlanos = "SELECT pp.pp_proces_check,
        COUNT(*) AS num_registos,
        MIN(pp.pp_ano) AS pp_ano_inicial,
        SUM(CASE WHEN pp.pp_ano = :anoPlano THEN COALESCE(pp.pp_valor_previsto,0) ELSE 0 END) AS previsto_ano
        FROM plano_pagamentos pp
        INNER JOIN processo p ON p.proces_check = pp.pp_proces_check
        INNER JOIN orcamento o ON o.orc_check = p.proces_orc_check
        WHERE o.orc_rubrica = :itemProcurado AND o.orc_ano <= :anoCorrente
          AND ($sqlGrupo) = :orcTipo AND p.proces_report_valores = 1
        GROUP BY pp.pp_proces_check";
    $stmtPlanos = $mysqlConn->prepare($sqlPlanos);
    $stmtPlanos->execute([
        ':anoPlano' => $anoCorrente,
        ':itemProcurado' => $itemProcurado,
        ':anoCorrente' => $anoCorrente,
        ':orcTipo' => $orcTipo
    ]);
    $mapPlanos = [];
    foreach ($stmtPlanos->fetchAll(PDO::FETCH_ASSOC) as $plano) {
        $mapPlanos[$plano['pp_proces_check']] = $plano;
    }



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
          AND o.orc_ano <= :anoCorrente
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
        LEFT JOIN entidade e
            ON e.ent_cod = f.fact_ent_cod
        WHERE o.orc_rubrica = :itemProcurado
          AND o.orc_ano <= :anoCorrente
          AND ($sqlGrupo) = :orcTipo
          AND p.proces_report_valores = 1
          AND f.fact_tipo IN ('FTN', 'FTC', 'NC', 'REF', 'IND', 'IVA')
          AND YEAR(f.fact_data) <= :anoFatura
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
    // Correspondência anual sem multiplicar processos ou faturas.
    $indices = [];
    $chaves = [];
    foreach ($orcamentos as $orc) {
        $chaves[$orc['orc_check']] = true;
        $chave = json_encode(array_map('strval', [$itemProcurado, $orc['orcamento_tipo'], $orc['orcamento_regime']]));
        $indices[$chave][] = $orc['orc_check'];
    }
    $sinteticos = [];
    foreach ($processos as &$pr) {
        $chave = json_encode(array_map('strval', [$pr['rubrica_origem'], $pr['tipo_origem'], $pr['regime_origem']]));
        $candidatos = $indices[$chave] ?? [];
        if (isset($chaves[$pr['proces_orc_check']])) {
            $destino = $pr['proces_orc_check'];
        } elseif (count($candidatos) === 1) {
            $destino = $candidatos[0];
        } else {
            $destino = 'SEM_DOTACAO|' . hash('sha256', $chave);
            if (!isset($sinteticos[$destino])) {
                $sinteticos[$destino] = true;
                $orcamentos[] = [
                    'orc_check' => $destino,
                    'orc_rubrica' => $pr['rubrica_origem'],
                    'orcamento_tipo' => $pr['tipo_origem'],
                    'orcamento_regime' => $pr['regime_origem'],
                    'orcamento_valor' => 0,
                    'orcamento_ano' => $anoCorrente,
                    'orcamento_grupo' => $pr['grupo_origem'],
                    'orcamento_descritivo' => (count($candidatos) ? '[Correspondência ambígua] ' : '[Sem dotação anual] ') . $pr['descritivo_origem'],
                    'sem_dotacao' => true
                ];
            }
        }
        $pr['orc_check_ano'] = $destino;
        $pr['ano_analise'] = (int)$anoCorrente;
        // Transitado apenas quando o plano tem registos de anos anteriores.
        $anoInicialPlano = $mapPlanos[$pr['proces_check']]['pp_ano_inicial'] ?? null;
        $pr['pp_ano_inicial'] = $anoInicialPlano !== null ? (int)$anoInicialPlano : null;
        $pr['plurianual'] = $pr['pp_ano_inicial'] !== null
            && $pr['pp_ano_inicial'] < (int)$anoCorrente;
    }
    unset($pr);

    $mapProcessos = [];

    foreach ($processos as $processo) {
        $procesCheck = $processo['proces_check'];
        $orcCheck    = $processo['orc_check_ano'];

        $processo['adjudicado'] = $mapAdjudicados[$procesCheck] ?? 0;
        $processo['adjudicado_global'] = $processo['adjudicado'];
        $processo['faturas'] = [];
        $processo['faturado_acumulado'] = 0;
        $processo['faturado_ano'] = 0;
        foreach ($mapFaturas[$procesCheck] ?? [] as $fatura) {
            $valor = $fatura['fact_tipo'] === 'REF' ? 0 : (float)$fatura['fact_valor'];
            $processo['faturado_acumulado'] += $valor;
            if ((int)substr($fatura['fact_data'], 0, 4) === (int)$anoCorrente) {
                $processo['faturas'][] = $fatura;
                $processo['faturado_ano'] += $valor;
            }
        }
        $processo['faturado'] = $processo['faturado_ano'];
        $processo['faturado_transitado'] = $processo['plurianual'] ? $processo['faturado_ano'] : 0;
        $processo['tem_plano_pagamentos'] = array_key_exists($procesCheck, $mapPlanos);
        $processo['plano_pagamentos_ano'] = isset($mapPlanos[$procesCheck]) ? (float)$mapPlanos[$procesCheck]['previsto_ano'] : null;
        $processo['programado_ano'] = $processo['tem_plano_pagamentos']
            ? $processo['plano_pagamentos_ano']
            : $processo['adjudicado'];
        $processo['programado_transitado'] = $processo['plurianual'] ? $processo['programado_ano'] : 0;
        $processo['origem_programado'] = $processo['tem_plano_pagamentos'] ? 'Plano de pagamentos' : 'Adjudicação';
        $processo['saldo_contratual'] = $processo['adjudicado'] - $processo['faturado_acumulado'];
        $processo['saldo'] = $processo['saldo_contratual'];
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
        $orcamento['previsto_original'] = (float)$orcamento['orcamento_valor'];
        $orcamento['faturado_transitado'] = array_sum(array_column($orcamento['processos'], 'faturado_transitado'));
        $orcamento['programado_transitado'] = array_sum(array_column($orcamento['processos'], 'programado_transitado'));
        $orcamento['previsto_ajustado'] = $orcamento['previsto_original'] + $orcamento['programado_transitado'];
        $orcamento['total_programado'] = array_sum(array_column($orcamento['processos'], 'programado_ano'));
        $orcamento['saldo_orcamental'] = $orcamento['previsto_ajustado'] - $orcamento['total_programado'];
        //$orcamento['saldo_orcamental'] = $orcamento['previsto_ajustado'] - $processo['faturado'];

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
