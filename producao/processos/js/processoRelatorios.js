// Relatório de fases — identidade visual do relatório de faturação.
async function criarPDFFases() {
  const codigo = processoCodigo;
  const { fases, processo } = await obterInicial();
  if (fases.erro) throw new Error(fases.erro);
  const { pontos, contexto } = fases;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const fmt = window.AppFormatters;
  const margem = 10;
  const largura = doc.internal.pageSize.getWidth();
  const altura = doc.internal.pageSize.getHeight();
  const larguraUtil = largura - 2 * margem;
  const azul = [23, 76, 120];
  const azulClaro = [225, 232, 239];
  const cinzento = [248, 249, 250];
  const branco = [255, 255, 255];
  const texto = v => String(v ?? "").trim() || "—";
  const nomeProcesso = [processo?.proces_padm, processo?.proces_nome]
    .map(v => String(v ?? "").trim()).filter(Boolean).join(" - ")
    || texto(contexto.nome);
  const dataEmissao = new Date().toLocaleDateString("pt-PT");

  // Cabeçalho com altura adaptada ao nome do processo.
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  const linhasNome = doc.splitTextToSize(nomeProcesso, larguraUtil - 8);
  const alturaCabecalho = 16 + linhasNome.length * 5;
  const yInfo = 10 + alturaCabecalho + 6;
  const yTabela = yInfo + 5;

  function desenharCabecalho() {
    doc.setFillColor(...azul);
    doc.rect(margem, 10, larguraUtil, alturaCabecalho, "F");
    doc.setTextColor(...branco);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.text("Relatório das Fases do Processo", margem + 4, 17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(linhasNome, margem + 4, 24, { lineHeightFactor: 1.28 });

    doc.setTextColor(50, 50, 50);
    doc.setFontSize(9);
    doc.text("Processo: " + codigo, margem, yInfo);
    doc.text("Valores em EUR", largura - margem, yInfo, { align: "right" });
  }

  const opcoes = {
    theme: "grid",
    margin: { top: yTabela, left: margem, right: margem, bottom: 20 },
    tableWidth: larguraUtil,
    showHead: "everyPage",
    rowPageBreak: "avoid",
    styles: {
      font: "helvetica", fontSize: 8, cellPadding: 1.5,
      textColor: [45, 45, 45], lineColor: [215, 220, 225],
      lineWidth: 0.1, valign: "top", overflow: "linebreak"
    },
    headStyles: {
      fillColor: azulClaro, textColor: azul, fontStyle: "bold",
      fontSize: 9, halign: "center", cellPadding: 2.5
    },
    alternateRowStyles: { fillColor: cinzento },
    didDrawPage: desenharCabecalho
  };

  // Informação administrativa, compacta e com quebra automática de texto.
  const rotulo = content => ({
    content,
    styles: { fontStyle: "bold", textColor: azul, fillColor: azulClaro }
  });
  const integral = (rot, value) => [
    rotulo(rot), { content: texto(value), colSpan: 3 }
  ];

  doc.autoTable({
    ...opcoes,
    startY: yTabela,
    head: [[{ content: "Informação do Processo", colSpan: 4,
      styles: { halign: "left" } }]],
    body: [
      integral("Resumo", contexto.resumo),
      [rotulo("Candidatura"), texto(contexto.candidatura),
       rotulo("Regime"), texto(contexto.regime)],
      [rotulo("Contrato"), texto(contexto.contrato),
       rotulo("Procedimento"), texto(contexto.procedimento)],
      integral("CPV Principal", contexto.cpv1),
      integral("CPV Secundário", contexto.cpv2)
    ],
    columnStyles: {
      0: { cellWidth: 29 }, 1: { cellWidth: 66 },
      2: { cellWidth: 29 }, 3: { cellWidth: 66 }
    }
  });

  // Utilizar os formatadores globais; alternativas locais apenas se ausentes.
  const data = v => {
    if (!v || String(v).startsWith("0000-")) return "";
    if (fmt?.date) return fmt.date(v);
    return formatarData(v);
  };
  const moeda = v => fmt?.currency ? fmt.currency(v) : formatarEuro(v);

  const linhas = pontos.map(p => [
    p.documento ?? "",
    data(p.data_doc),
    data(p.data_val),
    p.refer ?? "",
    p.notas ?? "",
    moeda(p.valor)
  ]);

  // Manter a ordem original dos pontos de controlo, sem excluir registos.
  let y = doc.lastAutoTable.finalY + 5;
  if (y + 15 > altura - 20) {
    doc.addPage();
    y = yTabela;
  }
  doc.autoTable({
    ...opcoes,
    startY: y,
    head: [["Documento", "Emissão", "Validação", "Referência", "Notas", "Valor"]],
    body: linhas.length ? linhas : [[{
      content: "Sem pontos de controlo para apresentar.", colSpan: 6
    }]],
    columnStyles: {
      // Total: 190 mm (A4 vertical).
      0: { cellWidth: 33 },
      1: { cellWidth: 23, halign: "center" },
      2: { cellWidth: 23, halign: "center" },
      3: { cellWidth: 35 },
      4: { cellWidth: 50 },
      5: { cellWidth: 26, halign: "right" }
    },
    didParseCell: ({ section, column, cell }) => {
      if (section === "body" && column.index === 5 &&
          /^[-−]/.test(cell.text.join("").trim())) {
        cell.styles.textColor = [190, 30, 30];
        cell.styles.fontStyle = "bold";
      }
    }
  });

  // Rodapé comum ao relatório de faturação, em todas as páginas.
  const totalPaginas = doc.getNumberOfPages();
  for (let i = 1; i <= totalPaginas; i++) {
    doc.setPage(i);
    doc.setDrawColor(190, 195, 200);
    doc.setLineWidth(0.2);
    doc.line(margem, altura - 14, largura - margem, altura - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text("Taviraverde, E.M. | Emitido em: " + dataEmissao, margem, altura - 9);
    doc.text("Página " + i + " de " + totalPaginas, largura - margem,
      altura - 9, { align: "right" });
  }

  doc.setProperties({
    title: "Relatório das Fases - " + nomeProcesso,
    subject: nomeProcesso,
    author: "Taviraverde, E.M.",
    creator: "Sistema de Gestão de Processos"
  });

  return { doc, codigo };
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
  // INFORMAÇÃO ADMINISTRATIVA — dados já carregados no processo
  // ==================================================
  // A consulta do relatório continua síncrona e abre diretamente o PDF.
  // Não repetir pedidos ao servidor, nem depender da validação das fases.
  const inicial = typeof dadosIniciais !== 'undefined' ? dadosIniciais : null;
  const p = inicial?.processo;
  const mesmoProcesso = p && (!codigoProcesso ||
      String(p.proces_check ?? '') === String(codigoProcesso));
  const contexto = mesmoProcesso ? (inicial.fases?.contexto ?? {}) : {};
  const dados = mesmoProcesso ? p : {};
  const texto = v => String(v ?? '').trim() || '—';
  const cpv = (codigo, nome, alternativa) =>
      [codigo, nome].map(v => String(v ?? '').trim()).filter(Boolean).join(' - ')
      || (String(alternativa ?? '').trim() === '-' ? '' : alternativa);
  const fmt = window.AppFormatters;
  const moeda = v => fmt?.currency ? fmt.currency(v) : formatarEuro(v);
  const data = v => /^\d{4}-\d{2}-\d{2}(?:$|[ T])/.test(v) && fmt?.date
      ? fmt.date(v) : v;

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

      const entidade_nif = (linha.dataset.nif || '').trim();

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
              nif: entidade_nif,
              documentos: [],
              totalValor: 0,
              totalIVA: 0
          });

      }

      const grupo = grupos.get(chaveEntidade);

      // Preencher o NIF caso não tenha sido identificado anteriormente.
        if (!grupo.nif && entidade_nif) {
            grupo.nif = entidade_nif;
        }

      // ----------------------------------------------
      // GUARDAR DOCUMENTO
      // Nova ordem das colunas
      // ----------------------------------------------

      grupo.documentos.push([

          celulas[0],                // Expediente
          celulas[3],                // Auto
          data(celulas[2]),          // Data
          celulas[1],                // Documento
          moeda(valor / 100), // Valor
          moeda(iva / 100)    // IVA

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
      cellPadding: 2
  };

  const estiloSubtotal = {
      fillColor: cinzento,
      textColor: azul,
      fontStyle: 'bold',
      halign: 'right',
      cellPadding: 2
  };

  const estiloTotal = {
      fillColor: azul,
      textColor: branco,
      fontStyle: 'bold',
      halign: 'right',
      cellPadding: 3
  };

  // Os nomes e cabeçalhos das colunas formam um cabeçalho de duas
  // linhas por fornecedor, repetido automaticamente nas páginas seguintes.
  const subtotal = (label, valor, iva, estilo) => [
      { content: label, colSpan: 4, styles: estilo },
      { content: moeda(valor / 100), styles: estilo },
      { content: moeda(iva / 100), styles: estilo }
  ];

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
      doc.text('Relatório de Faturação do Processo', margem + 4, 17);

      // ----------------------------------------------
      // DESIGNAÇÃO DO PROCESSO
      // ----------------------------------------------

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);

      doc.text(linhasNomeProcesso, margem + 4, 24, {lineHeightFactor: 1.28});

      // ----------------------------------------------
      // IDENTIFICAÇÃO COMPLEMENTAR
      // ----------------------------------------------

      doc.setTextColor(50, 50, 50);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);

      if (codigoProcesso) {doc.text('Processo: ' + codigoProcesso, margem, posicaoInformacao);}

      doc.text('Valores em EUR', larguraPagina - margem, posicaoInformacao, { align: 'right' });

  }

  // ==================================================
  // QUADRO ADMINISTRATIVO — identidade visual aprovada
  // ==================================================
  const azulClaro = [225, 232, 239];
  const rotulo = content => ({
      content,
      styles: {fontStyle: 'bold', textColor: azul, fillColor: azulClaro}
    });
  const integral = (rot, value) => [rotulo(rot), { content: texto(value), colSpan: 3 }];

  const informacao = mesmoProcesso ? [
      integral('Resumo', dados.proces_obs ?? contexto.resumo),
      [rotulo('Candidatura'), texto(dados.proces_cand ?? contexto.candidatura),
       rotulo('Regime'), texto(dados.proced_regime ?? contexto.regime)],
      [rotulo('Contrato'), texto(dados.proced_contrato ?? contexto.contrato),
       rotulo('Procedimento'), texto(dados.proced_escolha ?? contexto.procedimento)],
      integral('CPV Principal', cpv(dados.proces_18cpv1, dados.cpv1_nome, contexto.cpv1)),
      integral('CPV Secundário', cpv(dados.proces_18cpv2, dados.cpv2_nome, contexto.cpv2))
    ] : [integral('Processo', nomeProcesso)];

  // Contagem e montantes globais (REF excluído dos totais, tal como antes).
  informacao.push(
      [rotulo('Documentos'), String(linhas.length),
       rotulo('Entidades'), String(grupos.size)],
      [rotulo('Valor total'), moeda(totalGeralValor / 100),
       rotulo('IVA total'), moeda(totalGeralIVA / 100)]
    );

  doc.autoTable({
      startY: inicioTabela,
      margin: { top: inicioTabela, left: margem, right: margem, bottom: 20 },
      theme: 'grid',
      tableWidth: larguraUtil,
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      head: [[{ content: 'Informação do Processo', colSpan: 4 }]],
      body: informacao,
      styles: {
          font: 'helvetica', fontSize: 8, cellPadding: 1.5,
          textColor: [45, 45, 45], lineColor: [215, 220, 225],
          lineWidth: 0.1, valign: 'top', overflow: 'linebreak'
      },
      headStyles: {
          fillColor: azulClaro, textColor: azul, fontStyle: 'bold',
          fontSize: 9, halign: 'left', cellPadding: 2.5
      },
      alternateRowStyles: { fillColor: [248, 249, 250] },
      columnStyles: {
          0: { cellWidth: 29 }, 1: { cellWidth: 66 },
          2: { cellWidth: 29 }, 3: { cellWidth: 66 }
      },
      didDrawPage: desenharCabecalho
    });

  // ==================================================
  // FATURAÇÃO — uma tabela por fornecedor
  // ==================================================
  const opcoesFaturacao = {
      margin: {top: inicioTabela, left: margem, right: margem, bottom: 20},
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      tableWidth: larguraUtil,
      styles: {
          font: 'helvetica', fontSize: 8, cellPadding: 1.5,
          textColor: [45, 45, 45], lineColor: [215, 220, 225],
          lineWidth: 0.1, valign: 'middle', overflow: 'linebreak'
        },
      // Cabeçalho secundário mais suave do que a faixa do fornecedor.
      headStyles: {
          fillColor: [246, 248, 250],
          textColor: [65, 90, 110],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'center',
          cellPadding: 1
        },
      alternateRowStyles: { fillColor: [248, 249, 250] },
      // Total: 190 mm (A4 vertical).
      columnStyles: {
          0: { cellWidth: 34, halign: 'left' },
          1: { cellWidth: 14, halign: 'center' },
          2: { cellWidth: 25, halign: 'center' },
          3: { cellWidth: 47, halign: 'left' },
          4: { cellWidth: 37, halign: 'right' },
          5: { cellWidth: 33, halign: 'right' }
        },
      didParseCell: ({ section, column, cell }) => {
          if (section !== 'body' || column.index < 4 ||
              !/^[-−]/.test(cell.text.join('').trim())) return;
          const fundo = cell.styles.fillColor;
          const fundoAzul = Array.isArray(fundo) &&
              fundo.join(',') === azul.join(',');
          cell.styles.textColor = fundoAzul ? [255, 200, 200] : [190, 30, 30];
          cell.styles.fontStyle = 'bold';
        },
      didDrawPage: desenharCabecalho
    };

  let inicioFaturacao = doc.lastAutoTable.finalY + 5;
  for (const grupo of gruposOrdenados) {
      // Evitar iniciar um grupo quando não cabe o seu cabeçalho e uma linha.
      // O AutoTable gere as quebras adicionais dos nomes/documentos longos.
      if (inicioFaturacao + 18 > alturaPagina - 20) {
          doc.addPage();
          inicioFaturacao = inicioTabela;
      }
      const quantidade = grupo.documentos.length;
        const nif = formatarNIF(grupo.nif);

        const nome =
            grupo.entidade +
            (nif ? ` [NIF: ${nif}]` : '') +
            ` (${quantidade} ${quantidade === 1 ? 'documento' : 'documentos'})`;
            
      doc.autoTable({
          ...opcoesFaturacao,
          startY: inicioFaturacao,
          head: [[{ content: nome, colSpan: 6, styles: estiloGrupo }],
                 cabecalho[0]],
          body: [
              ...grupo.documentos,
              subtotal('SubTotal', grupo.totalValor, grupo.totalIVA, estiloSubtotal)
          ]
      });
      inicioFaturacao = doc.lastAutoTable.finalY + 2;
    }

  // Total geral sem novo cabeçalho de colunas.
  if (inicioFaturacao + 12 > alturaPagina - 20) {
      doc.addPage();
      inicioFaturacao = inicioTabela;
    }
  doc.autoTable({
      ...opcoesFaturacao,
      startY: inicioFaturacao,
      showHead: 'never',
      // Manter as seis colunas da faturação, mesmo com colSpan no total.
      head: cabecalho,
      body: [subtotal('Total Geral', totalGeralValor, totalGeralIVA, estiloTotal)]
    });

  // ==================================================
  // INFORMAÇÃO COMPLEMENTAR
  // ==================================================

  let posicaoY = doc.lastAutoTable.finalY + 7;

  if (posicaoY + 5 > alturaPagina - 20) {

      doc.addPage();
      desenharCabecalho();
      posicaoY = inicioTabela;

    }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);

  doc.setFontSize(8);
  doc.text('Nota: Os subtotais e o total geral excluem os documentos REF.', margem, posicaoY);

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

      doc.text('Taviraverde, E.M. | Emitido em: ' + dataEmissao, margem, alturaPagina - 9);

      // ----------------------------------------------
      // NUMERAÇÃO DE PÁGINAS
      // ----------------------------------------------

      doc.text('Página ' + pagina + ' de ' + totalPaginas, larguraPagina - margem, alturaPagina - 9, { align: 'right' });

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

  window.open(doc.output('bloburl'), '_blank');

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
        doc.text("Ficha do Procedimento",margem+4,19);
        doc.setFontSize(9); doc.text("Taviraverde, E.M.",margem+4,25);
        y=37; doc.setTextColor(...azul); doc.setFontSize(10);
        const identificacao=doc.splitTextToSize(`${texto(dados.processo.proces_padm)} · Processo n.º ${texto(dados.processo.proces_check)}\n${texto(dados.processo.proces_nome)}`,186);
        doc.text(identificacao,margem,y); y+=identificacao.length*5+5;
        // ==================================================
        // RESUMO DO PROCEDIMENTO — DADOS JSON
        // ==================================================

        const p = dados.processo;

        if (!p) {
            throw new Error("Dados do procedimento indisponíveis.");
        }

        const t = campo => texto(p[campo]);
        const m = campo => moeda(p[campo]);
        const d = campo => data(p[campo]);

        tabela("Dados Genéricos do Processo", 
            ["Campo", "Informação"], [
                ["Registo", d("proces_data_enquadramento")],
                ["Aprovação", d("proces_data_aprovacao")],
                ["Proc. Administrativo", t("proces_padm")],
                ["Identificação", t("proces_check")],
                ["Designação", t("proces_nome")],
                ["Descrição", t("proces_obs")],
                ["Adjudicatária", t("ent_nome")],
                ["NIF", t("ent_nif")],
                ["Alvará", t("ent_alvara")],
                ["Consignação", d("proces_data_csgn")],
                ["Estado", t("proces_estado_nome")],
                ["Data de adjudicação", d("proces_data_adjudicacao")],
                ["Valor adjudicado", m("proces_val_adjudicacoes")],
                ["Prazo de execução", 
                    p.proces_prz_exec == null ? "—" :
                    p.proces_prz_exec + " dias"]
            ], {
                0: { cellWidth: 48 }
            }
        );

        tabela("Enquadramento Legal",
            ["Campo", "Informação"], [
                ["Regime", t("proced_regime")],
                ["Publicação", d("proces_data_pub_se")],
                ["Setores Especiais", t("proces_linha_se")],
                ["Contrato", t("proced_contrato")],
                ["Procedimento", t("proced_escolha")],
                ["Limite", m("proced_limite")],
                ["CPV Principal", 
                    [p.proces_18cpv1, p.cpv1_nome]
                        .filter(Boolean).join(" - ") || "—"],
                ["CPV Secundário", 
                    [p.proces_18cpv2, p.cpv2_nome]
                        .filter(Boolean).join(" - ") || "—"],
                ["Valor Base", m("proces_val_base")],
                ["Valor Máximo", m("proces_val_max")]
            ], {
                0: { cellWidth: 48 }
            }
        );

        tabela("Orçamento",
            ["Campo", "Informação"], [
                ["Departamento", t("dep_nome")],
                ["Ano", t("proces_orc_ano")],
                ["Linha Orçamental", t("proces_linha_orc")],
                ["Área de Atuação", t("proces_orc_actividade")],
                ["Rubrica", t("proces_orc_rubrica")]
            ], {
                0: { cellWidth: 48 }
            }
        );

        tabela("Financiamento",
            ["Campo", "Informação"], [
                ["Candidatura", t("proces_cand")],
                ["Contrato", t("proces_cand_cnt")],
                ["Aprovado", m("proces_cand_elegivel")],
                ["Autofinanciamento", m("proces_cand_nao_elegivel")],
                ["Faturado", m("proces_val_faturacao")],
                ["Pedido", m("proces_cand_fundo")],
                ["Reembolsado", m("proces_cand_recebido")]
            ], {
                0: { cellWidth: 48 }
            }
        );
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
        // ==================================================
        // PROCESSOS RELACIONADOS — DADOS JSON
        // ==================================================

        const relacoes = Array.isArray(dados.relacoes)
            ? dados.relacoes
            : [];

        tabela(
            "Processos relacionados",
            ["Estado", "Procedimento"],
            dados.erros?.relacoes
                ? [["—", dados.erros.relacoes]]
                : relacoes.map(r => [
                    texto(r.proces_estado_nome),
                    texto(r.proces_nome)
                ]),
            {
                0: { cellWidth: 45 }
            }
        );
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


// Compatibilidade com processoResults.js: os botões atuais chamam
// previewFasesProcesso()/exportarFasesProcesso(), que consultam a função
// global criarPDFFasesProcesso no momento do clique.
// Este script é carregado antes de processoResults.js; ligar a rotina
// após o carregamento de todos os scripts, sem substituir outros módulos.
(function ligarRelatorioFases() {
    function instalar() {
        window.criarPDFFasesProcesso = criarPDFFases;
    }
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', instalar, { once: true });
    } else {
        instalar();
    }
})();
