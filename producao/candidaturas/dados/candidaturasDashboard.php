<?php
//session_start();
include "../../../global/config/mysqlConnect.php";


// dados para dashCandidaturas sem interações - Search ou outras
$queryOLD = "SELECT
          proces_cand AS candidatura,
          cs.candsub_estado AS estado,
          cs.candsub_programa AS programa,
          cs.candsub_fundo * 100 AS taxa,
          YEAR(cs.candsub_dt_inicio) AS inicio,
          ROUND(SUM(proces_val_adjudicacoes), 2) AS adjudicado,
          ROUND(SUM(proces_cand_elegivel), 2) AS elegivel,
          ROUND(SUM(proces_val_faturacao), 2) AS faturado,
          ROUND(SUM(proces_cand_recebido), 2) AS recebido,
          COALESCE(ROUND((SUM(proces_val_faturacao) / SUM(proces_val_adjudicacoes)), 4), 0) AS ajudicado_faturado_percent,
          COALESCE(ROUND((SUM(proces_cand_recebido) / SUM(proces_val_faturacao)), 4), 0) AS faturado_recebido_percent,
          COALESCE(ROUND((SUM(proces_cand_recebido) / SUM(proces_cand_elegivel)), 4), 0) AS elegivel_recebido_percent
         FROM processo
         INNER JOIN candidaturas_submetidas cs ON cs.candsub_codigo = proces_cand
         INNER JOIN historico h ON h.historico_proces_check = proces_check
         WHERE proces_cand NOT LIKE '%n.a.%' AND proces_report_valores = 1 
         GROUP BY proces_cand ";
//         ORDER BY YEAR(cs.candsub_dt_inicio) DESC ";

// dados para candidaturasDashboard
$query = "SELECT
    cs.candsub_programa AS programa,
    ca.cand_logo AS logo,
    cs.candsub_aviso AS aviso,
    cs.candsub_codigo AS candidatura,
    cs.candsub_estado AS estado,
    cs.candsub_sigla_departamento AS departamento,
    cs.candsub_dt_aceitacao AS aceitacao,
    cs.candsub_nome AS descricao,
    YEAR(cs.candsub_dt_inicio) AS inicio,
    YEAR(cs.candsub_dt_fim) AS termo,

    cs.candsub_max_elegivel AS elegivel,

    COALESCE(ROUND(
        cs.candsub_max_elegivel *
        cs.candsub_iva *
        cs.candsub_fundo,
        2
    ), 0) AS fundo,

    ROUND(cs.candsub_iva, 2) AS iva,
    ROUND(cs.candsub_forfait, 2) AS forfait,
    ROUND(cs.candsub_fundo, 2) AS taxa,

    COUNT(DISTINCT p.proces_check) AS processos,

    /* Valores financeiros */

    COALESCE(ROUND(SUM(
        COALESCE(ha.adjudicado, 0) *
        COALESCE(p.iva, 1)
    ), 2), 0) AS adjudicado,

    COALESCE(ROUND(SUM(
        COALESCE(fp.faturado, 0) *
        COALESCE(p.iva, 1)
    ), 2), 0) AS faturado,

    COALESCE(ROUND(SUM(ha.pedido), 2), 0) AS pedido,

    COALESCE(ROUND(SUM(ha.recebido), 2), 0) AS recebido,

    /* Percentagem do faturado sobre o adjudicado */

    COALESCE(ROUND(
        SUM(
            COALESCE(fp.faturado, 0) *
            COALESCE(p.iva, 1)
        )
        / NULLIF(
            SUM(
                COALESCE(ha.adjudicado, 0) *
                COALESCE(p.iva, 1)
            ), 0
        ),
        4
    ), 0) AS ajudicado_faturado_percent,

    /* Percentagem do recebido sobre o faturado */

    COALESCE(ROUND(
        SUM(ha.recebido)
        / NULLIF(
            SUM(
                COALESCE(fp.faturado, 0) *
                COALESCE(p.iva, 1)
            ), 0
        ),
        4
    ), 0) AS faturado_recebido_percent,

    /* Percentagem do recebido sobre o fundo com IVA */

    COALESCE(ROUND(
        SUM(ha.recebido)
        / NULLIF(
            cs.candsub_max_elegivel *
            cs.candsub_iva *
            cs.candsub_fundo,
            0
        ),
        4
    ), 0) AS elegivel_recebido_percent,

    /* Percentagem do recebido sobre o fundo sem IVA */

    COALESCE(ROUND(
        SUM(ha.recebido)
        / NULLIF(
            cs.candsub_max_elegivel *
            cs.candsub_fundo,
            0
        ),
        4
    ), 0) AS fundo_recebido_percent

FROM candidaturas_submetidas cs

LEFT JOIN candidaturas_avisos ca
    ON ca.cand_aviso = cs.candsub_aviso

/* Processos associados à candidatura */

LEFT JOIN (
    SELECT
        proces_check,
        proces_tx_iva AS iva,
        proces_cand,
        proces_report_valores
    FROM processo
    WHERE proces_cand NOT LIKE '%n.a.%'
        AND proces_report_valores = 1
) p ON p.proces_cand = cs.candsub_codigo

/* Valores do histórico por processo */

LEFT JOIN (
    SELECT
        historico_proces_check,

        SUM(
            CASE
                WHEN historico_descr_cod = 14
                THEN historico_valor
                ELSE 0
            END
        ) AS adjudicado,

        SUM(
            CASE
                WHEN historico_descr_cod = 91
                THEN historico_valor
                ELSE 0
            END
        ) AS pedido,

        SUM(
            CASE
                WHEN historico_descr_cod = 92
                THEN historico_valor
                ELSE 0
            END
        ) AS recebido

    FROM historico
    GROUP BY historico_proces_check

) ha ON ha.historico_proces_check = p.proces_check

/* Faturação por processo */

LEFT JOIN (
    SELECT
        fact_proces_check,

        SUM(
            CASE
                WHEN fact_tipo IN ('FTN', 'FTC', 'NC', 'REF', 'IND')
                THEN ROUND(fact_valor, 2)
                ELSE 0
            END
        ) AS faturado

    FROM factura
    GROUP BY fact_proces_check

) fp ON fp.fact_proces_check = p.proces_check

GROUP BY cs.candsub_codigo

ORDER BY
    cs.candsub_estado,
    cs.candsub_programa,
    YEAR(cs.candsub_dt_inicio) DESC";

$stmt = $mysqlConn->query($query);
$data = $stmt->fetchAll(PDO::FETCH_ASSOC);

// Set the HTTP Content-Type header to indicate that the response is in JSON format
header('Content-Type: application/json');
echo json_encode($data, JSON_PRETTY_PRINT);
