let processoCodigo = new URLSearchParams(location.search).get("codigoProcesso");
const pedidos = new Map();
function carregar(nome, id) {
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
function obterInicial() {
  if (!pedidoInicial) pedidoInicial = fetch("dados/processoResults.php?" + new URLSearchParams({codigoProcesso: processoCodigo, acao:"inicial"}), {cache:"no-store"}).then(async r=>{ const j=await r.json(); if(!r.ok || !j.success) throw new Error(j.message || "Erro ao carregar processo"); return dadosIniciais=j.data; }).catch(e=>{pedidoInicial=null; throw e;});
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
  const secoes = {lstResumo:"resumo",lstResumoCCP:"ccp",lstFasesProcesso:"milestones",lstRelacoes:"relacoes"};
  Object.keys(secoes).forEach(id=>{const el=document.getElementById(id); if(el) el.textContent="A carregar…";});
  obterInicial().then(d=>{Object.entries(secoes).forEach(([id,k])=>{const el=document.getElementById(id); if(el) el.innerHTML=d[k];}); configurarGeografia(d.processo); paginarRelacoes(); atualizarLayoutResumo();}).catch(e=>{Object.keys(secoes).forEach(id=>{const el=document.getElementById(id); if(el) el.textContent=e.message;});});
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
  if (faturacao) faturacao.disabled = aba !== "faturas";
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
  const host=document.getElementById("lstHistorico"); if(!host || pedidos.has("lstHistorico")) return;
  host.textContent="A carregar…";
  pedidos.set("lstHistorico", fetch("dados/processoResults.php?"+new URLSearchParams({codigoProcesso:processoCodigo,acao:"historico"})).then(async r=>{const j=await r.json(); if(!r.ok || !j.success) throw Error(j.message); await renderHistorico(host,j.data);}).catch(e=>{pedidos.delete("lstHistorico");host.textContent=e.message || "Erro ao carregar histórico.";}));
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
  try { documentos=await Documentos.listar(processoCodigo); } catch(e) { erroDocumentos=e.message; }
  const docsDe=m=>m.historico_key==null?[]:documentos.filter(d=>String(d.historico_key)===String(m.historico_key));
  const movimentos = dados.movimentos || [];
  const fases = dados.fases || [];
  const val = v => String(v ?? '').trim() || '—';
  const iso = v => /^\d{4}-\d{2}-\d{2}/.test(String(v)) && !String(v).startsWith('0000-00-00') ? String(v).slice(0,10) : '';
  const data = v => iso(v) ? iso(v).split('-').reverse().join('-') : '—';
  const moeda = v => v == null || v === '' || !Number.isFinite(Number(v)) ? '—' : new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'}).format(Number(v));
  const normal = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const el = (tag, cls, txt) => { const n=document.createElement(tag); if(cls)n.className=cls; if(txt!==undefined)n.textContent=txt; return n; };
  host.innerHTML = `<div class="hist-kpis"></div><div class="hist-toolbar"><input class="form-control form-control-sm" type="search" placeholder="Pesquisar assunto, documento ou observações…" aria-label="Pesquisar histórico"><select class="form-control form-control-sm" aria-label="Ordenação"><option value="desc">Mais recentes</option><option value="asc">Mais antigos</option></select><div class="btn-group"><button type="button" class="btn btn-sm btn-primary" data-modo="cronologia">Cronologia</button><button type="button" class="btn btn-sm btn-outline-primary" data-modo="tabela">Tabela</button></div></div><div class="hist-layout"><aside class="hist-fases" aria-label="Fases do procedimento"></aside><section class="hist-conteudo"><div class="hist-contagem" aria-live="polite"></div><div class="hist-resultados"></div></section></div>`;
  let fase='', modo='cronologia';
  const kpis=host.querySelector('.hist-kpis'), nav=host.querySelector('.hist-fases'), lista=host.querySelector('.hist-resultados'), pesquisa=host.querySelector('input'), ordem=host.querySelector('select');
  const ultimo=movimentos.map(m=>iso(m.historico_dataemissao)).filter(Boolean).sort().pop();
  const docs=new Set(movimentos.map(m=>[m.historico_doc,m.historico_num].filter(x=>String(x??'').trim()).join(' / ')).filter(Boolean));
  for(const [rotulo,valor] of [['Movimentos',movimentos.length],['Referências documentais distintas',docs.size],['Fases com registos',fases.filter(f=>f!=='Outros movimentos'&&movimentos.some(m=>m.fases.includes(f))).length],['Última emissão',data(ultimo)]]) {
    const k=el('div','hist-kpi'); k.append(el('strong','',valor),el('span','',rotulo)); kpis.append(k);
  }
  nav.append(el('h6','','Fases do procedimento'));
  for(const f of ['',...fases]) {
    const b=el('button','hist-fase'); b.type='button'; b.dataset.fase=f;
    b.append(el('span','',f||'Todas as fases'),el('span','hist-num',f?movimentos.filter(m=>m.fases.includes(f)).length:movimentos.length));
    b.onclick=()=>{fase=f; atualizar();}; nav.append(b);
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
  host.querySelectorAll('[data-modo]').forEach(b=>b.onclick=()=>{modo=b.dataset.modo;host.querySelectorAll('[data-modo]').forEach(x=>{x.classList.toggle('btn-primary',x===b);x.classList.toggle('btn-outline-primary',x!==b);x.setAttribute('aria-pressed',String(x===b));});atualizar();});
  atualizar();
}
