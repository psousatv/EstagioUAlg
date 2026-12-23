<?php
// API do módulo Processos. Faturação e planeamento permanecem independentes.
header('Content-Type: application/json; charset=utf-8');

function h($v): string
{
    return htmlspecialchars((string)($v ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function dataHistorico($v): string
{
    if (!$v || substr((string)$v, 0, 10) === '0000-00-00') return '';
    $t = strtotime((string)$v);
    return $t === false ? '' : date('d-m-Y', $t);
}

function obterProcesso(PDO $mysqlConn, int $codigoProcesso): ?array
{
    $stmt = $mysqlConn->prepare('SELECT p.*, pr.proced_regime, pr.proced_contrato, pr.proced_escolha, pr.proced_limite, e.ent_cod, e.ent_nome, e.ent_nif, e.ent_alvara, c1.cpv1_nome, c1.cpv1_referencia, c2.cpv2_nome, d.dep_nome, d.dep_sigla FROM processo p LEFT JOIN procedimento pr ON pr.proced_cod=p.proces_proced_cod LEFT JOIN entidade e ON e.ent_cod=p.proces_ent_cod LEFT JOIN 18cpv1 c1 ON c1.cpv1_cod=p.proces_18cpv1 LEFT JOIN 18cpv2 c2 ON c2.cpv2_cod=p.proces_18cpv2 LEFT JOIN departamento d ON d.dep_cod=p.proces_departamento WHERE p.proces_check=? AND p.proces_cod>0');
    $stmt->execute([$codigoProcesso]);
    return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
}

function renderResumo(array $processo): void
{
    foreach ([$processo] as $row) {
        //Dados Genéricos do Processo
        echo '
  <fieldset class="border p-3 mb-3 resumo-quadro resumo-dados">
    <legend class="badge bg-primary text-white">Dados Genéricos do Processo</legend>
    <div class="row small text-justify">
      <div class="col-md-2 text-primary"><b>Registo/Aprovado: </b></div>
      <div class="col-md-10 text-primary">' . h($row["proces_data_enquadramento"]) . '/' . h($row["proces_data_aprovacao"]) . '</div>  
      <div class="col-md-2 text-primary"><b>Proc. Administrativo: </b></div>
      <div class="col-md-10 text-primary">' . h($row['proces_padm']) . '</div>
      <div class="col-md-2"><b>Identificação: </b></div>
      <div class="col-md-10">(' . h($row['proces_check']) . ') - ' . h($row['proces_nome']) . '
      </div>
      <div class="col-md-2"><b>Descrição: </b></div>
      <div class="col-md-10">' . h($row['proces_obs']) . '</div>
      <div class="col-md-2 text-primary"><b>Adjudicatária: </b></div>
      <div class="col-md-10 text-primary">
        (' . h($row["ent_cod"]) . ') ' . h($row["ent_nome"]) . ' [' . h($row["ent_nif"]) . '] - [' . h($row["ent_alvara"]) . ']
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectInformacoesCPV(' . (int)$row['proces_check'] . ')"></i></mark>
      </div>
      <div class="col-md-2 text-primary"><b>Consignação: </b></div>
      <div class="col-md-10 text-primary">' . h($row["proces_data_csgn"]) . '</div>
      <div class="col-md-2"><b>Estado: </b></div>
      <div class="col-md-10">' . h($row["proces_estado_nome"]) . ': ' . h($row["proces_data_adjudicacao"]) . ' - ' . number_format((float)($row['proces_val_adjudicacoes'] ?? 0), 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>Prazo de Execução: </b></div>
      <div class="col-md-10">' . h($row["proces_prz_exec"]) . ' dias - ' . number_format((float)($row["proces_prz_exec"] ?? 0) / 30, 0) . ' mes(es)</div>
    </div>
  </fieldset>';
        //Enquadramento Legal e Orçamento
        echo '
  <fieldset class="border p-3 mb-3 resumo-quadro resumo-legal">
    <legend class="badge bg-secondary text-white">Enquadramento Legal</legend>
    <div class="row small text-justify">
      <div class="col-md-2 text-primary"><b>Regime: </b></div>
      <div class="col-md-10 text-primary">' . h($row['proced_regime']) . ' - ' . h($row['proces_data_pub_se']) . ' [' . h($row['proces_linha_se']) . ']</div>
      <div class="col-md-2 text-primary"><b>Contrato: </b></div>
      <div class="col-md-10 text-primary">' . h($row['proced_contrato']) . '</div>
      <div class="col-md-2 text-primary"><b>Procedimento: </b></div>
      <div class="col-md-10 text-primary">
        ' . h($row['proced_escolha']) . ' - Limite: ' . number_format((float)($row['proced_limite'] ?? 0), 2, ',', '.') . '€
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectInformacoesCPV(' . (int)$row['proces_proced_cod'] . ')"></i></mark>
      </div>
      <div class="col-md-2 text-primary"><b>CPV Principal: </b></div> 
      <div class="col-md-10 text-primary">
        ' . h($row['proces_18cpv1']) . ' - ' . h($row['cpv1_nome']) . ' - [' . h($row['cpv1_referencia']) . ']
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectInformacoesCPV(' . (int)$row['proces_18cpv1'] . ')"></i></mark>
      </div>
      <div class="col-md-2"><b>CPV Secundário: </b></div> 
      <div class="col-md-10">' . h($row['proces_18cpv2']) . ' - ' . h($row['cpv2_nome']) . '
      </div>
      <div class="col-md-2 text-primary"><b>Valor Base: </b></div>
      <div class="col-md-10 text-primary">' . number_format((float)($row['proces_val_base'] ?? 0), 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>Valor Máximo: </b></div>
      <div class="col-md-10">' . number_format((float)($row['proces_val_max'] ?? 0), 2, ',', '.') . '€</div>
    </div>
  </fieldset>

  <fieldset class="border p-3 mb-3 resumo-quadro resumo-orcamento">
    <legend class="badge bg-info text-white">Orçamento</legend>
    <div class="row small text-justify">
    <div class="col-md-2 text-primary"><b>Departamento: </b></div>
      <div class="col-md-10 text-primary">' . h($row['dep_nome']) . ' [' . h($row['dep_sigla']) . ']</div>
    <div class="col-md-2 text-primary"><b>Orçamento: </b></div>
      <div class="col-md-10 text-primary">' . h($row['proces_orc_ano']) . ' [' . h($row['proces_linha_orc']) . ']</div>
    <div class="col-md-2 text-primary"><b>Área de Atuação: </b></div>
      <div class="col-md-10 text-primary">' . h($row['proces_orc_actividade']) . '</div>
    <div class="col-md-2 text-primary"><b>Rubrica: </b></div> 
      <div class="col-md-10 text-primary">
        [' . h($row['proces_rub_cod']) . '] - ' . h($row['proces_orc_rubrica']) . '
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectOrcamento(' . (int)$row['proces_rub_cod'] . ')"></i></mark>
      </div>
    </div>
  </fieldset>';
        //Candidaturas
        echo '
  <fieldset class="border p-3 mb-3 resumo-quadro resumo-financiamento">
    <legend class="badge bg-success text-white">Financiamento</legend>
    <div class="row small text-justify">
      <div class="col-md-2 text-primary"><b>Financiado: </b></div>
      <div class="col-md-10 text-primary">' . h($row['proces_cand']) . ' - Contrato: ' . h($row['proces_cand_cnt']) . '</div>
      <div class="col-md-2 text-primary"><b>Aprovado: </b></div>
      <div class="col-md-10 text-primary">' . number_format((float)($row['proces_cand_elegivel'] ?? 0), 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>AutoFinanciamento: </b></div>
      <div class="col-md-10">' . number_format((float)($row['proces_cand_nao_elegivel'] ?? 0), 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>Faturado: </b></div>
      <div class="col-md-10">' . number_format((float)($row['proces_val_faturacao'] ?? 0), 2, ',', '.') . '€</div>
      <div class="col-md-2 text-primary"><b>Pedido</b></div>
      <div class="col-md-10 text-primary">' . number_format((float)($row['proces_cand_fundo'] ?? 0), 2, ',', '.') . '€</div>
      <div class="col-md-2 text-success"><b>Reembolsado: </b></div>
      <div class="col-md-10 text-success">' . number_format((float)($row['proces_cand_recebido'] ?? 0), 2, ',', '.') . '€</div>
    </div>
  </fieldset>';
    };
}

function renderCCP(array $p): void
{
    foreach (['Regime' => 'proced_regime', 'Contrato' => 'proced_contrato', 'Procedimento' => 'proced_escolha'] as $label => $campo) echo '<div class="badge bg-warning">' . h($label) . ': ' . h($p[$campo] ?? null) . '</div><br>';
}

function obterHistorico(PDO $mysqlConn, int $codigoProcesso): array
{
    $fases = [
        'Enquadramento' => [0, 1, 2, 3, 51, 52, 53, 54],
        'Procedimento' => [4, 5, 6, 7, 8, 10, 11, 12, 80, 81, 82],
        'Adjudicação' => [13, 14, 44],
        'Contrato' => [16, 17, 19, 40],
        'Preparação da execução' => [60, 61, 62, 63, 64],
        'Execução' => [9, 18, 21, 22, 24, 55],
        'Financiamento' => [91, 92],
        'Garantia' => [25, 26, 27, 28, 30, 40, 41, 42, 43],
        'Contas finais' => [23, 29]
    ];
    // Descobrir a chave primária simples sem assumir o nome da coluna.
    $pk = $mysqlConn->query("SHOW KEYS FROM historico WHERE Key_name='PRIMARY'")->fetchAll(PDO::FETCH_ASSOC);
    $col = count($pk) === 1 ? $pk[0]['Column_name'] : '';
    $chave = preg_match('/^[A-Za-z_][A-Za-z0-9_]*$/D', $col) ? '`' . $col . '`' : 'NULL';
    $stmt = $mysqlConn->prepare('SELECT ' . $chave . ' AS historico_key, historico_descr_cod, historico_dataemissao, historico_datamov, historico_descr_nome, historico_doc, historico_num, historico_valor, historico_obs, historico_notas FROM historico WHERE historico_proces_check=? ORDER BY historico_dataemissao DESC, historico_descr_cod');
    $stmt->execute([$codigoProcesso]);
    $movimentos = $stmt->fetchAll(PDO::FETCH_ASSOC);
    foreach ($movimentos as &$m) {
        $m['fases'] = [];
        foreach ($fases as $nome => $codigos) {
            if (in_array((int)$m['historico_descr_cod'], $codigos, true)) $m['fases'][] = $nome;
        }
        if (!$m['fases']) $m['fases'][] = 'Outros movimentos';
    }
    unset($m);
    return ['fases' => array_merge(array_keys($fases), ['Outros movimentos']), 'movimentos' => $movimentos];
}

function renderRelacoes(PDO $mysqlConn, int $codigoProcesso, array $processo): void
{
    $processos = [$processo];

    // Processos Relacionados
    $processosRelacionados = 'SELECT proces_rel_sec, proces_estado_nome, proces_padm, proces_nome
                          FROM processo_relacoes
                          INNER JOIN processo ON proces_check = proces_rel_sec
                          WHERE proces_rel_prin = :codigoProcesso
                          ORDER BY proces_cod, proces_sub';
    $stmt = $mysqlConn->prepare($processosRelacionados);
    $stmt->execute(['codigoProcesso' => $codigoProcesso]);
    $relacoes = $stmt->fetchAll(PDO::FETCH_ASSOC);
    $registos = count($relacoes);

    // Renderização HTML segura
?>

    <div class="card resumo-quadro resumo-validacao">
        <div class="card-header bg-danger text-white">Validação de Faturas</div>
        <div class="card-body">
            <ul class="list-group small">
                <?php foreach ($processos as $processo): ?>
                    <li>
                        <span>Departamento que orçamentou a compra:</span>
                        <?= h($processo['dep_sigla']) ?>
                    </li>
                    <li>
                        <span>Atividade:</span>
                        <?= h($processo['proces_orc_actividade']) ?>
                    </li>
                    <li>
                        <span>Orçamento na Rubrica:</span>
                        <?= h($processo['proces_linha_orc']) ?>,
                        <?= h($processo['proces_orc_rubrica']) ?>
                    </li>
                    <li>
                        <span>Setores Especiais:</span>
                        <?= h($processo['proces_linha_se']) ?>
                        <?php if ($processo['proces_data_pub_se']): ?>
                            <a>Publicado no sítio da Taviraverde a</a>
                            <?= h($processo['proces_data_pub_se']) ?>
                        <?php endif; ?>
                    </li>
                    <li>
                        <?php
                        $atividadesPadrao = [
                            'AA - Águas de Abastecimento',
                            'AR - Águas Residuais'
                        ];
                        if (!in_array($processo['proces_orc_actividade'], $atividadesPadrao, true)) {
                            echo '<b>Para a aquisição deve indicar a Atividade (AA ou ARD): </b>';
                        }
                        ?>
                    </li>
                    <li>
                        <b>Recepção/Execução: Em Curso / Encerrada / Terminada, a aguardar fatura final.</b>
                    </li>
                    <li>
                        <b>Documento em condições de liquidar: A indicar superiormente / Em condições de liquidar.</b>
                    </li>
                    <li>
                        <span>Fundos Comunitários:</span>
                        <?= h($processo['proces_cand']) ?>
                        <?= h($processo['proces_cand_cnt']) ?>
                    </li>
                <?php endforeach; ?>
            </ul>
        </div>
    </div>

    <div class="card resumo-quadro resumo-relacoes">
        <div class="card-header bg-warning">Processos Relacionados (<?= $registos ?>)</div>
        <div class="card-body">
            <ul class="list-group">
                <?php foreach ($relacoes as $relacao): ?>
                    <li class="list-group-item" onclick="redirectProcesso(<?= (int)$relacao['proces_rel_sec'] ?>)">
                        <span class="badge bg-info text-white"><?= h($relacao['proces_estado_nome']) ?></span>
                        <?= h($relacao['proces_nome']) ?>
                    </li>
                <?php endforeach; ?>
            </ul>
        </div>
    </div>

<?php
}

function buscarResultados(PDO $conn, int $codigoProcesso, array $descritivos): array
{
    $placeholders = implode(',', array_fill(0, count($descritivos), '?'));

    $sql = "
        SELECT
            d.descr_cod AS codigo,
            d.descr_nome AS documento,

            h.historico_dataemissao AS data_documento,
            h.historico_datamov AS data_validacao_documento,
            h.historico_valor AS valor_documento,
            h.historico_doc AS referencias,
            h.historico_notas AS notas

        FROM descritivos d
        LEFT JOIN (
            SELECT *
            FROM (
                SELECT
                    h1.*,
                    ROW_NUMBER() OVER (
                        PARTITION BY
                            h1.historico_descr_cod
                        ORDER BY
                            CASE
                                WHEN h1.historico_descr_cod = 14
                                THEN h1.historico_dataemissao
                            END ASC,
                            CASE
                                WHEN h1.historico_descr_cod <> 14
                                THEN h1.historico_datamov
                            END DESC
                    ) AS rn
                FROM historico h1
                WHERE h1.historico_proces_check = ?
            ) x
            WHERE x.rn = 1
        ) h
            ON h.historico_descr_cod = d.descr_cod

        WHERE d.descr_cod IN ($placeholders)

        ORDER BY d.descr_cod
    ";

    $stmt = $conn->prepare($sql);

    $params = array_merge([$codigoProcesso], $descritivos);

    $stmt->execute($params);

    return $stmt->fetchAll(PDO::FETCH_ASSOC);
}

/* Criar contexto único do processo*/

function criarContexto(array $resultados, array $base): array
{
    if (empty($resultados)) {
        return [
            'regime' => null,
            'procedimento' => null,
            'contrato' => null,
            'movimentos' => [],
            'valorMovimento4' => null,
            'valorMovimento21' => null,
            'erro' => false,
            'mensagem' => null,
            'nome' => null,
            'resumo' => null,
            'candidatura' => null,
            'cpv1' => null,
            'cpv2' => null,
            'prazo' => null,
            'data14' => null,
            'data18' => null,
            'data60' => null
        ];
    }

    $movimentos = array_values(array_unique(
        array_column($resultados, 'codigo')
    ));

    $valorMovimento4 = null; /*Início de Procedimento*/
    $valorMovimento21 = null; /*Prorrogação/Suspensão*/
    $data14 = null; /*Adjudicação*/
    $data18 = null; /*Consignação*/
    $data60 = null; /*Plano de Segurança*/

    foreach ($resultados as $r) {

        $codigo = (int)$r['codigo'];

        if ($codigo === 4) {
            $valorMovimento4 = $r['valor_documento'] !== null
                ? (float)$r['valor_documento']
                : null;
        }

        if ($codigo === 21) {
            $valorMovimento21 = $r['valor_documento'] !== null
                ? (int)$r['valor_documento']
                : 0;
        }

        /* Data de Adjudicação */
        if ($codigo === 14 && !empty($r['data_documento'])) {
            $data14 = $r['data_documento'];
        }
        /* Data de Consignação */
        if ($codigo === 18 && !empty($r['data_documento'])) {
            $data18 = $r['data_documento'];
        }
        /* Data de Validação do Plano de Segurança */
        if ($codigo === 60 && !empty($r['data_documento'])) {
            $data60 = $r['data_documento'];
        }
    }

    $erro = false;
    $mensagem = null;

    if ($valorMovimento4 === null || $valorMovimento4 == 0) {
        $erro = true;
        $mensagem = 'Início de Procedimento inexistente nos movimentos do processo.';
    }

    return [
        'regime' => $base['regime'] ?? null,
        'procedimento' => $base['procedimento'] ?? null,
        'contrato' => $base['contrato'] ?? null,
        'movimentos' => $movimentos,
        'valorMovimento4' => $valorMovimento4,
        'valorMovimento21' => $valorMovimento21,
        'erro' => $erro,
        'mensagem' => $mensagem,
        'nome' => ($base['padm'] ?? null) . '-' . ($base['processo'] ?? null),
        'resumo' => $base['resumo'] ?? null,
        'candidatura' => $base['candidatura'] ?? null,
        'cpv1' => $base['cpv1'] ?? null,
        'cpv2' => $base['cpv2'] ?? null,

        // NOVOS
        'prazo' => isset($base['prazo']) ? (int)$base['prazo'] : null,
        'data14' => $data14,
        'data18' => $data18,
        'data60' => $data60
    ];
}

//* Calcular a Data de Termo Previsto */

function calcularDataTermoPrevisto(array $ctx): ?string
{
    /*
     * ============================================================
     * EMPREITADA
     * ============================================================
     *
     * A data-base é determinada pelos movimentos 18 e 60.
     *
     * - Movimento 18 é obrigatório.
     * - Se existir movimento 60 posterior ao 18,
     *   a data-base passa a ser a data do movimento 60.
     * - Se o movimento 60 for anterior ao 18,
     *   mantém-se a data do movimento 18.
     */
    if (($ctx['contrato'] ?? '') === 'Empreitada') {

        if (empty($ctx['data18']) || empty($ctx['prazo'])) {
            return null;
        }

        /* Movimento 18 como data-base inicial */
        $dataBase = new DateTime($ctx['data18']);

        /*
         * Verificar movimento 60.
         * Só substitui a data-base se for posterior ao movimento 18.
         */
        if (!empty($ctx['data60'])) {

            $data60 = new DateTime($ctx['data60']);

            if ($data60 > $dataBase) {
                $dataBase = $data60;
            }
        }

        /*
     * ============================================================
     * RESTANTES CONTRATOS
     * ============================================================
     *
     * Se existir movimento 18, utiliza data18.
     * Caso contrário, utiliza data14.
     */
    } else {

        if (empty($ctx['prazo'])) {
            return null;
        }

        if (!empty($ctx['data18'])) {

            $dataBase = new DateTime($ctx['data18']);
        } elseif (!empty($ctx['data14'])) {

            $dataBase = new DateTime($ctx['data14']);
        } else {

            return null;
        }
    }

    /*
     * ============================================================
     * PRAZO CONTRATUAL
     * ============================================================
     */

    $prazo = (int)($ctx['prazo'] ?? 0);

    /*
     * ============================================================
     * MOVIMENTO 21 - SUSPENSÃO / RETOMA
     * ============================================================
     *
     * O valor do movimento 21 corresponde ao número de dias
     * que devem ser acrescentados ao prazo previsto.
     *
     * Se não existir movimento 21, considera 0 dias.
     */

    $diasSuspensao = (int)($ctx['valorMovimento21'] ?? 0);

    /*
     * ============================================================
     * PRAZO TOTAL PREVISTO
     * ============================================================
     *
     * Prazo contratual + dias de suspensão.
     */

    $prazoTotal = $prazo + $diasSuspensao;

    /*
     * ============================================================
     * DATA DE TERMO PREVISTO
     * ============================================================
     */

    $dataBase->modify("+{$prazoTotal} days");

    /*
     * Formato apresentado no Stepper
     */
    return $dataBase->format('d-m-Y');
}

/* Definir fases + regra do movimento 4 + Excessões pelo tipo de procedimento */

function definirFases(array $ctx): array
{
    $fasesBase = [

        'Aquisição de Serviços' => [1, 4, 5, 10, 13, 14, 16, 17, 19, 28],
        'Aquisição de Bens'     => [1, 4, 5, 10, 13, 14, 16, 17, 19, 27],
        'Empreitada'            => [1, 4, 5, 10, 13, 14, 16, 17, 18, 19, 26, 29, 30],

    ];

    /*Movimentos a ignorar */
    $dispensas = [

        'Ajuste Direto Simplificado' => [5, 11, 12, 13, 18, 19, 26, 27, 28, 29, 30],
        'Aquisição de Serviços'      => [11, 12, 26, 27, 29, 30],
        'Aquisição de Bens'          => [11, 12, 26, 28, 29, 30],
        'Empreitada'                 => [11, 12, 27, 28],

    ];

    if ($ctx['erro']) {

        return [[], [
            'erro' => true,
            'mensagem' => $ctx['mensagem']
        ]];
    }

    /* Fases base pelo tipo de contrato */
    $movimentos = $fasesBase[$ctx['contrato']] ?? [];

    /* Regra: movimento 4 < 10000 remove 17*/
    if (
        isset($ctx['valorMovimento4']) &&
        $ctx['valorMovimento4'] < 10000
    ) {

        $movimentos = array_diff($movimentos, [16, 17]);
    }

    /* Aplicar exceções do procedimento*/
    if (
        !empty($ctx['procedimento']) &&
        isset($dispensas[$ctx['procedimento']])
    ) {

        $movimentos = array_diff(
            $movimentos,
            $dispensas[$ctx['procedimento']]
        );
    }

    /* Reindexar array */
    $movimentos = array_values($movimentos);

    return [$movimentos, null];
}

/* Filtrar pontos */

function filtrarPontosControle(array $resultados, array $fases): array
{
    $pontos = [];

    foreach ($resultados as $r) {

        if (in_array($r['codigo'], $fases)) {

            $pontos[] = [
                'codigo'    => (int)$r['codigo'], // NOVO
                'documento' => $r['documento'],
                'data_doc'  => $r['data_documento'],
                'data_val'  => $r['data_validacao_documento'],
                'refer'     => $r['referencias'],
                'notas'     => $r['notas'],
                'valor'     => $r['valor_documento']
            ];
        }
    }

    return $pontos;
}

/* Render HTML */

function gerarHTMLStepper(array $pontos, array $ctx): void
{
    echo '<div class="stepper-wrapper">';

    /*
     * ============================================================
     * CALCULAR DATA DE TERMO PREVISTO
     * ============================================================
     */
    $dataTermoPrevisto = calcularDataTermoPrevisto($ctx);

    /*
     * ============================================================
     * VERIFICAR SE EXISTE REGISTO REAL 26, 27 OU 28
     * ============================================================
     *
     * O código existir em $pontos NÃO significa que exista
     * um registo.
     *
     * Só consideramos existente quando data_doc está preenchida.
     */
    $existeRegistoTermo = false;

    foreach ($pontos as $pt) {

        $codigo = (int)($pt['codigo'] ?? 0);

        if (
            in_array($codigo, [26, 27, 28], true)
            &&
            !empty($pt['data_doc'])
        ) {
            $existeRegistoTermo = true;
            break;
        }
    }

    /*
     * ============================================================
     * CONTROLO DO TERMO PREVISTO
     * ============================================================
     *
     * Garante que o Termo Previsto é apresentado apenas UMA vez.
     */
    $termoPrevistoApresentado = false;

    /*
     * ============================================================
     * GERAR STEPPER
     * ============================================================
     */
    foreach ($pontos as $i => $pt) {

        $status = 'nulo';
        $dias = '';

        $codigo = (int)($pt['codigo'] ?? 0);

        $descritivo = $pt['documento'];

        /*
         * ========================================================
         * TERMO PREVISTO
         * ========================================================
         *
         * Se:
         *
         * 1. Não existir nenhum registo real 26/27/28
         * 2. Estamos num ponto 26/27/28
         * 3. Ainda não apresentámos o Termo Previsto
         *
         * então usamos esse ponto para apresentar
         * a Data de Termo Previsto.
         */
        if (
            !$existeRegistoTermo
            &&
            !$termoPrevistoApresentado
            &&
            in_array($codigo, [26, 27, 28], true)
        ) {

            $descritivo = 'Termo Previsto';

            $dias = $dataTermoPrevisto ?? '';

            $status = 'nulo';

            $termoPrevistoApresentado = true;
        } else {

            /*
             * ====================================================
             * COMPORTAMENTO NORMAL
             * ====================================================
             */
            if (!empty($pt['data_doc'])) {

                $status = 'conforme';

                if (
                    $i > 0
                    && !empty($pt['data_val'])
                    &&
                    !empty($pontos[$i - 1]['data_val'])
                ) {

                    $d1 = new DateTime($pt['data_val']);
                    $d2 = new DateTime($pontos[$i - 1]['data_val']);

                    $dias = $d1->diff($d2)->days;

                    /*
                     * BaseGov
                     */
                    if (
                        $pt['documento'] === 'BaseGov'
                        &&
                        $dias > 20
                    ) {
                        $status = 'desconforme';
                    }
                }
            }
        }

        /*
         * ========================================================
         * BADGE
         * ========================================================
         */
        $badge = $dias !== ''
            ? '<span class="badge rounded-pill bg-'
            . ($status === 'desconforme' ? 'danger' : 'info')
            . ' text-white badge-notification" '
            . 'style="position:absolute;top:0;right:0;'
            . 'transform:translate(50%,-50%);">'
            . $dias .
            '</span>'
            : '';

        /*
         * ========================================================
         * HTML
         * ========================================================
         */
        echo '
        <div class="stepper-item ' . $status . '">

            <div class="step-counter position-relative"
                tabindex="0"
                role="button"
                data-bs-toggle="popover"
                data-bs-trigger="focus"
                data-bs-placement="top"

                title="[E:' . h($pt['data_doc'] ?? '') .
            ' - V:' . h($pt['data_val'] ?? '') .
            '] - ' . h($pt['notas'] ?? '') . '"

                data-bs-content="' . h($pt['data_val'] ?? '') . '">

                ' . ($i + 1) . $badge . '

            </div>

            <div class="step-name badge bg-'
            . ($status === 'conforme'
                ? 'success'
                : ($status === 'desconforme'
                    ? 'danger'
                    : 'secondary'))
            . ' text-white">'
            . h($descritivo) .
            '</div>

        </div>';
    }

    echo '</div>';
}


function obterFases(PDO $conn, int $codigo, array $p): array
{
    $resultados = buscarResultados($conn, $codigo, [1, 4, 5, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 21, 26, 27, 28, 29, 30, 60]);
    $base = [
        'regime' => $p['proced_regime'],
        'contrato' => $p['proced_contrato'],
        'procedimento' => $p['proced_escolha'],
        'padm' => $p['proces_padm'],
        'processo' => $p['proces_nome'],
        'resumo' => $p['proces_obs'],
        'candidatura' => $p['proces_cand'],
        'cpv1' => $p['proces_18cpv1'] . ' - ' . $p['cpv1_nome'],
        'cpv2' => $p['proces_18cpv2'] . ' - ' . $p['cpv2_nome'],
        'prazo' => $p['proces_prz_exec']
    ];

    $ctx = criarContexto($resultados, $base);
    // Total acumulado de prorrogações/suspensões
    $stmt = $conn->prepare("
        SELECT COALESCE(SUM(historico_valor), 0)
        FROM historico
        WHERE historico_proces_check = ?
          AND historico_descr_cod = 21
    ");

    $stmt->execute([$codigo]);

    $ctx['valorMovimento21'] = (int)$stmt->fetchColumn();

    if ($ctx['erro']) {
        return ['erro' => $ctx['mensagem'], 'pontos' => [], 'contexto' => $ctx];
    }
    [$fases, $erro] = definirFases($ctx);
    if ($erro) {
        return ['erro' => $erro['mensagem'], 'pontos' => [], 'contexto' => $ctx];
    }
    return ['pontos' => filtrarPontosControle($resultados, $fases), 'contexto' => $ctx];
}

function capturar(callable $fn): string
{
    ob_start();
    try {
        $fn();
        return ob_get_clean();
    } catch (Throwable $e) {
        ob_end_clean();
        throw $e;
    }
}

function secao(callable $fn): string
{
    try {
        return capturar($fn);
    } catch (Throwable $e) {
        error_log('Secção: ' . $e->getMessage());
        return '<div class="alert alert-warning">Erro ao carregar esta secção.</div>';
    }
}

function responder(array $data, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE | JSON_THROW_ON_ERROR);
}
try {
    require __DIR__ . '/../../../global/config/mysqlConnect.php';
    $codigo = filter_var($_GET['codigoProcesso'] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    if (!$codigo) {
        responder(['success' => false, 'message' => 'Código inválido.'], 400);
        exit;
    }
    $acao = $_GET['acao'] ?? 'inicial';
    $p = obterProcesso($mysqlConn, $codigo);
    if (!$p) {
        responder(['success' => false, 'message' => 'Processo não encontrado.'], 404);
        exit;
    }
    if ($acao === 'ficha') {
        $stmt = $mysqlConn->prepare('SELECT historico_dataemissao, historico_datamov, historico_descr_nome, historico_doc, historico_num, historico_valor, historico_obs, historico_notas FROM historico WHERE historico_proces_check=? ORDER BY historico_dataemissao, historico_descr_cod');
        $stmt->execute([$codigo]);
        responder(['success' => true, 'historico' => $stmt->fetchAll(PDO::FETCH_ASSOC), 'financeiro' => [
            'adjudicado' => $p['proces_val_adjudicacoes'] ?? null,
            'faturado' => $p['proces_val_faturacao'] ?? null
        ]]);
        exit;
    }
    if ($acao === 'historico') {
        responder(['success' => true, 'data' => obterHistorico($mysqlConn, $codigo)]);
        exit;
    }
    if ($acao !== 'inicial') {
        responder(['success' => false, 'message' => 'Ação inválida.'], 400);
        exit;
    }
    try {
        $fases = obterFases($mysqlConn, $codigo, $p);
    } catch (Throwable $e) {
        error_log('Fases: ' . $e->getMessage());
        $fases = ['erro' => 'Erro ao carregar fases.', 'pontos' => [], 'contexto' => []];
    }
    $htmlFases = isset($fases['erro']) ? '<div class="alert alert-warning">' . h($fases['erro']) . '</div>' : secao(fn() => gerarHTMLStepper($fases['pontos'], $fases['contexto']));
    responder(['success' => true, 'data' => ['processo' => array_intersect_key($p, array_flip(['proces_check', 'proces_padm', 'proces_nome', 'proced_contrato'])), 'resumo' => secao(fn() => renderResumo($p)), 'ccp' => secao(fn() => renderCCP($p)), 'milestones' => $htmlFases, 'relacoes' => secao(fn() => renderRelacoes($mysqlConn, $codigo, $p)), 'fases' => $fases]]);
} catch (Throwable $e) {
    error_log('processoResults: ' . $e->getMessage());
    responder(['success' => false, 'message' => 'Erro ao carregar o processo.'], 500);
}
