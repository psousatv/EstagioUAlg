
var processoCodigo = [];
var variaveis = [];

// Os resultados da Seleção é redirecionado para a processosResults.html
// Quando se seleciona um processo - obtem a identificação do processo e passa para o "Título"

function processoSelected() { 

  var params = new URLSearchParams(window.location.search);
  var codigo = params.get("codigoProcesso");
  var item = 106;
  var ano = 2026;
  //var item = params.get("codigoProcesso");
  //var ano = params.get("codigoProcesso");

  
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      document.getElementById("processoSelected").innerHTML = this.responseText;
      processoCodigo.push(codigo);
      variaveis.push(codigo, item, ano);    
    }
  }

  xmlhttp.open("GET","dados/processoTitulo.php?codigoProcesso="+codigo,true);
  xmlhttp.send();

        resumoProcesso(codigo);
        historicoProcesso(codigo);
        fasesProcesso(codigo); // Milestones
        resumoCCP(codigo);
        relacoesProcesso(codigo);
        Financeiro(codigo);
        //pagamentosProcesso(codigo); // Plano de Pagamentos
        faturasProcesso(codigo); // Detalhes daas Faturas
        //garantiasProcesso(codigo);

};


// Resumo do Processo
function resumoProcesso(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      data = document.getElementById("lstResumo").innerHTML = this.responseText;

    }
  }
  xmlhttp.open("GET","dados/processoResumo.php?codigoProcesso="+codigo,true);
  xmlhttp.send();

};

// Fases do Processo - Milestones
function fasesProcesso(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      document.getElementById("lstFasesProcesso").innerHTML = this.responseText;

      console.log("Milestones: ", this.responseText);
    }
  }
  xmlhttp.open("GET","dados/processoMilestones.php?codigoProcesso="+codigo,true);
  xmlhttp.send();
};

// REsumo do Processo - Enquadramento CCP
function resumoCCP(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      document.getElementById("lstResumoCCP").innerHTML = this.responseText;

    }
  }
  xmlhttp.open("GET","dados/processoResumoCCP.php?codigoProcesso="+codigo,true);
  xmlhttp.send();
};

// Histórico
function historicoProcesso(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      document.getElementById("lstHistorico").innerHTML = this.responseText;
    }
  }

  xmlhttp.open("GET","dados/processoHistorico.php?codigoProcesso="+codigo,true);
  xmlhttp.send();
};

// Relacoes
function relacoesProcesso(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      document.getElementById("lstRelacoes").innerHTML = this.responseText;
    }
  }

  xmlhttp.open("GET","dados/processoRelacoes.php?codigoProcesso=" + codigo, true);
  xmlhttp.send();
};

// Plano de Pagamentos
//function pagamentosProcesso(codigo) {
//  var xmlhttp = new XMLHttpRequest();
//  xmlhttp.onreadystatechange = function() {
//    if (this.readyState == 4 && this.status == 200) {
//      document.getElementById("lstPagamentos").innerHTML = this.responseText;
//    }
//  }
//
//  xmlhttp.open("GET","dados/processoFinanceiro.php?codigoProcesso="+codigo,true);
//  xmlhttp.send();
//};

//Financeiro
function Financeiro(codigoProcesso){
  //const codigoProcesso = new URLSearchParams(window.location.search).get("codigoProcesso");
  // Carregar tabelas financeiras
  ProcessoObra.Financeiro.carregar(codigoProcesso, 'tabelaPrevisto', 'tabelaRealizado');
  // Carregar cartões
  ProcessoObra.Cartoes.carregar(codigoProcesso, 'lstObraCartoes', 'cartaoGrauExecucao');
  // Criar gráfico
  ProcessoObra.Grafico.criar(codigoProcesso, 'lstObraGrafico');
};

// Facturas
function faturasProcesso(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      document.getElementById("lstFaturas").innerHTML = this.responseText;
    }
  }
  
  xmlhttp.open("GET","dados/processoFaturas.php?codigoProcesso=" + codigo,true);
  xmlhttp.send();
};

// Garantias
//function garantiasProcesso(codigo) {
//  var xmlhttp = new XMLHttpRequest();
//  xmlhttp.onreadystatechange = function() {
//    if (this.readyState == 4 && this.status == 200) {
//      document.getElementById("lstGarantias").innerHTML = this.responseText;
//    }
//
//    
//  }
//  
//  xmlhttp.open("GET","dados/processoGarantias.php?codigoProcesso="+codigo,true);
//  xmlhttp.send();
//};

// Botões
// Ao clicar nos botões, redireciona para a página ou rotina selecionada
function redirectObras(){
  var obrasURL = "../../producao/obras/obraResults.html?codigoProcesso=" + processoCodigo;
  //window.open(obrasURL, "_blank");
  window.location.href = obrasURL;
};
//Orçamento
function redirectOrcamento(){
  var obrasURL = "../../producao/orcamento/orcamentoNested.html?itemProcurado=" + variaveis[1] + "&anoCorrente=" + variaveis[2];
  //window.open(obrasURL, "_blank");
  window.location.href = obrasURL;
};
function redirectHome(){
  var URL = "../../producao/obras/processoSearch.html";
  //window.open(URL, "_blank");
  window.location.href = URL;
};

// Os resultados da Seleção é redirecionado para a processosResults.html
// Quando se seleciona um processo - obtem a identificação do processo e passa para o "Título"
function redirectProcesso(codigo) {
  var xmlhttp = new XMLHttpRequest();
  xmlhttp.onreadystatechange = function() {
    if (this.readyState == 4 && this.status == 200) {
      //document.getElementById("Avisos").style.display = "none";

      var params = codigo;
      var URL = "processoResults.html?codigoProcesso=" + params;
      //window.open(URL, "_blank");
      window.location.href = URL;
    }
  }

  xmlhttp.open("GET","../_search/searchEngine.php?codigoProcesso="+ codigo, true);
  xmlhttp.send();

};

function redirectInformacoesCPV(){
  window.alert("Futuramente listará as Aquisições da mesma natureza");
};

// =========================
// EXPORTA PARA PDF - Fases do Processo
// =========================
async function criarPDFFases() {
  
  const codigo = processoCodigo;
  const resposta = await fetch(
      `dados/processoMilestones.php?codigoProcesso=${codigo}&formato=json`
  );

  if (!resposta.ok) {
      throw new Error("Não foi possível obter os dados do processo.");
  }

  const { pontos, contexto } = await resposta.json();

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF("p", "mm", "a4");


    // -----------------------------
    // Construção das linhas
    // -----------------------------
    const linhas = pontos.map(p => ([
        p.documento,
        formatarData(p.data_doc),
        formatarData(p.data_val),
        p.refer ?? "",
        p.notas ?? "",
        formatarEuro(p.valor) ?? ""
    ]));

    // -----------------------------
    // Cabeçalho
    // -----------------------------

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);

    doc.text(
        "Relatório das Fases do Processo",
        15,
        15
    );


    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);

    let y = 24;

    // Processo com quebra automática
    const linhasProcesso = doc.splitTextToSize(
        `Processo: ${contexto.nome ?? "-"}`, 180);
    doc.text(linhasProcesso, 15, y);
    y += linhasProcesso.length * 5;
    
    //Resumo
    const linhasResumo = doc.splitTextToSize(`Resumo: ${contexto.resumo ?? "-"}`, 180);
    doc.text(linhasResumo, 15, y);
    
    // Desce conforme o número de linhas do processo
    y += linhasResumo.length * 5;
    // Restantes informações
    const info = [
        `Candidatura: ${contexto.candidatura ?? "-"}`,
        `Regime: ${contexto.regime ?? "-"}`,
        `Contrato: ${contexto.contrato ?? "-"}`,
        `Procedimento: ${contexto.procedimento ?? "-"}`,
        `CPV Principal: ${contexto.cpv1 ?? "-"}`,
        `CPV Secundário: ${contexto.cpv2 ?? "-"}`
    ];

    info.forEach(linha => {

        doc.text(linha, 15, y);
        y += 5;

    });


    // -----------------------------
    // Tabela
    // -----------------------------
    doc.autoTable({

        startY: y + 8,

        theme: "grid",

        head: [[
            "Documento",
            "Emissão",
            "Validação",
            "Referência",
            "Notas",
            "Valor"
        ]],

        body: linhas,

        styles: {
            font: "helvetica",
            fontSize: 8,
            cellPadding: 2,
            valign: "middle",
            overflow: "linebreak",
            lineWidth: 0.1
        },

        headStyles: {
            fillColor: [0, 102, 204],
            textColor: 255,
            fontStyle: "bold",
            halign: "center",
            valign: "middle"
        },

        alternateRowStyles: {
            fillColor: [245, 245, 245]
        },

        columnStyles: {

            // Documento
            0: {cellWidth: 30},
            // Emissão
            1: {cellWidth: 22, halign: "center"},
            // Validação
            2: {cellWidth: 22, halign: "center"},
            // Referência
            3: {cellWidth: 35},
            // Notas
            4: {cellWidth: "auto"},
            // Notas
            5: {cellWidth: 25, halign: "right"}
        },

        margin: {
            left: 10,
            right: 10
        },

        didDrawPage: function () {

            

        }

    });

    // -----------------------------
    // Footer: Página X de Y
    // -----------------------------

    const totalPaginas = doc.getNumberOfPages();
    const altura = doc.internal.pageSize.height;
    const largura = doc.internal.pageSize.width;

    for (let i = 1; i <= totalPaginas; i++) {

        doc.setPage(i);

        doc.setDrawColor(180);

        doc.line(
            10,
            altura - 12,
            largura - 10,
            altura - 12
        );


        doc.setFontSize(8);
        doc.setTextColor(120);

        // Data à esquerda
        doc.text(
            `Data: ${new Date().toLocaleDateString("pt-PT")}`,
            10,
            altura - 6
        );


        // Página X de Y à direita
        doc.text(
            `Página ${i} de ${totalPaginas}`,
            largura - 10,
            altura - 6,
            {
                align: "right"
            }
        );
    }

    return {
      doc,
      codigo
  };
}

async function previewFases() {
  try {
    const { doc } = await criarPDFFases();
    window.open(doc.output("bloburl"), "_blank");
  } catch (erro) {
    console.error(erro);
    alert("Erro ao gerar o PDF.");
  }
}

async function exportarFases() {
  try {
    const { doc, codigo } = await criarPDFFases();
    doc.save(`Processo_${codigo}.pdf`);
  } catch (erro) {
    console.error(erro);
    alert("Erro ao gerar o PDF.");
  }
}


function formatarEuro(valor){
  return new Intl.NumberFormat('de-DE', {minimumFractionDigits: 2}).format(valor || 0) + '€';
}

function formatarData(data) {
  if (!data) return "";
  const d = new Date(data);
  if (isNaN(d)) return data;
  return d.toLocaleDateString("pt-PT");
}

function imprimeRelatorio() {

  // ==================================================
  // LOCALIZAR E VALIDAR A TABELA
  // ==================================================

  const tabela = document.querySelector('.balanco-table');

  if (!tabela) {
      alert('Não foi possível localizar a tabela de balanço.');
      return;
  }

  const linhas = tabela.querySelectorAll(
      'tbody tr.linha-documento'
  );

  if (!linhas.length) {
      alert('Não existem documentos para imprimir.');
      return;
  }

  // ==================================================
  // IDENTIFICAÇÃO DO PROCESSO
  // ==================================================

  const nomeProcesso =
      (linhas[0].dataset.processo || '').trim() ||
      'Processo não identificado';

  const codigoProcesso =
      tabela.dataset.processo ||
      new URLSearchParams(window.location.search)
          .get('codigoProcesso') ||
      '';

  // ==================================================
  // CONFIGURAÇÃO DO PDF — A4 VERTICAL
  // ==================================================

  const { jsPDF } = window.jspdf;

  const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4'
  });

  const larguraPagina = doc.internal.pageSize.getWidth();
  const alturaPagina = doc.internal.pageSize.getHeight();

  const margem = 10;
  const larguraUtil = larguraPagina - margem * 2;

  const azul = [23, 76, 120];
  const branco = [255, 255, 255];
  const cinzento = [237, 241, 245];

  const dataEmissao = new Date().toLocaleDateString('pt-PT');

  // ==================================================
  // DIMENSIONAMENTO DINÂMICO DO CABEÇALHO
  // ==================================================

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);

  const linhasNomeProcesso = doc.splitTextToSize(
      nomeProcesso,
      larguraUtil - 8
  );

  const alturaCabecalho =
      16 + (linhasNomeProcesso.length * 5);

  const posicaoInformacao =
      10 + alturaCabecalho + 6;

  const inicioTabela =
      posicaoInformacao + 5;

  // ==================================================
  // CONVERSÃO DE VALORES MONETÁRIOS
  // ==================================================

  function converterValor(valor) {

      return Number(
          String(valor || '0')
              .replace(/\s/g, '')
              .replace(/\./g, '')
              .replace(',', '.')
              .replace(/€/g, '')
              .replace(/−/g, '-')
      ) || 0;

  }

  // ==================================================
  // CABEÇALHO DA TABELA
  // ==================================================

  const cabecalho = [[
      'Expediente',
      'Auto',
      'Data',
      'Documento',
      'Valor',
      'IVA'
  ]];

  const corpo = [];

  // ==================================================
  // AGRUPAR DOCUMENTOS POR ENTIDADE
  // ==================================================

  const grupos = new Map();

  let totalGeralValor = 0;
  let totalGeralIVA = 0;

  linhas.forEach(linha => {

      const celulas = Array.from(linha.cells).map(
          celula => celula.textContent.trim()
      );

      // ----------------------------------------------
      // IDENTIFICAÇÃO DA ENTIDADE
      // ----------------------------------------------

      const entidade =
          (linha.dataset.entidade || '').trim() ||
          'Entidade não identificada';

      const chaveEntidade =
          entidade.toLocaleUpperCase('pt-PT');

      // ----------------------------------------------
      // IDENTIFICAÇÃO DO DOCUMENTO
      // ----------------------------------------------

      const documento = celulas[1];

      const tipo = documento
          .split('_')[0]
          .trim()
          .toUpperCase();

      // ----------------------------------------------
      // VALORES MONETÁRIOS EM CÊNTIMOS
      // ----------------------------------------------

      const valor = Math.round(
          converterValor(celulas[5]) * 100
      );

      const iva = Math.round(
          converterValor(celulas[9]) * 100
      );

      // ----------------------------------------------
      // CRIAR GRUPO DA ENTIDADE
      // ----------------------------------------------

      if (!grupos.has(chaveEntidade)) {

          grupos.set(chaveEntidade, {
              entidade: entidade,
              documentos: [],
              totalValor: 0,
              totalIVA: 0
          });

      }

      const grupo = grupos.get(chaveEntidade);

      // ----------------------------------------------
      // GUARDAR DOCUMENTO
      // Nova ordem das colunas
      // ----------------------------------------------

      grupo.documentos.push([

          celulas[0],                // Expediente
          celulas[3],                // Auto
          celulas[2],                // Data
          celulas[1],                // Documento
          formatarEuro(valor / 100), // Valor
          formatarEuro(iva / 100)    // IVA

      ]);

      // ----------------------------------------------
      // ACUMULAR SUBTOTAIS E TOTAL GERAL
      // ----------------------------------------------

      if (tipo !== 'REF' && tipo !== 'IVA') {

          grupo.totalValor += valor;
          grupo.totalIVA += iva;

          totalGeralValor += valor;
          totalGeralIVA += iva;

      }

  });

  // ==================================================
  // ORDENAR ENTIDADES ALFABETICAMENTE
  // ==================================================

  const gruposOrdenados = Array.from(
      grupos.values()
  ).sort((a, b) =>

      a.entidade.localeCompare(
          b.entidade,
          'pt-PT',
          { sensitivity: 'base' }
      )

  );

  // ==================================================
  // ESTILOS DOS GRUPOS E TOTAIS
  // ==================================================

  const estiloGrupo = {
      fillColor: [220, 229, 237],
      textColor: azul,
      fontStyle: 'bold',
      fontSize: 9,
      halign: 'left',
      cellPadding: 2.5
  };

  const estiloSubtotal = {
      fillColor: cinzento,
      textColor: azul,
      fontStyle: 'bold',
      halign: 'right',
      cellPadding: 2.5
  };

  const estiloTotal = {
      fillColor: azul,
      textColor: branco,
      fontStyle: 'bold',
      halign: 'right',
      cellPadding: 3
  };

  // ==================================================
  // CONSTRUIR CORPO DO RELATÓRIO
  // ==================================================

  gruposOrdenados.forEach(grupo => {

      // ----------------------------------------------
      // CABEÇALHO DA ENTIDADE
      // ----------------------------------------------

      const quantidade = grupo.documentos.length;

      corpo.push([{

          content:
              grupo.entidade.toLocaleUpperCase('pt-PT') +
              '  (' + quantidade +
              (quantidade === 1
                  ? ' documento)'
                  : ' documentos)'),

          colSpan: 6,
          styles: estiloGrupo

      }]);

      // ----------------------------------------------
      // DOCUMENTOS DA ENTIDADE
      // ----------------------------------------------

      grupo.documentos.forEach(documento => {

          corpo.push(documento);

      });

      // ----------------------------------------------
      // SUBTOTAL DA ENTIDADE
      // ----------------------------------------------

      corpo.push([

          {
              content: 'SUBTOTAL',
              colSpan: 4,
              styles: estiloSubtotal
          },

          {
              content: formatarEuro(
                  grupo.totalValor / 100
              ),
              styles: estiloSubtotal
          },

          {
              content: formatarEuro(
                  grupo.totalIVA / 100
              ),
              styles: estiloSubtotal
          }

      ]);

  });

  // ==================================================
  // TOTAL GERAL DO PROCESSO
  // ==================================================

  corpo.push([

      {
          content: 'TOTAL GERAL',
          colSpan: 4,
          styles: estiloTotal
      },

      {
          content: formatarEuro(
              totalGeralValor / 100
          ),
          styles: estiloTotal
      },

      {
          content: formatarEuro(
              totalGeralIVA / 100
          ),
          styles: estiloTotal
      }

  ]);

  // ==================================================
  // CABEÇALHO DO RELATÓRIO
  // ==================================================

  function desenharCabecalho() {

      // ----------------------------------------------
      // BARRA AZUL
      // ----------------------------------------------

      doc.setFillColor(...azul);

      doc.rect(
          margem,
          10,
          larguraUtil,
          alturaCabecalho,
          'F'
      );

      // ----------------------------------------------
      // TÍTULO PRINCIPAL
      // ----------------------------------------------

      doc.setTextColor(...branco);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);

      doc.text(
          'RELATÓRIO DE FATURAÇÃO DO PROCESSO',
          margem + 4,
          17
      );

      // ----------------------------------------------
      // DESIGNAÇÃO DO PROCESSO
      // ----------------------------------------------

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);

      doc.text(
          linhasNomeProcesso,
          margem + 4,
          24,
          {
              lineHeightFactor: 1.28
          }
      );

      // ----------------------------------------------
      // IDENTIFICAÇÃO COMPLEMENTAR
      // ----------------------------------------------

      doc.setTextColor(50, 50, 50);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      if (codigoProcesso) {

          doc.text(
              'Processo: ' + codigoProcesso,
              margem,
              posicaoInformacao
          );

      }

      doc.text(
          'Valores em EUR',
          larguraPagina - margem,
          posicaoInformacao,
          { align: 'right' }
      );

  }

  // ==================================================
  // GERAR TABELA PDF
  // ==================================================

  doc.autoTable({

      head: cabecalho,
      body: corpo,

      startY: inicioTabela,

      margin: {
          top: inicioTabela,
          left: margem,
          right: margem,
          bottom: 20
      },

      theme: 'grid',

      showHead: 'everyPage',

      rowPageBreak: 'avoid',

      tableWidth: larguraUtil,

      // ----------------------------------------------
      // ESTILO GERAL
      // ----------------------------------------------

      styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 1.5,
          textColor: [45, 45, 45],
          lineColor: [215, 220, 225],
          lineWidth: 0.1,
          valign: 'middle',
          overflow: 'linebreak'
      },

      // ----------------------------------------------
      // CABEÇALHO DAS COLUNAS
      // ----------------------------------------------

      headStyles: {
          fillColor: [225, 232, 239],
          textColor: azul,
          fontStyle: 'bold',
          fontSize: 9,
          halign: 'center',
          cellPadding: 2.5
      },

      alternateRowStyles: {
          fillColor: [248, 249, 250]
      },

      // ----------------------------------------------
      // LARGURAS E ALINHAMENTOS
      // Total: 190 mm (A4 vertical)
      // ----------------------------------------------

      columnStyles: {

          // Expediente
          0: {
              cellWidth: 34,
              halign: 'left'
          },

          // Auto
          1: {
              cellWidth: 14,
              halign: 'center'
          },

          // Data
          2: {
              cellWidth: 25,
              halign: 'center'
          },

          // Documento
          3: {
              cellWidth: 47,
              halign: 'left'
          },

          // Valor
          4: {
              cellWidth: 37,
              halign: 'right'
          },

          // IVA
          5: {
              cellWidth: 33,
              halign: 'right'
          }

      },

      // ----------------------------------------------
      // DESTACAR VALORES NEGATIVOS
      // ----------------------------------------------

      didParseCell: function (data) {

          if (
              data.section === 'body' &&
              data.column.index >= 4
          ) {

              const texto = data.cell.text
                  .join('')
                  .trim();

              if (
                  texto.startsWith('-') ||
                  texto.startsWith('−')
              ) {

                  const fundo = data.cell.styles.fillColor;

                  const fundoAzul =
                      Array.isArray(fundo) &&
                      fundo.join(',') === azul.join(',');

                  data.cell.styles.textColor = fundoAzul
                      ? [255, 200, 200]
                      : [190, 30, 30];

              }

          }

      },

      // ----------------------------------------------
      // CABEÇALHO EM TODAS AS PÁGINAS
      // ----------------------------------------------

      didDrawPage: function () {

          desenharCabecalho();

      }

  });

  // ==================================================
  // INFORMAÇÃO COMPLEMENTAR
  // ==================================================

  let posicaoY = doc.lastAutoTable.finalY + 7;

  if (posicaoY + 10 > alturaPagina - 20) {

      doc.addPage();

      desenharCabecalho();

      posicaoY = inicioTabela;

  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);

  doc.text(
      'Total de documentos: ' + linhas.length +
      '  |  Total de entidades: ' + grupos.size,
      margem,
      posicaoY
  );

  doc.setFontSize(8);

  doc.text(
      'Nota: Os subtotais e o total geral excluem ' +
      'os documentos REF e IVA.',
      margem,
      posicaoY + 5
  );

  // ==================================================
  // RODAPÉ E NUMERAÇÃO DAS PÁGINAS
  // ==================================================

  const totalPaginas = doc.internal.getNumberOfPages();

  for (let pagina = 1; pagina <= totalPaginas; pagina++) {

      doc.setPage(pagina);

      // ----------------------------------------------
      // LINHA DIVISÓRIA
      // ----------------------------------------------

      doc.setDrawColor(190, 195, 200);
      doc.setLineWidth(0.2);

      doc.line(
          margem,
          alturaPagina - 14,
          larguraPagina - margem,
          alturaPagina - 14
      );

      // ----------------------------------------------
      // DATA DE EMISSÃO
      // ----------------------------------------------

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(100, 100, 100);

      doc.text(
          'Taviraverde, E.M. | Emitido em: ' + dataEmissao,
          margem,
          alturaPagina - 9
      );

      // ----------------------------------------------
      // NUMERAÇÃO DE PÁGINAS
      // ----------------------------------------------

      doc.text(
          'Página ' + pagina + ' de ' + totalPaginas,
          larguraPagina - margem,
          alturaPagina - 9,
          { align: 'right' }
      );

  }

  // ==================================================
  // PROPRIEDADES DO DOCUMENTO PDF
  // ==================================================

  doc.setProperties({

      title: 'Relatório de Faturação - ' + nomeProcesso,
      subject: nomeProcesso,
      author: 'Taviraverde, E.M.',
      creator: 'Sistema de Gestão de Processos'

  });

  // ==================================================
  // ABRIR PDF NUM NOVO SEPARADOR
  // ==================================================

  window.open(
      doc.output('bloburl'),
      '_blank'
  );

}