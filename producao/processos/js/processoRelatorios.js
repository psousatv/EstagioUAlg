async function criarPDFFases() {
  
  const codigo = processoCodigo;
  const { fases } = await obterInicial();
  if (fases.erro) throw new Error(fases.erro);
  const { pontos, contexto } = fases;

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

      if (tipo !== 'REF') {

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
      'os documentos REF.',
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


// Ficha integral do procedimento — independente da aba selecionada.
async function imprimirFichaProcesso() {
    // Abrir imediatamente para evitar bloqueio de pop-ups após o fetch.
    const janela = window.open("", "_blank");
    if (!janela) { alert("Permita a abertura de novos separadores."); return; }
    janela.document.title = "Ficha do procedimento";
    janela.document.body.textContent = "A preparar a ficha do procedimento…";
    try {
        const [dados, resposta] = await Promise.all([
            obterInicial(),
            fetch("dados/processoResults.php?" + new URLSearchParams({
                codigoProcesso: processoCodigo, acao: "ficha"
            }), {cache: "no-store"})
        ]);
        const ficha = await resposta.json();
        if (!resposta.ok || !ficha.success) throw new Error(ficha.message || "Erro ao obter a ficha.");
        const doc = new window.jspdf.jsPDF("p", "mm", "a4");
        const azul = [33, 70, 102];
        const margem = 12;
        let y = 16;
        const texto = v => String(v ?? "").trim() || "—";
        const data = v => !v || String(v).startsWith("0000-00-00") ? "—" :
            String(v).substring(0,10).replace(/^(\d{4})-(\d{2})-(\d{2})$/, "$3-$2-$1");
        const moeda = v => v == null || v === "" || !Number.isFinite(Number(v)) ? "—" :
            new Intl.NumberFormat("pt-PT",{style:"currency",currency:"EUR"}).format(Number(v)).replace(/\s/g," ");
        const parse = html => new DOMParser().parseFromString(html || "", "text/html");
        const tabela = (titulo, head, body, columnStyles = {}) => {
            if (y > 250) { doc.addPage(); y = 16; }
            doc.setFont("helvetica","bold"); doc.setFontSize(11);
            doc.setTextColor(...azul); doc.text(titulo,margem,y);
            doc.autoTable({
                startY:y+4, head:[head], body:body.length ? body : [["Sem registos", ...head.slice(1).map(()=> "")]],
                margin:{top:16,bottom:18,left:margem,right:margem},
                styles:{font:"helvetica",fontSize:8,cellPadding:2,overflow:"linebreak",valign:"top"},
                headStyles:{fillColor:azul,textColor:255},
                alternateRowStyles:{fillColor:[245,247,249]},
                columnStyles, showHead:"everyPage", rowPageBreak:"avoid"
            });
            y=doc.lastAutoTable.finalY+10;
        };
        doc.setFillColor(...azul); doc.rect(margem,10,186,20,"F");
        doc.setTextColor(255); doc.setFont("helvetica","bold"); doc.setFontSize(14);
        doc.text("FICHA DO PROCEDIMENTO",margem+4,19);
        doc.setFontSize(9); doc.text("Taviraverde, E.M.",margem+4,25);
        y=37; doc.setTextColor(...azul); doc.setFontSize(10);
        const identificacao=doc.splitTextToSize(`${texto(dados.processo.proces_padm)} · Processo n.º ${texto(dados.processo.proces_check)}\n${texto(dados.processo.proces_nome)}`,186);
        doc.text(identificacao,margem,y); y+=identificacao.length*5+5;
        const resumo=parse(dados.resumo);
        const campos=resumo.querySelectorAll("fieldset");
        if (!campos.length) throw new Error("Resumo do procedimento indisponível.");
        for (const campo of campos) {
            const linhas=[];
            for (const rotulo of campo.querySelectorAll(".col-md-2")) {
                linhas.push([texto(rotulo.textContent),texto(rotulo.nextElementSibling?.textContent)]);
            }
            tabela(texto(campo.querySelector("legend")?.textContent),["Campo","Informação"],linhas,{0:{cellWidth:48}});
        }
        const fases=dados.fases || {};
        tabela("Fases e pontos de controlo",["Documento","Emissão","Validação","Referência","Notas","Valor"],
            fases.erro ? [[fases.erro,"","","","",""]] :
            (fases.pontos || []).map(p=>[texto(p.documento),data(p.data_doc),data(p.data_val),texto(p.refer),texto(p.notas),moeda(p.valor)]),
            {1:{cellWidth:20},2:{cellWidth:20},5:{cellWidth:25,halign:"right"}});
        tabela("Histórico integral",["Emissão","Validação","Assunto / documento","Valor","Observações / notas"],
            ficha.historico.map(h=>[data(h.historico_dataemissao),data(h.historico_datamov),
                [h.historico_descr_nome,h.historico_doc,h.historico_num].filter(Boolean).join(" / "),
                moeda(h.historico_valor),[h.historico_obs,h.historico_notas].filter(Boolean).join("\n")]),
            {0:{cellWidth:20},1:{cellWidth:20},3:{cellWidth:25,halign:"right"}});
        const relacoes=parse(dados.relacoes);
        const cartao=[...relacoes.querySelectorAll(".card")].find(c=>c.querySelector(".card-header")?.textContent.includes("Processos Relacionados"));
        tabela("Processos relacionados",["Estado","Procedimento"],
            cartao ? [...cartao.querySelectorAll("li")].map(li=>{
                const estado=li.querySelector(".badge"); const nome=li.cloneNode(true);
                nome.querySelector(".badge")?.remove();
                return [texto(estado?.textContent),texto(nome.textContent)];
            }) : [["—","Secção indisponível"]],{0:{cellWidth:45}});
        const a=ficha.financeiro.adjudicado, b=ficha.financeiro.faturado;
        const saldo=a!=null && b!=null && a!=="" && b!=="" && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) ? Number(a)-Number(b) : null;
        tabela("Síntese financeira — valores registados no processo",["Indicador","Valor"],[
            ["Adjudicado",moeda(a)],["Faturado",moeda(b)],["Diferença (adjudicado − faturado)",moeda(saldo)]
        ],{1:{cellWidth:50,halign:"right"}});
        const total=doc.getNumberOfPages();
        for(let i=1;i<=total;i++){
            doc.setPage(i); doc.setDrawColor(180); doc.line(margem,282,198,282);
            doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(90);
            doc.text(`Processo ${processoCodigo} | Emitido em ${new Date().toLocaleDateString("pt-PT")}`,margem,287);
            doc.text(`Página ${i} de ${total}`,198,287,{align:"right"});
        }
        doc.setProperties({title:`Ficha do procedimento ${processoCodigo}`,author:"Taviraverde, E.M."});
        janela.location.replace(doc.output("bloburl"));
    } catch (erro) {
        console.error(erro);
        janela.document.body.textContent = "Não foi possível gerar a ficha: " + erro.message;
    }
}
