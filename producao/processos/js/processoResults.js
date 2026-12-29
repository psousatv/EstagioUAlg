// ============================================================================
// Regras do módulo Processos — dados JSON, sem dependências DOM.
// ============================================================================
const processoTexto = v => String(v ?? "");
const processoNumero = v => Number.isFinite(Number(v)) ? Number(v) : 0;
const processoMoeda = v => new Intl.NumberFormat("de-DE", {
  minimumFractionDigits: 2, maximumFractionDigits: 2
}).format(processoNumero(v)) + "€";

// Utilizar dias de calendário (UTC), sem efeitos da mudança da hora legal.
function processoDataUTC(v) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|[ T])/.exec(processoTexto(v));
  if (!match || match[1] === "0000") return null;
  const [ano, mes, dia] = match.slice(1).map(Number);
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCFullYear() === ano && d.getUTCMonth() === mes - 1 &&
    d.getUTCDate() === dia ? d : null;
}

function criarContexto(resultados, p, valores21) {
  const obter = codigo => resultados.find(r => Number(r.codigo) === codigo);
  const valor4 = obter(4)?.valor_documento;
  const valorMovimento4 = valor4 == null ? null : processoNumero(valor4);
  const data = codigo => obter(codigo)?.data_documento || null;
  const erro = valorMovimento4 === null || valorMovimento4 === 0;
  return {
    regime: p.proced_regime ?? null,
    procedimento: p.proced_escolha ?? null,
    contrato: p.proced_contrato ?? null,
    movimentos: [...new Set(resultados.map(r => Number(r.codigo)))],
    valorMovimento4,
    // Preservar a soma de TODAS as ocorrências, não apenas a mais recente.
    valorMovimento21: Math.trunc(valores21.reduce((total, v) => total + processoNumero(v), 0)),
    erro,
    mensagem: erro ? "Início de Procedimento inexistente nos movimentos do processo." : null,
    nome: processoTexto(p.proces_padm) + "-" + processoTexto(p.proces_nome),
    resumo: p.proces_obs ?? null,
    candidatura: p.proces_cand ?? null,
    cpv1: processoTexto(p.proces_18cpv1) + " - " + processoTexto(p.cpv1_nome),
    cpv2: processoTexto(p.proces_18cpv2) + " - " + processoTexto(p.cpv2_nome),
    prazo: p.proces_prz_exec == null ? null : Math.trunc(processoNumero(p.proces_prz_exec)),
    data14: data(14),
    data18: data(18),
    data60: data(60)
  };
}

function calcularDataTermoPrevisto(ctx) {
  if (!ctx.prazo) return null;
  const d18 = processoDataUTC(ctx.data18);
  const d60 = processoDataUTC(ctx.data60);
  const d14 = processoDataUTC(ctx.data14);
  let base;
  if (ctx.contrato === "Empreitada") {
    if (!d18) return null;
    base = d60 && d60 > d18 ? d60 : d18;
  } else {
    base = d18 || d14;
  }
  if (!base) return null;
  base.setUTCDate(base.getUTCDate() + ctx.prazo + (ctx.valorMovimento21 || 0));
  return Number.isFinite(base.getTime()) ? base.toISOString().slice(0, 10).split("-").reverse().join("-") : null;
}

function definirFases(ctx) {
  const fasesBase = {
    "Aquisição de Serviços": [1, 4, 5, 10, 13, 14, 16, 17, 19, 28],
    "Aquisição de Bens": [1, 4, 5, 10, 13, 14, 16, 17, 19, 27],
    "Empreitada": [1, 4, 5, 10, 13, 14, 16, 17, 18, 19, 26, 29, 30]
  };
  const dispensas = {
    "Ajuste Direto Simplificado": [5, 11, 12, 13, 18, 19, 26, 27, 28, 29, 30],
    "Aquisição de Serviços": [11, 12, 26, 27, 29, 30],
    "Aquisição de Bens": [11, 12, 26, 28, 29, 30],
    "Empreitada": [11, 12, 27, 28]
  };
  if (ctx.erro) return [[], {erro: true, mensagem: ctx.mensagem}];
  let fases = Object.hasOwn(fasesBase, ctx.contrato) ? fasesBase[ctx.contrato] : [];
  if (ctx.valorMovimento4 != null && ctx.valorMovimento4 < 10000) {
    fases = fases.filter(c => ![16, 17].includes(c));
  }
  const excluidos = Object.hasOwn(dispensas, ctx.procedimento) ? dispensas[ctx.procedimento] : [];
  return [fases.filter(c => !excluidos.includes(c)), null];
}

function filtrarPontosControle(resultados, fases) {
  return resultados.filter(r => fases.includes(Number(r.codigo))).map(r => ({
    codigo: Number(r.codigo),
    documento: r.documento,
    data_doc: r.data_documento,
    data_val: r.data_validacao_documento,
    refer: r.referencias,
    notas: r.notas,
    valor: r.valor_documento
  }));
}

function obterFases(dados) {
  if (dados.erros?.fases) return {erro: dados.erros.fases, pontos: [], contexto: {}};
  const resultados = dados.resultados || [];
  const contexto = criarContexto(resultados, dados.processo, dados.valoresMovimento21 || []);
  const [fases, erro] = definirFases(contexto);
  if (erro) return {erro: erro.mensagem, pontos: [], contexto};
  return {pontos: filtrarPontosControle(resultados, fases), contexto};
}

function calcularStepper(pontos, ctx) {
  const termo = calcularDataTermoPrevisto(ctx);
  const codigosTermo = [26, 27, 28];
  const existeTermo = pontos.some(p => codigosTermo.includes(p.codigo) && processoDataUTC(p.data_doc));
  let apresentado = false;
  return pontos.map((p, i) => {
    let documento = p.documento, status = "nulo", dias = "";
    if (!existeTermo && !apresentado && codigosTermo.includes(p.codigo)) {
      documento = "Termo Previsto";
      dias = termo || "";
      apresentado = true;
    } else if (processoDataUTC(p.data_doc)) {
      status = "conforme";
      const atual = processoDataUTC(p.data_val);
      const anterior = processoDataUTC(pontos[i - 1]?.data_val);
      if (atual && anterior) {
        dias = Math.abs(atual - anterior) / 86400000;
        if (p.documento === "BaseGov" && dias > 20) status = "desconforme";
      }
    }
    return {...p, documento, status, dias};
  });
}

const fasesDocumentais = {ENQ:'Enquadramento', PROC:'Procedimento', ADJ:'Adjudicação', CTR:'Contrato', PREP:'Preparação da execução', EXEC:'Execução', FINAN:'Financiamento', GAR:'Garantia', CF:'Contas finais', OUT:'Outros movimentos'};
// A classificação documental é fornecida pelo PHP. O JS apenas agrupa e apresenta.
function prepararHistorico(dados) {
  const catalogo = dados.catalogo || [];
  const mapa = new Map(catalogo.map(d=>[Number(d.descr_cod),d]));
  const movimentos = (dados.movimentos || []).map(m=>({...m,fases:[
    fasesDocumentais[mapa.get(Number(m.historico_descr_cod))?.descr_ctrl_fase] || 'Outros movimentos'
  ]}));
  const mapaMov = new Map(movimentos.filter(m=>m.historico_key!=null).map(m=>[String(m.historico_key),m]));
  const matriz = dados.controloDocumental || {disponivel:false,itens:[],avisos:['Motor PHP do controlo documental não recebido. Atualize os ficheiros PHP.']};
  const estadosValidos = new Set(['concluido','falta','futuro','pendente','na','avaliar','informativo']);
  const controlo = (matriz.disponivel ? (matriz.itens || []) : []).map(d=>({
    ...d,
    fase:fasesDocumentais[d.descr_ctrl_fase] || 'Outros movimentos',
    estado:estadosValidos.has(d.estado)?d.estado:'avaliar',
    registos:(d.registos || []).map(k=>mapaMov.get(String(k))).filter(Boolean),
    pendencias:(d.pendencias || []).map(k=>mapaMov.get(String(k))).filter(Boolean)
  })).sort((a,b)=>Number(a.descr_ctrl_ordem)-Number(b.descr_ctrl_ordem)||a.cod-b.cod);
  return {fases:Object.values(fasesDocumentais),movimentos,controlo,matriz};
}

// ============================================================================
// Apresentação — os valores da BD são inseridos exclusivamente como texto.
// ============================================================================
function processoElemento(tag, classe = "", texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = processoTexto(texto);
  return el;
}

function processoConsulta(valor, callback) {
  const mark = processoElemento("mark", "bg-warning");
  const i = processoElemento("i", "fa-solid fa-binoculars");
  i.tabIndex = 0;
  i.setAttribute("role", "button");
  i.setAttribute("aria-label", "Consultar informação");
  const executar = () => callback(Math.trunc(processoNumero(valor)));
  i.addEventListener("click", executar);
  i.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); executar(); }
  });
  mark.append(i);
  return mark;
}

function processoQuadro(titulo, classes, cor, linhas) {
  const fieldset = processoElemento("fieldset", "border p-3 mb-3 resumo-quadro " + classes);
  fieldset.append(processoElemento("legend", "badge bg-" + cor + " text-white", titulo));
  const row = processoElemento("div", "row small text-justify");
  for (const [label, texto, corTexto, acao] of linhas) {
    const cls = corTexto ? " text-" + corTexto : "";
    const nome = processoElemento("div", "col-md-2" + cls);
    nome.append(processoElemento("b", "", label));
    const valor = processoElemento("div", "col-md-10" + cls, texto);
    if (acao) valor.append(document.createTextNode(" "), acao);
    row.append(nome, valor);
  }
  fieldset.append(row);
  return fieldset;
}

function renderResumo(host, p) {
  const t = k => processoTexto(p[k]);
  const m = k => processoMoeda(p[k]);
  const consulta = k => processoConsulta(p[k], redirectInformacoesCPV);
  host.replaceChildren(
    processoQuadro("Dados Genéricos do Processo", "resumo-dados", "primary", [
      ["Registo/Aprovado: ", t("proces_data_enquadramento") + "/" + t("proces_data_aprovacao"), "primary"],
      ["Proc. Administrativo: ", t("proces_padm"), "primary"],
      ["Identificação: ", "(" + t("proces_check") + ") - " + t("proces_nome")],
      ["Descrição: ", t("proces_obs")],
      ["Adjudicatária: ", "(" + t("ent_cod") + ") " + t("ent_nome") + " [" + t("ent_nif") + "] - [" + t("ent_alvara") + "]", "primary", consulta("proces_check")],
      ["Consignação: ", t("proces_data_csgn"), "primary"],
      ["Estado: ", t("proces_estado_nome") + ": " + t("proces_data_adjudicacao") + " - " + m("proces_val_adjudicacoes")],
      ["Prazo de Execução: ", t("proces_prz_exec") + " dias - " + Math.round(processoNumero(p.proces_prz_exec) / 30) + " mes(es)"]
    ]),
    processoQuadro("Enquadramento Legal", "resumo-legal", "secondary", [
      ["Regime: ", t("proced_regime") + " - " + t("proces_data_pub_se") + " [" + t("proces_linha_se") + "]", "primary"],
      ["Contrato: ", t("proced_contrato")],
      ["Procedimento: ", t("proced_escolha") + " - Limite: " + m("proced_limite"), "primary", consulta("proces_proced_cod")],
      ["CPV Principal: ", t("proces_18cpv1") + " - " + t("cpv1_nome") + " - [" + t("cpv1_referencia") + "]", "primary", consulta("proces_18cpv1")],
      ["CPV Secundário: ", t("proces_18cpv2") + " - " + t("cpv2_nome")],
      ["Valor Base: ", m("proces_val_base"), "primary"],
      ["Valor Máximo: ", m("proces_val_max")]
    ]),
    processoQuadro("Orçamento", "resumo-orcamento", "info", [
      ["Departamento: ", t("dep_nome") + " [" + t("dep_sigla") + "]", "primary"],
      ["Orçamento: ", t("proces_orc_ano") + " [" + t("proces_linha_orc") + "]", "primary"],
      ["Área de Atuação: ", t("proces_orc_actividade"), "primary"],
      ["Rubrica: ", "[" + t("proces_rub_cod") + "] - " + t("proces_orc_rubrica"), "primary",
        processoConsulta(p.proces_rub_cod, codigo => redirectOrcamento(codigo))]
    ]),
    processoQuadro("Financiamento", "resumo-financiamento", "success", [
      ["Financiado: ", t("proces_cand") + " - Contrato: " + t("proces_cand_cnt"), "primary"],
      ["Aprovado: ", m("proces_cand_elegivel"), "primary"],
      ["AutoFinanciamento: ", m("proces_cand_nao_elegivel")],
      ["Faturado: ", m("proces_val_faturacao")],
      ["Pedido", m("proces_cand_fundo"), "primary"],
      ["Reembolsado: ", m("proces_cand_recebido"), "success"]
    ])
  );
}

function renderCCP(host, p) {
  host.replaceChildren();
  for (const [label, key] of [["Regime", "proced_regime"], ["Contrato", "proced_contrato"], ["Procedimento", "proced_escolha"]]) {
    host.append(processoElemento("div", "badge bg-warning", label + ": " + processoTexto(p[key])),
      document.createElement("br"));
  }
}

function processoCard(titulo, classes, cabecalho, listaClasse) {
  const card = processoElemento("div", "card resumo-quadro " + classes);
  const header = processoElemento("div", "card-header " + cabecalho, titulo);
  const body = processoElemento("div", "card-body");
  const lista = processoElemento("ul", listaClasse);
  body.append(lista);
  card.append(header, body);
  return {card, lista};
}

function renderRelacoes(host, p, relacoes, erro) {
  const t = k => processoTexto(p[k]);
  const validacao = processoCard("Validação de Faturas", "resumo-validacao", "bg-danger text-white", "list-group small");
  const linha = (label, texto) => {
    const li = processoElemento("li");
    li.append(processoElemento("span", "", label), document.createTextNode(" " + texto));
    validacao.lista.append(li);
    return li;
  };
  const negrito = texto => {
    const li = processoElemento("li");
    li.append(processoElemento("b", "", texto));
    validacao.lista.append(li);
  };
  linha("Departamento que orçamentou a compra:", t("dep_sigla"));
  linha("Atividade:", t("proces_orc_actividade"));
  linha("Orçamento na Rubrica:", t("proces_linha_orc") + ", " + t("proces_orc_rubrica"));
  const setores = linha("Setores Especiais:", t("proces_linha_se"));
  if (p.proces_data_pub_se) setores.append(document.createTextNode(" "),
    processoElemento("a", "", "Publicado no sítio da Taviraverde a"),
    document.createTextNode(" " + t("proces_data_pub_se")));
  if (!["AA - Águas de Abastecimento", "AR - Águas Residuais"].includes(p.proces_orc_actividade)) {
    negrito("Para a aquisição deve indicar a Atividade (AA ou ARD): ");
  }
  negrito("Recepção/Execução: Em Curso / Encerrada / Terminada, a aguardar fatura final.");
  negrito("Documento em condições de liquidar: A indicar superiormente / Em condições de liquidar.");
  linha("Fundos Comunitários:", t("proces_cand") + " " + t("proces_cand_cnt"));

  const relacionados = processoCard("Processos Relacionados (" + (erro ? "—" : relacoes.length) + ")",
    "resumo-relacoes", "bg-warning", "list-group");
  if (erro) relacionados.lista.append(processoElemento("li", "list-group-item text-danger", erro));
  for (const r of relacoes) {
    const li = processoElemento("li", "list-group-item");
    li.append(processoElemento("span", "badge bg-info text-white", r.proces_estado_nome),
      document.createTextNode(" " + processoTexto(r.proces_nome)));
    const codigo = processoTexto(r.proces_rel_sec);
    if (/^[1-9]\d*$/.test(codigo)) {
      li.tabIndex = 0;
      li.setAttribute("role", "link");
      li.addEventListener("click", () => redirectProcesso(codigo));
      li.addEventListener("keydown", e => {
        if (e.key === "Enter") redirectProcesso(codigo);
      });
    }
    relacionados.lista.append(li);
  }
  host.replaceChildren(validacao.card, relacionados.card);
}

function gerarHTMLStepper(host, fases) {
  if (fases.erro) {
    host.replaceChildren(processoElemento("div", "alert alert-warning", fases.erro));
    return;
  }
  const wrapper = processoElemento("div", "stepper-wrapper");
  for (const [i, p] of calcularStepper(fases.pontos, fases.contexto).entries()) {
    const item = processoElemento("div", "stepper-item " + p.status);
    const counter = processoElemento("div", "step-counter position-relative", i + 1);
    counter.tabIndex = 0;
    counter.setAttribute("role", "button");
    const title = "[E:" + processoTexto(p.data_doc) + " - V:" + processoTexto(p.data_val) + "] - " + processoTexto(p.notas);
    counter.title = title;
    // Compatibilidade com popovers Bootstrap 4/5; conteúdo sempre texto.
    counter.setAttribute("data-bs-toggle", "popover");
    counter.setAttribute("data-bs-trigger", "focus");
    counter.setAttribute("data-bs-placement", "top");
    counter.setAttribute("data-bs-content", processoTexto(p.data_val));
    if (p.dias !== "") {
      counter.append(processoElemento("span",
        "badge rounded-pill bg-" + (p.status === "desconforme" ? "danger" : "info") +
        " text-white badge-notification position-absolute mt-n4 ml-4", p.dias));
    }
    const label = processoElemento("div", "step-name badge bg-" +
      ({conforme: "success", desconforme: "danger", nulo: "secondary"}[p.status]) +
      " text-white", p.documento);
    item.append(counter, label);
    wrapper.append(item);
  }
  host.replaceChildren(wrapper);
  // Inicialização após inserção assíncrona; não depende do carregamento inicial.
  try {
    if (window.jQuery?.fn?.popover) {
      window.jQuery(wrapper).find("[data-bs-toggle=popover]").popover({
        trigger: "focus", placement: "top", html: false,
        content() { return this.getAttribute("data-bs-content"); }
      });
    } else if (window.bootstrap?.Popover) {
      wrapper.querySelectorAll("[data-bs-toggle=popover]").forEach(el =>
        window.bootstrap.Popover.getOrCreateInstance(el, {html: false}));
    }
  } catch (e) {
    console.warn("Popover indisponível:", e); // title mantém informação acessível.
  }
}

let processoCodigo = new URLSearchParams(location.search).get("codigoProcesso");
const pedidos = new Map();
// Compatibilidade com processoFaturas.php, componente legado independente.
function carregar(nome, id) {
  if (nome !== "processoFaturas" || id !== "lstFaturas") return Promise.reject(new Error("Componente inválido."));
  const host = document.getElementById(id);
  if (!host) return Promise.resolve();
  if (!pedidos.has(id)) {
    host.textContent = "A carregar…";
    pedidos.set(
      id,
      fetch(
        "dados/" +
          nome +
          ".php?" +
          new URLSearchParams({ codigoProcesso: processoCodigo })
      )
        .then((r) => {
          if (!r.ok) throw Error();
          return r.text();
        })
        .then((t) => {
          host.innerHTML = t;
        })
        .catch(() => {
          pedidos.delete(id);
          host.textContent =
            "Erro ao carregar. Atualize ou volte a selecionar a aba.";
        })
    );
  }
  return pedidos.get(id);
}
let dadosIniciais = null;
let pedidoInicial = null;
async function obterJSONProcesso(acao = "inicial") {
  const resposta = await fetch("dados/processoResults.php?" +
    new URLSearchParams({codigoProcesso: processoCodigo, acao}), {
    cache: "no-store", headers: {Accept: "application/json"}
  });
  const json = await resposta.json();
  if (!resposta.ok || !json.success) throw new Error(json.message || "Erro ao carregar processo.");
  return json;
}

function obterInicial() {
  if (!pedidoInicial) {
    pedidoInicial = obterJSONProcesso().then(({data}) => {
      // Manter a interface fases/contexto/pontos para relatórios JS.
      dadosIniciais = {...data, fases: obterFases(data)};
      return dadosIniciais;
    }).catch(e => { pedidoInicial = null; throw e; });
  }
  return pedidoInicial;
}
function processoSelected() {
  if (!/^[1-9]\d*$/.test(processoCodigo || "")) {
    document.getElementById("processoSelected").textContent =
      "Processo inválido";
    return;
  }
  pedidos.clear();
  window.PlaneamentoFinanceiro?.invalidar();
  pedidoInicial = null;
  dadosIniciais = null;
  carregarCabecalhoProcesso();
  const secoes = ["lstResumo", "lstResumoCCP", "lstFasesProcesso", "lstRelacoes"];
  secoes.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.textContent = "A carregar…";
  });
  obterInicial().then(d => {
    const porId = id => document.getElementById(id);
    renderResumo(porId("lstResumo"), d.processo);
    renderCCP(porId("lstResumoCCP"), d.processo);
    gerarHTMLStepper(porId("lstFasesProcesso"), d.fases);
    renderRelacoes(porId("lstRelacoes"), d.processo, d.relacoes || [], d.erros?.relacoes);
    configurarGeografia(d.processo, d.geografia);
    paginarRelacoes();
    atualizarLayoutResumo();
  }).catch(e => {
    secoes.forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = e.message;
    });
  });
  const buttons = [...document.querySelectorAll("#tabMenu button")];
  buttons.forEach((b) => {
    const id = b.getAttribute("data-bs-target").slice(1);
    b.removeAttribute("data-bs-toggle");
    b.onclick = () => {
      buttons.forEach((x) => {
        x.classList.toggle("active", x === b);
        x.setAttribute("aria-selected", String(x === b));
      });
      document.querySelectorAll("#tabContent > .tab-pane").forEach((x) => {
        x.classList.toggle("active", x.id === id);
        x.classList.toggle("show", x.id === id);
      });
      atualizarBotaoPDF(id);
      if (id === "historico") carregarHistorico();
      if (id === "faturas") carregar("processoFaturas", "lstFaturas");
      if (id === "financeiro") Financeiro(processoCodigo);
      if (id === "conferencia") window.ProcessoConferencia.mostrar(
        document.getElementById("lstConferencia"), processoCodigo,
        obterInicial().then(d => d.processo)
      );
    };
  });
  atualizarBotaoPDF("resumo");
}
function redirectProcesso(codigo) {
  location.href =
    "processoResults.html?" + new URLSearchParams({ codigoProcesso: codigo });
}
function redirectObras() {
  location.href =
    "../obras/obraResults.html?" +
    new URLSearchParams({ codigoProcesso: processoCodigo });
}
function redirectHome() {
  location.href = "processosDashboard.html";
}
function atualizarBotaoPDF(aba) {
  const faturacao = document.getElementById("btnProcessoPDF");
  const financeiro = document.getElementById("btnFinanceiroPDF");

  // Botão PDF - Faturas
  if (faturacao) {
    faturacao.disabled = aba !== "faturas";
    faturacao.classList.toggle("btn-success", aba === "faturas");
    faturacao.classList.toggle("btn-secondary", aba !== "faturas");
  }

  // Botão PDF - Planeamento
  if (financeiro) {
    financeiro.disabled = aba !== "financeiro";
    financeiro.classList.toggle("btn-success", aba === "financeiro");
    financeiro.classList.toggle("btn-secondary", aba !== "financeiro");
  }
}
function gerarRelatorioProcesso() {
  const financeiro = document.getElementById("financeiro");
  const host = document.getElementById("lstFinanceiro");
  if (!financeiro?.classList.contains("active")) return;
  if (typeof window.PlaneamentoFinanceiroRelatorio?.visualizar !== "function") {
    alert("Módulo de relatório financeiro indisponível.");
    return;
  }
  if (!window.jspdf?.jsPDF) {
    alert("Biblioteca PDF indisponível.");
    return;
  }
  if (
    !host?.querySelector(".pf-kpis") ||
    !host.querySelector(".pf-meses table")
  ) {
    alert("Aguarde pelo carregamento dos dados financeiros.");
    return;
  }
  window.PlaneamentoFinanceiroRelatorio.visualizar(host);
}
function redirectInformacoesCPV() {
  alert("Consulta CPV ainda não implementada.");
}
async function Financeiro(codigo) {
  const host = document.getElementById("lstFinanceiro");
  if (!window.PlaneamentoFinanceiro) {
    host.textContent = "Componente financeiro indisponível";
    return;
  }
  await PlaneamentoFinanceiro.mostrar(host, codigo);
}

async function carregarHistorico() {
  const host = document.getElementById("lstHistorico");
  if (!host || pedidos.has("lstHistorico")) return;
  host.textContent = "A carregar…";
  pedidos.set("lstHistorico", obterJSONProcesso("historico")
    .then(async ({data}) => renderHistorico(host, data))
    .catch(e => {
      pedidos.delete("lstHistorico");
      host.textContent = e.message || "Erro ao carregar histórico.";
    }));
}
async function carregarCabecalhoProcesso() {
  const host=document.getElementById("processoSelected"); if(!host) return;
  host.textContent="A carregar identificação…";
  let dados;
  try { dados=(await obterInicial()).processo; } catch(e) { dados={proces_check:processoCodigo,proces_nome:e.message}; }
  identificacaoProcesso.render(host,dados,{pesquisar:true,imprimir:true,onPesquisar:()=>redirectHome(),onImprimir:()=>imprimirFichaProcesso()});
}

// Preparação do quadro geográfico. Não depende de bibliotecas externas.
// Alterar para false após integrar a fonte cartográfica real.
const mostrarQuadroGeoEmPreparacao = true;
function configurarGeografia(processo, geografia = null) {
  const quadro = document.getElementById("processoGeografia");
  const imagem = document.getElementById("processoGeoImagem");
  const estado = document.getElementById("processoGeoEstado");
  const abrir = document.getElementById("processoGeoAbrir");
  const legenda = document.getElementById("processoGeoLegenda");
  if (!quadro || !imagem || !estado || !abrir || !legenda) return;
  quadro.hidden = true;
  imagem.hidden = abrir.hidden = legenda.hidden = true;
  imagem.onload = imagem.onerror = null;
  imagem.removeAttribute("src"); abrir.removeAttribute("href");
  estado.hidden = false;
  estado.textContent = "Representação cartográfica por configurar.";
  const empreitada = /^empreitada(?:\s|$)/i.test(String(processo?.proced_contrato ?? "").trim());
  if (!empreitada) return;
  quadro.hidden = !mostrarQuadroGeoEmPreparacao;
  if (!geografia?.imagem) return;
  let url;
  try { url = new URL(geografia.imagem, location.href); } catch { return; }
  if (url.origin !== location.origin || !/^https?:$/.test(url.protocol)) return;
  imagem.onload = () => {
    quadro.hidden = imagem.hidden = false;
    estado.hidden = true;
    abrir.href = url.href; abrir.hidden = false;
    legenda.textContent = String(geografia.legenda ?? "");
    legenda.hidden = !legenda.textContent; atualizarLayoutResumo();
  };
  imagem.onerror = () => {
    imagem.hidden = abrir.hidden = true;
    estado.hidden = false;
    estado.textContent = "Imagem cartográfica indisponível.";
    quadro.hidden = !mostrarQuadroGeoEmPreparacao; atualizarLayoutResumo();
  };
  imagem.src = url.href;
}

function atualizarLayoutResumo() {
  const layout = document.getElementById("processoResumoLayout");
  if (!layout) return;
  layout.classList.toggle("sem-geografia", document.getElementById("processoGeografia").hidden);
  layout.classList.toggle("sem-financiamento", !layout.querySelector(".resumo-financiamento"));
}

// Paginação exclusivamente visual: a resposta original mantém todos os
// processos relacionados, incluindo para a ficha PDF.
function paginarRelacoes() {
  const quadro = document.querySelector("#lstRelacoes .resumo-relacoes");
  if (!quadro) return;
  const itens = [...quadro.querySelectorAll(".list-group > li")];
  const header = quadro.querySelector(".card-header");
  if (!header || itens.length <= 3) return;
  header.querySelector(".relacoes-paginacao")?.remove();
  const total = Math.ceil(itens.length / 3);
  let pagina = 0;
  const nav = document.createElement("div");
  nav.className = "relacoes-paginacao";
  const criar = (texto, titulo) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "btn btn-outline-dark btn-sm py-0 px-1";
    b.textContent = texto; b.title = titulo; b.setAttribute("aria-label", titulo);
    return b;
  };
  const anterior = criar("‹", "Processos anteriores");
  const seguinte = criar("›", "Processos seguintes");
  const indicador = document.createElement("span");
  indicador.className = "small"; indicador.setAttribute("aria-live", "polite");
  function mostrar() {
    itens.forEach((item, i) => { item.hidden = Math.floor(i / 3) !== pagina; });
    indicador.textContent = `${pagina + 1}/${total}`;
    anterior.disabled = pagina === 0;
    seguinte.disabled = pagina === total - 1;
    const corpo = quadro.querySelector(".card-body");
    if (corpo) corpo.scrollTop = 0;
  }
  anterior.onclick = () => { if (pagina > 0) { pagina--; mostrar(); } };
  seguinte.onclick = () => { if (pagina < total - 1) { pagina++; mostrar(); } };
  nav.append(anterior, indicador, seguinte); header.append(nav); mostrar();
}


// Histórico: uma consulta, duas visualizações e filtros locais.
async function renderHistorico(host, dados) {
  let documentos=[], erroDocumentos="";
  try { documentos=await Documentos.listar(processoCodigo); if(!Array.isArray(documentos)) throw new Error("Resposta de documentos inválida."); } catch(e) { documentos=[]; erroDocumentos=e.message; }
  dados = prepararHistorico(dados);
  const docsDe=m=>m.historico_key==null?[]:documentos.filter(d=>String(d.historico_key)===String(m.historico_key));
  const movimentos = dados.movimentos || [];
  const fases = dados.fases || [];
  const val = v => String(v ?? '').trim() || '—';
  const iso = v => /^\d{4}-\d{2}-\d{2}/.test(String(v)) && !String(v).startsWith('0000-00-00') ? String(v).slice(0,10) : '';
  const data = v => iso(v) ? iso(v).split('-').reverse().join('-') : '—';
  const moeda = v => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(Number(v));
  const normal = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const el = (tag, cls, txt) => { const n=document.createElement(tag); if(cls)n.className=cls; if(txt!==undefined)n.textContent=txt; return n; };
  host.innerHTML = `
                  <div class="hist-controlo-toolbar">
                    <button type="button" class="btn btn-sm btn-outline-primary" data-modo="controlo" aria-pressed="false">Controlo Documental</button>
                  </div>
                  <div class="hist-kpis"></div>
                  <div class="hist-toolbar">
                    <input class="form-control form-control-sm" 
                                  type="search" 
                                  placeholder="Pesquisar assunto, documento ou observações…" 
                                  aria-label="Pesquisar histórico">
                      <select class="form-control form-control-sm" aria-label="Ordenação">
                        <option value="desc">Mais recentes</option>
                        <option value="asc">Mais antigos</option>
                      </select>
                      <div class="btn-group">
                        <button type="button" class="btn btn-sm btn-primary" data-modo="tabela">Tabela</button>  
                        <button type="button" class="btn btn-sm btn-outline-primary" data-modo="cronologia">Cronologia</button>
                      </div>
                  </div>
                  <div class="hist-layout">
                    <aside class="hist-fases" aria-label="Fases do procedimento"></aside>
                      <section class="hist-conteudo">
                        <div class="hist-contagem" aria-live="polite"></div>
                        <div class="hist-resultados"></div>
                      </section>
                  </div>`;
  let fase='', modo='tabela'; /*let fase='', modo='cronologia';*/
  const kpis=host.querySelector('.hist-kpis'), nav=host.querySelector('.hist-fases'), lista=host.querySelector('.hist-resultados'), pesquisa=host.querySelector('input'), ordem=host.querySelector('select');
  const controlo=dados.controlo || [], matriz=dados.matriz;
  const matrizOK=matriz.disponivel===true;
  const estadosCtrl={concluido:['Concluído','success','fa-check-circle'],falta:['Em falta','danger','fa-times-circle'],futuro:['Por realizar','warning','fa-clock'],pendente:['Pendente','warning','fa-exclamation-circle'],na:['Não aplicável','secondary','fa-minus-circle'],avaliar:['Por avaliar','secondary','fa-question-circle'],informativo:['Informativo','secondary','fa-info-circle']};
  const contar=(e,f='')=>controlo.filter(d=>d.estado===e&&(!f||d.fase===f)).length;
  for(const [rotulo,valor,cor] of [['Movimentos',movimentos.length,''],['Concluídos',matrizOK?contar('concluido'):'—','success'],['Em falta',matrizOK?contar('falta'):'—','danger'],['Por realizar',matrizOK?contar('futuro')+contar('pendente'):'—','warning'],['Por avaliar',matrizOK?contar('avaliar'):'—','secondary']]) {
    const k=el('div','hist-kpi'); k.append(el('strong',cor?'text-'+cor:'',valor),el('span','',rotulo)); kpis.append(k);
  }
  nav.append(el('h6','','Fases do procedimento'),el('div','small text-muted text-right mb-2','Reg. / Falhas'));
  for(const f of ['',...fases]) {
    const b=el('button','hist-fase'); b.type='button'; b.dataset.fase=f;
    const indicadores=el('span','d-flex align-items-center');
    indicadores.append(el('span','hist-num',f?movimentos.filter(m=>m.fases.includes(f)).length:movimentos.length));
    const falhas=contar('falta',f), pend=contar('avaliar',f), futuro=contar('futuro',f)+contar('pendente',f);
    const semAvaliacao=!matrizOK||!matriz.regras_ativas||!controlo.some(d=>(!f||d.fase===f)&&d.regras?.some(r=>r.ativa));
    const sinal=el('span','ml-2 '+(falhas?'text-danger':futuro?'text-warning':pend||semAvaliacao?'text-secondary':'text-success'),falhas?String(falhas):'');
    if(!falhas)sinal.append(el('i','fas '+(futuro?'fa-clock':pend||semAvaliacao?'fa-question-circle':'fa-check')));
    sinal.title=falhas?'Em falta':futuro?'Por realizar / pendente':pend||semAvaliacao?'Avaliação por confirmar':'Sem falhas identificadas'; indicadores.append(sinal);
    b.append(el('span','',f||'Todas as fases'),indicadores);
    b.onclick=()=>{fase=f; atualizar();}; nav.append(b);
  }
  function mostrarControlo(q){
    const origens={LEGAL:'Legal',INTERNA:'Interna',CONTRATUAL:'Contratual',PROGRAMA:'Financiamento',POR_VALIDAR:'Por validar'};
    const resultados={0:'Dispensa proposta',1:'Obrigação proposta',2:'Condicional'};
    const rows=controlo.filter(d=>(!fase||d.fase===fase)&&(ordem.value==='todos'||d.estado===ordem.value||(ordem.value==='futuro'&&d.estado==='pendente'))&&q.every(t=>normal([d.descr_nome,d.motivo,...d.registos.flatMap(m=>Object.values(m)),...(d.regras||[]).flatMap(r=>[r.chave,r.origem,r.fundamento,r.nota])].join(' ')).includes(t)));
    host.querySelector('.hist-contagem').textContent=matrizOK
      ? `Controlo Documental v2.0 · ${rows.length} itens · ${matriz.regras_ativas||0} regras ativas · ${contar('avaliar')} por avaliar`
      : 'Controlo Documental indisponível';
    lista.replaceChildren();
    if(matrizOK && !matriz.regras_ativas) lista.append(el('div','alert alert-info py-2 small','Modo de consulta: regras da matriz inativas. Apenas evidências e pendências reais; não são geradas falhas.'));
    for(const aviso of matriz.avisos||[])lista.append(el('div','alert alert-warning py-2 small',aviso));
    if(erroDocumentos)lista.append(el('div','alert alert-warning py-2 small','Pré-visualização de documentos indisponível. A classificação é fornecida pelo servidor.'));
    if(!matrizOK)return;
    for(const f of fases){const itens=rows.filter(d=>d.fase===f);if(!itens.length)continue;
      const grupo=el('details','hist-card mb-2');grupo.open=Boolean(fase)||q.length>0;
      const sum=el('summary','hist-summary');sum.append(el('strong','',f),el('span','text-muted small',`${itens.filter(d=>d.estado==='concluido').length} concluídos / ${itens.length}`),el('span','hist-seta','⌄'));grupo.append(sum);
      for(const d of itens){
        const [label,cor,icone]=estadosCtrl[d.estado];
        const linha=el('div','border-top p-2 d-flex align-items-start');
        const texto=el('div','flex-grow-1 ml-2');
        texto.append(el('div','',d.descr_nome),el('div','small text-'+cor,label),el('div','small text-muted',d.motivo));
        if(d.documentos===null)texto.append(el('div','small text-muted','Associações documentais não verificadas.'));
        else if(Number(d.documentos)>0)texto.append(el('div','small text-success',`${d.documentos} documento(s) ativo(s) associado(s)`));
        linha.append(el('i','fas '+icone+' text-'+cor+' mt-1'),texto);
        for(const m of d.pendencias || []) {
          texto.append(el('div','small text-warning','Pendência: '+val(m.historico_pendente_motivo)),el('div','small text-muted','Data: '+data(m.historico_pendente_data)+' · Colaborador: '+val(m.historico_pendente_colaborador)));
        }
        for(const e of d.excecoes||[])texto.append(el('div','small text-warning','Exceção em avaliação: '+val(e.motivo)));
        if(d.regra_aplicada)texto.append(el('div','small text-muted','Regra selecionada: '+d.regra_aplicada));
        if((d.regras||[]).length){
          const regras=el('details','mt-2 small');
          regras.append(el('summary','text-primary',`Regras da matriz (${d.regras.length})`));
          for(const r of d.regras){
            const rbox=el('div','border-left pl-2 my-2');
            rbox.append(el('div','font-weight-bold',`${origens[r.origem]||'Por validar'} · ${r.ativa?'Ativa':'Inativa'} · ${resultados[r.resultado]||'Por avaliar'}`),
              el('div','text-muted',r.chave),el('div','',val(r.fundamento)),el('div','text-muted',val(r.nota)));
            if(r.valor_min!=null||r.valor_max!=null)rbox.append(el('div','text-muted',`Preço contratual: ${moeda(r.valor_min)} a ${moeda(r.valor_max)}`));
            if(r.vigencia_de||r.vigencia_ate)rbox.append(el('div','text-muted',`Vigência indicativa: ${data(r.vigencia_de)} a ${data(r.vigencia_ate)}`));
            const desconhecidos=Object.entries(r.testes||{}).filter(([,v])=>v===null).map(([nome])=>nome);
            const incompat=Object.entries(r.testes||{}).filter(([,v])=>v===false).map(([nome])=>nome);
            if(desconhecidos.length)rbox.append(el('div','text-muted','Por confirmar: '+desconhecidos.join(', ')));
            if(incompat.length)rbox.append(el('div','text-warning','Não corresponde: '+incompat.join(', ')));
            regras.append(rbox);
          }
          texto.append(regras);
        }
        const docs=d.registos.flatMap(docsDe);
        if(docs.length){const btn=el('button','btn btn-sm btn-outline-info');btn.type='button';btn.title='Visualizar documentos';btn.setAttribute('aria-label',btn.title);btn.append(el('i','fas fa-file-alt'));btn.onclick=()=>Documentos.abrir(processoCodigo,docs);linha.append(btn);}
        grupo.append(linha);
      }lista.append(grupo);
    }if(!rows.length)lista.append(el('div','hist-vazio','Sem itens para os filtros selecionados.'));
  }
  function detalhes(m) {
    const d=el('div','hist-detalhes');
    for(const [k,v] of [['Emissão',data(m.historico_dataemissao)],['Aprovação',data(m.historico_datamov)],['Documento',val(m.historico_doc)],['N.º documento',val(m.historico_num)],['Valor',moeda(m.historico_valor)],['Fases',m.fases.join(' / ')],['Observações',val(m.historico_obs)],['Notas',val(m.historico_notas)]]) {
      const c=el('div',k==='Observações'||k==='Notas'?'hist-texto':''); c.append(el('small','',k),el('div','',v)); d.append(c);
    }
    const layout=el('div','hist-detalhes-layout');
    const documento=el('section','hist-documento');
    documento.setAttribute('aria-label','Pré-visualização documental');
    documento.textContent='Expandir para consultar documentos';
    documento.carregarDocumentos=()=>Documentos.montar(documento,processoCodigo,docsDe(m),erroDocumentos);
    layout.append(d,documento);
    return layout;
  }
  function atualizar() {
    nav.querySelectorAll('button').forEach(b=>{b.classList.toggle('active',b.dataset.fase===fase);b.setAttribute('aria-pressed',String(b.dataset.fase===fase));});
    const q=normal(pesquisa.value).trim().split(/\s+/).filter(Boolean);
    if(modo==='controlo'){mostrarControlo(q);return;}
    const rows=movimentos.filter(m=>(!fase||m.fases.includes(fase))&&q.every(t=>normal([...Object.values(m),data(m.historico_dataemissao),data(m.historico_datamov)].join(' ')).includes(t))).sort((a,b)=>{const x=iso(a.historico_dataemissao),y=iso(b.historico_dataemissao);return !x?(!y?0:1):!y?-1:(ordem.value==='asc'?x.localeCompare(y):y.localeCompare(x));});
    host.querySelector('.hist-contagem').textContent=`${fase||'Cronologia do procedimento'} · ${rows.length} de ${movimentos.length} movimentos`;
    lista.replaceChildren(); if(!rows.length){lista.append(el('div','hist-vazio','Sem movimentos para os filtros selecionados.'));return;}
    if(modo==='tabela') {
      const wrap=el('div','table-responsive'), t=el('table','table table-sm table-hover hist-tabela'), head=t.createTHead().insertRow();
      for(const h of ['Emissão','Aprovação','Assunto','Tipo de documento','N.º documento','Valor','Observações / notas','Documento'])head.append(el('th','',h));
      const body=t.createTBody(); for(const m of rows){const tr=body.insertRow(); for(const v of [data(m.historico_dataemissao),data(m.historico_datamov),val(m.historico_descr_nome),val(m.historico_doc),val(m.historico_num),moeda(m.historico_valor),[m.historico_obs,m.historico_notas].filter(Boolean).join(' / ')||'—'])tr.append(el('td','',v));
        const celula=el('td','text-center align-middle');
        const docs=docsDe(m);
        if(docs.length){const btn=el('button','btn btn-sm btn-outline-info');btn.type='button';btn.title='Visualizar documentos';btn.setAttribute('aria-label',btn.title);btn.append(el('i','fas fa-file-alt'),document.createTextNode(' '+docs.length));btn.onclick=()=>Documentos.abrir(processoCodigo,docs);celula.append(btn);}
        tr.append(celula);
      } wrap.append(t);lista.append(wrap);return;
    }
    let ano=null;
    for(const m of rows){const dt=iso(m.historico_dataemissao), a=dt.slice(0,4)||'Sem data'; if(a!==ano){lista.append(el('h6','hist-ano',a));ano=a;}
      const linha=el('article','hist-movimento'), dia=el('div','hist-data');dia.append(el('strong','',dt?dt.slice(8):'—'),el('small','',dt?['JAN','FEV','MAR','ABR','MAI','JUN','JUL','AGO','SET','OUT','NOV','DEZ'][Number(dt.slice(5,7))-1]||'':''));
      const card=el('details','hist-card'), sum=el('summary','hist-summary'), texto=el('div','hist-assunto');texto.append(el('strong','',val(m.historico_descr_nome)),el('small','',[m.historico_doc,m.historico_num].filter(Boolean).join(' · ')||'Sem referência documental'),el('span','hist-etiqueta',m.fases.join(' / ')));sum.append(texto,el('span','hist-valor',moeda(m.historico_valor)),el('span','hist-seta','⌄'));card.append(sum,detalhes(m));card.addEventListener("toggle",()=>{const d=card.querySelector(".hist-documento");if(card.open&&d?.carregarDocumentos){d.carregarDocumentos();delete d.carregarDocumentos;}});linha.append(dia,card);lista.append(linha);
    }
  }
  pesquisa.oninput=atualizar; ordem.onchange=atualizar;
  host.querySelectorAll('[data-modo]').forEach(b=>b.onclick=()=>{const anterior=modo;modo=b.dataset.modo;if((anterior==='controlo')!==(modo==='controlo')){ordem.replaceChildren();const opcoes=modo==='controlo'?[['todos','Todos'],...Object.entries(estadosCtrl).map(([k,v])=>[k,v[0]])]:[['desc','Mais recentes'],['asc','Mais antigos']];for(const [v,t] of opcoes){const o=el('option','',t);o.value=v;ordem.append(o);}}host.querySelectorAll('[data-modo]').forEach(x=>{x.classList.toggle('btn-primary',x===b);x.classList.toggle('btn-outline-primary',x!==b);x.setAttribute('aria-pressed',String(x===b));});atualizar();});
  atualizar();
}

// Relatório de fases: mesmo modelo de PDF, nova fonte de dados (sem API legada).
async function criarPDFFasesProcesso() {
  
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
        processoDataUTC(p.data_doc) ? processoDataUTC(p.data_doc).toISOString().slice(0, 10).split("-").reverse().join("-") : "",
        processoDataUTC(p.data_val) ? processoDataUTC(p.data_val).toISOString().slice(0, 10).split("-").reverse().join("-") : "",
        p.refer ?? "",
        p.notas ?? "",
        processoMoeda(p.valor)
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

async function previewFasesProcesso() {
  try {
    const { doc } = await criarPDFFasesProcesso();
    window.open(doc.output("bloburl"), "_blank");
  } catch (erro) {
    console.error(erro);
    alert(erro.message || "Erro ao gerar o PDF.");
  }
}

async function exportarFasesProcesso() {
  try {
    const { doc, codigo } = await criarPDFFasesProcesso();
    doc.save(`Processo_${codigo}.pdf`);
  } catch (erro) {
    console.error(erro);
    alert(erro.message || "Erro ao gerar o PDF.");
  }
}
