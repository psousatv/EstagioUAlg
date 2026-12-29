
<?php

header('Content-Type: application/json; charset=utf-8');

try {

    require __DIR__ . '/../../../global/config/mysqlConnect.php';


    // =====================================================
    // 1. PARÂMETROS E VALIDAÇÃO DA PESQUISA
    // =====================================================

    $q = trim((string)($_GET['q'] ?? ''));
    $filter = (string)($_GET['estado'] ?? '');

    $length = function_exists('mb_strlen')
        ? mb_strlen($q)
        : strlen($q);

    if ($length > 200 || ($length > 0 && $length < 3)) {

        http_response_code(400);

        echo json_encode([
            'success' => false,
            'message' => 'Pesquisa inválida.'
        ]);

        exit;
    }


    // =====================================================
    // 2. CONSTRUÇÃO DOS CRITÉRIOS DE PESQUISA
    // =====================================================

    $params = [];

    $where = [
        'p.proces_report_valores = 1'
    ];

    foreach (
        preg_split('/\s+/u', $q, -1, PREG_SPLIT_NO_EMPTY)
        as $i => $word
    ) {

        $parts = [];


        // -------------------------------------------------
        // 2.1. Pesquisa parcial
        //
        // Designação do processo
        // Processo administrativo
        // Nome do fornecedor
        // -------------------------------------------------

        foreach ([
            'p.proces_nome',
            'p.proces_padm',
            'e.ent_nome'
        ] as $j => $col) {

            $key = "v{$i}_{$j}";

            $parts[] = "$col LIKE :$key";

            $params[$key] = '%' . $word . '%';
        }


        // -------------------------------------------------
        // 2.2. Pesquisa exata pelo NIF
        // -------------------------------------------------

        $key = "nif{$i}";

        $parts[] = "e.ent_nif = :$key";

        $params[$key] = $word;


        // -------------------------------------------------
        // 2.3. Pesquisa exata pelo código interno
        // -------------------------------------------------

        $key = "codigo{$i}";

        $parts[] = "CAST(p.proces_check AS CHAR) = :$key";

        $params[$key] = $word;


        // -------------------------------------------------
        // 2.4. Pesquisa parcial de ECF no histórico
        //
        // Apenas referências iniciadas por ECF.
        // Exemplo: ECF.758.2026
        //
        // Exclui referências de outros documentos,
        // independentemente do código do descritivo.
        // -------------------------------------------------

        $key = "h{$i}";

        $parts[] = "EXISTS (
            SELECT 1
            FROM historico h
            WHERE h.historico_proces_check = p.proces_check
              AND h.historico_num LIKE 'ECF.%'
              AND h.historico_num LIKE :$key
        )";

        $params[$key] = '%' . $word . '%';


        // -------------------------------------------------
        // 2.5. Agregação dos critérios por palavra
        // -------------------------------------------------

        $where[] = '(' . implode(' OR ', $parts) . ')';
    }


    // =====================================================
    // 3. TABELAS BASE E CONDIÇÕES SQL
    // =====================================================

    $from = "
        FROM processo p

        LEFT JOIN entidade e
            ON e.ent_cod = p.proces_ent_cod

        LEFT JOIN descritivos d
            ON d.descr_cod = p.proces_estado
    ";

    $condition = $where
        ? ' WHERE ' . implode(' AND ', $where)
        : '';


    // =====================================================
    // 4. ESTADOS E AGRUPAMENTO DOS KPI
    // =====================================================

    $estado = "COALESCE(p.proces_estado, -1)";

    $bucket = "CASE
        WHEN p.proces_estado IN (202, 203) THEN 202
        WHEN p.proces_estado IN (205, 206) THEN 205
        WHEN p.proces_estado IN (219, 220) THEN 219
        WHEN p.proces_estado IN (201, 208, 215)
            THEN p.proces_estado
        ELSE 0
    END";


    // -----------------------------------------------------
    // 4.1. Ordem de apresentação dos KPI
    // -----------------------------------------------------

    $counts = [
        208 => 0,
        205 => 0,
        202 => 0,
        201 => 0,
        219 => 0,
        215 => 0,
        0   => 0
    ];


    // -----------------------------------------------------
    // 4.2. Designações dos estados
    // -----------------------------------------------------

    $labels = [
        0 => 'Outros Estados'
    ];

    $stmt = $mysqlConn->query("
        SELECT
            descr_cod,
            descr_nome
        FROM descritivos
        WHERE descr_cod IN (
            201, 202, 203, 205, 206,
            208, 214, 215, 219, 220
        )
    ");

    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {

        $labels[(int)$row['descr_cod']] =
            $row['descr_nome'];
    }


    // -----------------------------------------------------
    // 4.3. Composição dos títulos dos KPI agrupados
    // -----------------------------------------------------

    // Estados 202 + 203

    $labels[202] =
        ($labels[202] ?? 'Estado 202') . ' / ' .
        ($labels[203] ?? 'Estado 203');


    // Estados 205 + 206

    $labels[205] =
        ($labels[205] ?? 'Estado 205') . ' / ' .
        ($labels[206] ?? 'Estado 206');


    // Estados 219 + 220

    $labels[219] =
        ($labels[219] ?? 'Estado 219') . ' / ' .
        ($labels[220] ?? 'Estado 220');


    // =====================================================
    // 5. AGREGAÇÃO DOS VALORES FINANCEIROS
    //
    // Agregar por processo antes de juntar as tabelas,
    // evitando a multiplicação dos valores financeiros.
    // =====================================================

    $financeFrom = $from . "

        LEFT JOIN (

            SELECT
                historico_proces_check,
                SUM(historico_valor) AS adjudicado

            FROM historico

            WHERE historico_descr_cod IN (9, 14, 15)

            GROUP BY historico_proces_check

        ) hfin
            ON hfin.historico_proces_check = p.proces_check


        LEFT JOIN (

            SELECT
                fact_proces_check,
                SUM(fact_valor) AS faturado

            FROM factura

            GROUP BY fact_proces_check

        ) ffin
            ON ffin.fact_proces_check = p.proces_check
    ";


    // =====================================================
    // 6. CÁLCULO DOS KPI POR ESTADO
    // =====================================================

    $sqlKpis = "

        SELECT
            $bucket AS estado,

            COUNT(*) AS total,

            COALESCE(
                SUM(p.proces_val_max), 0
            ) AS previsto,

            COALESCE(
                SUM(hfin.adjudicado), 0
            ) AS adjudicado,

            COALESCE(
                SUM(ffin.faturado), 0
            ) AS faturado

    " . $financeFrom . $condition . "

        GROUP BY $bucket
    ";

    $stmt = $mysqlConn->prepare($sqlKpis);

    $stmt->execute($params);


    // -----------------------------------------------------
    // 6.1. Inicialização dos valores
    // -----------------------------------------------------

    $zero = [
        'total'      => 0,
        'previsto'   => '0',
        'adjudicado' => '0',
        'faturado'   => '0'
    ];

    $values = [
        'total' => $zero
    ];

    foreach ($counts as $key => $unused) {

        $values[$key] = $zero;
    }


    // -----------------------------------------------------
    // 6.2. Preenchimento dos valores por estado
    // -----------------------------------------------------

    foreach ($stmt->fetchAll(PDO::FETCH_ASSOC) as $row) {

        $key = (int)$row['estado'];

        $values[$key] = [

            'total'      => (int)$row['total'],
            'previsto'   => $row['previsto'],
            'adjudicado' => $row['adjudicado'],
            'faturado'   => $row['faturado']

        ];
    }


    // =====================================================
    // 7. KPI TOTAL DE PROCESSOS
    //
    // Cálculo independente do agrupamento,
    // mantendo a precisão DECIMAL no MySQL.
    // =====================================================

    $sqlTotal = "

        SELECT
            COUNT(*) AS total,

            COALESCE(
                SUM(p.proces_val_max), 0
            ) AS previsto,

            COALESCE(
                SUM(hfin.adjudicado), 0
            ) AS adjudicado,

            COALESCE(
                SUM(ffin.faturado), 0
            ) AS faturado

    " . $financeFrom . $condition;

    $stmt = $mysqlConn->prepare($sqlTotal);

    $stmt->execute($params);

    $values['total'] =
        $stmt->fetch(PDO::FETCH_ASSOC) ?: $zero;

    $values['total']['total'] =
        (int)$values['total']['total'];


    // =====================================================
    // 8. CONSTRUÇÃO DOS KPI PARA RESPOSTA JSON
    // =====================================================

    $kpis = [];

    foreach ($values as $key => $value) {

        $kpis[] = [

            'estado' => (string)$key,

            'nome' => $key === 'total'
                ? 'Total de processos'
                : ($labels[$key] ?? "Estado $key")

        ] + $value;
    }


    // =====================================================
    // 9. LISTAGEM DOS PROCESSOS
    // =====================================================

    $rows = [];

    if ($q !== '' || $filter !== '') {


        // -------------------------------------------------
        // 9.1. Aplicação do filtro por estado
        // -------------------------------------------------

        if ($filter !== '' && $filter !== 'total') {

            if (!array_key_exists($filter, $counts)) {

                http_response_code(400);

                echo json_encode([
                    'success' => false,
                    'message' => 'Estado inválido.'
                ]);

                exit;
            }

            $where[] =
                "($bucket) = CAST(:estadoFiltro AS SIGNED)";

            $params['estadoFiltro'] = $filter;
        }


        // -------------------------------------------------
        // 9.2. Atualização das condições de pesquisa
        // -------------------------------------------------

        $condition = $where
            ? ' WHERE ' . implode(' AND ', $where)
            : '';


        // -------------------------------------------------
        // 9.3. Consulta dos processos
        // -------------------------------------------------

        $sql = "

            SELECT

                p.proces_check,
                p.proces_padm,
                p.proces_nome,
                p.proces_estado,

                d.descr_nome AS proces_estado_nome,

                e.ent_nome,
                e.ent_nif,

                $bucket AS estado_grupo,
                $estado AS estado_normalizado

        " . $from . $condition . "

            ORDER BY

                CASE $bucket

                    WHEN 208 THEN 1
                    WHEN 205 THEN 2
                    WHEN 202 THEN 3
                    WHEN 215 THEN 4
                    WHEN 219 THEN 5
                    WHEN 220 THEN 6

                    ELSE 7

                END,

                $estado,
                p.proces_nome,
                p.proces_check

            LIMIT 101
        ";

        $stmt = $mysqlConn->prepare($sql);

        $stmt->execute($params);

        $rows = $stmt->fetchAll(PDO::FETCH_ASSOC);
    }


    // =====================================================
    // 10. RESPOSTA JSON
    // =====================================================

    echo json_encode([

        'success' => true,

        'data' => array_slice($rows, 0, 100),

        'mais' => count($rows) > 100,

        'kpis' => $kpis

    ], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);


} catch (Throwable $e) {


    // =====================================================
    // 11. TRATAMENTO DE ERROS
    // =====================================================

    error_log($e->getMessage());

    http_response_code(500);

    echo json_encode([

        'success' => false,

        'message' => 'Erro na pesquisa. Consulte o log PHP.'

    ]);
}
