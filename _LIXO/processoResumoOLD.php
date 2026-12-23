<?php
//session_start();
include "../../../global/config/mysqlConnect.php";

$codigoProcesso = intval($_GET['codigoProcesso']);

//Resumo do Processo
$processoResumo = "SELECT * FROM processo
                  LEFT JOIN procedimento ON proced_cod = proces_proced_cod
                  LEFT JOIN entidade ON ent_cod = proces_ent_cod
                  LEFT JOIN 18cpv1 ON cpv1_cod = proces_18cpv1
                  LEFT JOIN 18cpv2 ON cpv2_cod = proces_18cpv2
                  LEFT JOIN departamento ON dep_cod = proces_departamento
                  WHERE proces_cod > 0 AND proces_check = '" . $codigoProcesso . "'";

$stmt = $mysqlConn->query($processoResumo);
$data = $stmt->fetchAll(PDO::FETCH_ASSOC);

foreach ($data as $row) {
  //Dados Genéricos do Processo
  echo '
  <fieldset class="border p-3 mb-3">
    <legend class="badge bg-primary text-white">Dados Genéricos do Processo</legend>
    <div class="row small text-justify">
      <div class="col-md-2 text-primary"><b>Registo/Aprovado: </b></div>
      <div class="col-md-10 text-primary">' . $row["proces_data_enquadramento"] . '/' . $row["proces_data_aprovacao"] . '</div>  
      <div class="col-md-2 text-primary"><b>Proc. Administrativo: </b></div>
      <div class="col-md-10 text-primary">' . $row['proces_padm'] . '</div>
      <div class="col-md-2"><b>Identificação: </b></div>
      <div class="col-md-10">(' . $row['proces_check'] . ') - ' . $row['proces_nome'] . '
      </div>
      <div class="col-md-2"><b>Descrição: </b></div>
      <div class="col-md-10">' . $row['proces_obs'] . '</div>
      <div class="col-md-2 text-primary"><b>Adjudicatária: </b></div>
      <div class="col-md-10 text-primary">
        (' . $row["ent_cod"] . ') ' . $row["ent_nome"] . ' [' . $row["ent_nif"] . '] - [' . $row["ent_alvara"] . ']
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectInformacoesCPV(' . $row['proces_check'] . ')"></i></mark>
      </div>
      <div class="col-md-2 text-primary"><b>Consignação: </b></div>
      <div class="col-md-10 text-primary">' . $row["proces_data_csgn"] . '</div>
      <div class="col-md-2"><b>Estado: </b></div>
      <div class="col-md-10">' . $row["proces_estado_nome"] . ': ' . $row["proces_data_adjudicacao"] . ' - ' . number_format($row['proces_val_adjudicacoes'], 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>Prazo de Execução: </b></div>
      <div class="col-md-10">' . $row["proces_prz_exec"] . ' dias - ' . number_format($row["proces_prz_exec"] / 30, 0) . ' mes(es)</div>
    </div>
  </fieldset>';
  //Enquadramento Legal e Orçamento
  echo '
  <fieldset class="border p-3 mb-3">
    <legend class="badge bg-secondary text-white">Enquadramento Legal</legend>
    <div class="row small text-justify">
      <div class="col-md-2 text-primary"><b>Regime: </b></div>
      <div class="col-md-10 text-primary">' . $row['proced_regime'] . ' - ' . $row['proces_data_pub_se'] . ' [' . $row['proces_linha_se'] . ']</div>
      <div class="col-md-2 text-primary"><b>Contrato: </b></div>
      <div class="col-md-10 text-primary">' . $row['proced_contrato'] . '</div>
      <div class="col-md-2 text-primary"><b>Procedimento: </b></div>
      <div class="col-md-10 text-primary">
        ' . $row['proced_escolha'] . ' - Limite: ' . number_format($row['proced_limite'], 2, ',', '.') . '€
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectInformacoesCPV(' . $row['proces_proced_cod'] . ')"></i></mark>
      </div>
      <div class="col-md-2 text-primary"><b>CPV Principal: </b></div> 
      <div class="col-md-10 text-primary">
        ' . $row['proces_18cpv1'] . ' - ' . $row['cpv1_nome'] . ' - [' . $row['cpv1_referencia'] . ']
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectInformacoesCPV(' . $row['proces_18cpv1'] . ')"></i></mark>
      </div>
      <div class="col-md-2"><b>CPV Secundário: </b></div> 
      <div class="col-md-10">' . $row['proces_18cpv2'] . ' - ' . $row['cpv2_nome'] . '
      </div>
      <div class="col-md-2 text-primary"><b>Valor Base: </b></div>
      <div class="col-md-10 text-primary">' . number_format($row['proces_val_base'], 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>Valor Máximo: </b></div>
      <div class="col-md-10">' . number_format($row['proces_val_max'], 2, ',', '.') . '€</div>
    </div>
  </fieldset>

  <fieldset class="border p-3 mb-3">
    <legend class="badge bg-info text-white">Orçamento</legend>
    <div class="row small text-justify">
    <div class="col-md-2 text-primary"><b>Departamento: </b></div>
      <div class="col-md-10 text-primary">' . $row['dep_nome'] . ' [' . $row['dep_sigla'] . ']</div>
    <div class="col-md-2 text-primary"><b>Orçamento: </b></div>
      <div class="col-md-10 text-primary">' . $row['proces_orc_ano'] . ' [' . $row['proces_linha_orc'] . ']</div>
    <div class="col-md-2 text-primary"><b>Área de Atuação: </b></div>
      <div class="col-md-10 text-primary">' . $row['proces_orc_actividade'] . '</div>
    <div class="col-md-2 text-primary"><b>Rubrica: </b></div> 
      <div class="col-md-10 text-primary">
        [' . $row['proces_rub_cod'] . '] - ' . $row['proces_orc_rubrica'] . '
        <mark class="bg-warning"><i class="fa-solid fa-binoculars" onclick="redirectOrcamento(' . $row['proces_rub_cod'] . ')"></i></mark>
      </div>
    </div>
  </fieldset>';
  //Candidaturas
  echo '
  <fieldset class="border p-3 mb-3">
    <legend class="badge bg-success text-white">Financiamento</legend>
    <div class="row small text-justify">
      <div class="col-md-2 text-primary"><b>Financiado: </b></div>
      <div class="col-md-10 text-primary">' . $row['proces_cand'] . ' - Contrato: ' . $row['proces_cand_cnt'] . '</div>
      <div class="col-md-2 text-primary"><b>Aprovado: </b></div>
      <div class="col-md-10 text-primary">' . number_format($row['proces_cand_elegivel'], 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>AutoFinanciamento: </b></div>
      <div class="col-md-10">' . number_format($row['proces_cand_nao_elegivel'], 2, ',', '.') . '€</div>
      <div class="col-md-2"><b>Faturado: </b></div>
      <div class="col-md-10">' . number_format($row['proces_val_faturacao'], 2, ',', '.') . '€</div>
      <div class="col-md-2 text-primary"><b>Pedido</b></div>
      <div class="col-md-10 text-primary">' . number_format($row['proces_cand_fundo'], 2, ',', '.') . '€</div>
      <div class="col-md-2 text-success"><b>Reembolsado: </b></div>
      <div class="col-md-10 text-success">' . number_format($row['proces_cand_recebido'], 2, ',', '.') . '€</div>
    </div>
  </fieldset>';
};
