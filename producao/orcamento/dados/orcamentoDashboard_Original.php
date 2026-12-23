<?php

// ==========================================================
// ORÇAMENTO DASHBOARD
// Grupo -> Rubrica -> Orçamento -> Processo -> Faturas
// ==========================================================

include "../../../global/config/mysqlConnect.php";

header('Content-Type: application/json; charset=utf-8');


// ==========================================================
// ANO
// ==========================================================

if (isset($_GET['anoCorrente'])) {
    $anoCorrente = (int) $_GET['anoCorrente'];
} else {
    $anoCorrente = (int) date('Y');
}


try {

    // Classificação única, aplicada antes de agregar os valores.
    $sqlGrupo = "CASE
        WHEN UPPER(o.orc_tipo) LIKE '%INV%' THEN 'INV'
        WHEN UPPER(o.orc_tipo) LIKE '%FSE%' THEN 'FSE'
        WHEN UPPER(o.orc_tipo) LIKE '%CTR%'
        OR UPPER(o.orc_tipo) LIKE '%PRT%' THEN 'CTR'
        ELSE 'OUTRO'
    END";

    // ======================================================
    // 1. RUBRICAS / TOTAIS DOS CARTÕES
    // ======================================================
    //
    // Mantemos a estrutura já utilizada pelo JavaScript:
    //
    // cod
    // tipo
    // rubrica
    // item
    // previsto
    // adjudicado
    // faturado
    //
    // Depois acrescentamos:
    //
    // orcamentos
    // processos
    //
    // ======================================================

    $sqlRubricas = "
        SELECT
            o.orc_ano AS ano,
            ($sqlGrupo) AS grupo,
            o.orc_rubrica AS cod,

            r.rub_tipo AS tipo,
            r.rub_rubrica AS rubrica,
            r.rub_item AS item,

            COALESCE(
                SUM(o.orc_valor_previsto),
                0
            ) AS previsto

        FROM orcamento o

        LEFT JOIN rubricas r
            ON r.rub_cod = o.orc_rubrica

        WHERE o.orc_ano = :anoCorrente
          AND o.orc_rubrica NOT IN (999)

        GROUP BY
            o.orc_ano,
            ($sqlGrupo),
            o.orc_rubrica,
            r.rub_tipo,
            r.rub_rubrica,
            r.rub_item

        ORDER BY
            ($sqlGrupo),
            o.orc_rubrica,
            r.rub_tipo DESC,
            r.rub_rubrica ASC,
            r.rub_item ASC
    ";

    $stmtRubricas = $mysqlConn->prepare($sqlRubricas);

    $stmtRubricas->execute([
        ':anoCorrente' => $anoCorrente
    ]);

    $rubricas = $stmtRubricas->fetchAll(PDO::FETCH_ASSOC);


    // ======================================================
    // 2. ORÇAMENTOS DO ANO
    // ======================================================

    $sqlOrcamentos = "
        SELECT
            o.orc_check,
            o.orc_rubrica,

            o.orc_ano AS ano,
            o.orc_tipo AS tipo,
            ($sqlGrupo) AS grupo,
            o.orc_regime AS regime,
            o.orc_conta_descritiva AS descritivo,
            o.orc_valor_previsto AS orcamento

        FROM orcamento o

        WHERE o.orc_ano = :anoCorrente
          AND o.orc_rubrica NOT IN (999)

        ORDER BY
            o.orc_rubrica,
            o.orc_regime,
            o.orc_tipo
    ";

    $stmtOrcamentos = $mysqlConn->prepare($sqlOrcamentos);

    $stmtOrcamentos->execute([
        ':anoCorrente' => $anoCorrente
    ]);

    $orcamentos = $stmtOrcamentos->fetchAll(PDO::FETCH_ASSOC);


    // ======================================================
    // 3. PROCESSOS
    // ======================================================

    $sqlProcessos = "
        SELECT
            p.proces_check,
            p.proces_orc_check,

            o.orc_rubrica,
            o.orc_tipo AS orc_tipo,
            ($sqlGrupo) AS grupo,

            p.proces_linha_orc AS linha_orcamento,
            p.proces_linha_se AS linha_se,
            p.proces_padm AS padm,

            proc.proced_regime AS regime,

            p.proces_nome AS designacao,
            p.proces_val_max AS val_max,
            p.proces_report_valores

        FROM processo p

        LEFT JOIN procedimento proc
            ON proc.proced_cod = p.proces_proced_cod

        INNER JOIN orcamento o
            ON o.orc_check = p.proces_orc_check

        WHERE o.orc_ano = :anoCorrente

          AND o.orc_rubrica NOT IN (999)

          AND p.proces_report_valores = 1

        ORDER BY
            o.orc_rubrica,
            p.proces_nome
    ";

    $stmtProcessos = $mysqlConn->prepare($sqlProcessos);

    $stmtProcessos->execute([
        ':anoCorrente' => $anoCorrente
    ]);

    $processos = $stmtProcessos->fetchAll(PDO::FETCH_ASSOC);


    // ======================================================
    // 4. ADJUDICAÇÕES POR PROCESSO
    // ======================================================
    //
    // Mantém a mesma lógica do orcamentoNested.php.
    //
    // ======================================================

    $sqlAdjudicados = "
        SELECT
            h.historico_proces_check AS proces_check,

            COALESCE(
                SUM(h.historico_valor),
                0
            ) AS adjudicado

        FROM historico h

        INNER JOIN processo p
            ON p.proces_check = h.historico_proces_check

        INNER JOIN orcamento o
            ON o.orc_check = p.proces_orc_check

        WHERE o.orc_ano = :anoCorrente

          AND o.orc_rubrica NOT IN (999)

          AND p.proces_report_valores = 1

          AND h.historico_descr_cod IN (
              9,
              14,
              100
          )

        GROUP BY
            h.historico_proces_check
    ";

    $stmtAdjudicados = $mysqlConn->prepare($sqlAdjudicados);

    $stmtAdjudicados->execute([
        ':anoCorrente' => $anoCorrente
    ]);

    $adjudicados = $stmtAdjudicados->fetchAll(PDO::FETCH_ASSOC);


    // ======================================================
    // 5. FATURAS DOS PROCESSOS
    // ======================================================
    //
    // A mesma lógica atualmente existente no Nested:
    //
    // FTN
    // FTC
    // NC
    // REF
    // IND
    //
    // ======================================================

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

        WHERE o.orc_ano = :anoCorrente

          AND o.orc_rubrica NOT IN (999)

          AND p.proces_report_valores = 1

          AND f.fact_tipo IN ('FTN', 'FTC', 'NC', 'REF', 'IND', 'IVA')

          

        ORDER BY
            o.orc_rubrica,
            f.fact_proces_check,
            f.fact_data,
            f.fact_num
    ";

    $stmtFaturas = $mysqlConn->prepare($sqlFaturas);

    $stmtFaturas->execute([
        ':anoCorrente' => $anoCorrente,
        //':anoFatura'   => $anoCorrente
    ]);

    $faturas = $stmtFaturas->fetchAll(PDO::FETCH_ASSOC);


    // 6. Indexar adjudicações e faturas por processo
    $mapAdjudicados = [];
    foreach ($adjudicados as $item) {
        $mapAdjudicados[$item['proces_check']] = (float) $item['adjudicado'];
    }

    $mapFaturas = [];
    foreach ($faturas as $fatura) {
        $mapFaturas[$fatura['fact_proces_check']][] = $fatura;
    }

    // 7. Associar processos exclusivamente ao seu orçamento
    $mapProcessosPorOrcamento = [];
    foreach ($processos as $processo) {
        $id = $processo['proces_check'];
        $processo['adjudicado'] = $mapAdjudicados[$id] ?? 0;
        $processo['faturas'] = $mapFaturas[$id] ?? [];
        $processo['faturado'] = 0;
        foreach ($processo['faturas'] as $fatura) {
            $processo['faturado'] += (float) $fatura['fact_valor'];
        }
        $processo['saldo'] = (float) $processo['val_max'] - $processo['adjudicado'];
        $mapProcessosPorOrcamento[$processo['proces_orc_check']][] = $processo;
    }

    // 8. Agrupar orçamentos por tipo e rubrica
    $mapOrcamentos = [];
    foreach ($orcamentos as $orcamento) {
        $grupo = $orcamento['grupo'];
        $cod = $orcamento['orc_rubrica'];
        $orcamento['processos'] = $mapProcessosPorOrcamento[$orcamento['orc_check']] ?? [];
        $mapOrcamentos[$grupo][$cod][] = $orcamento;
    }

    // 9. Construir cartões a partir da hierarquia única
    // Grupo -> Rubrica -> Orçamento -> Processo -> Faturas
    foreach ($rubricas as &$rubrica) {
        $grupo = $rubrica['grupo'];
        $cod = $rubrica['cod'];
        $rubrica['id'] = $grupo . '|' . $cod;
        $rubrica['orcamentos'] = $mapOrcamentos[$grupo][$cod] ?? [];
        $rubrica['processos'] = [];
        $rubrica['adjudicado'] = 0;
        $rubrica['faturado'] = 0;

        // A lista plana usada pelo JavaScript e PDF deriva dos
        // mesmos orçamentos, evitando associações paralelas.
        foreach ($rubrica['orcamentos'] as $orcamento) {
            foreach ($orcamento['processos'] as $processo) {
                $rubrica['processos'][] = $processo;
                $rubrica['adjudicado'] += $processo['adjudicado'];
                $rubrica['faturado'] += $processo['faturado'];
            }
        }
    }
    unset($rubrica);

    // ======================================================
    // 10. RETORNO FINAL
    // ======================================================
    //
    // IMPORTANTE:
    //
    // Continuamos a devolver diretamente um ARRAY.
    //
    // Portanto isto continua a funcionar:
    //
    // data.forEach(dados => ...)
    //
    // ======================================================

    echo json_encode(
        $rubricas,
        JSON_UNESCAPED_UNICODE
            |
            JSON_PRETTY_PRINT
    );
} catch (PDOException $e) {

    http_response_code(500);

    echo json_encode(
        [
            'error' =>
            'Erro ao consultar a base de dados.',

            'details' =>
            $e->getMessage()
        ],
        JSON_UNESCAPED_UNICODE
            |
            JSON_PRETTY_PRINT
    );
}
