let processoCodigo = new URLSearchParams(location.search).get('codigoProcesso');
const pedidos = new Map();
function carregar(nome,id) {
    const host=document.getElementById(id); if(!host) return Promise.resolve();
    if(!pedidos.has(id)) {
        host.textContent='A carregar…';
        pedidos.set(id,fetch('dados/'+nome+'.php?'+new URLSearchParams({codigoProcesso:processoCodigo}))
            .then(r=>{if(!r.ok) throw Error();return r.text();})
            .then(t=>{host.innerHTML=t;})
            .catch(()=>{pedidos.delete(id);host.textContent='Erro ao carregar. Atualize ou volte a selecionar a aba.';}));
    }
    return pedidos.get(id);
}
function processoSelected(){
    if(!/^[1-9]\d*$/.test(processoCodigo||'')){document.getElementById('processoSelected').textContent='Processo inválido';return;}
    pedidos.clear(); window.PlaneamentoFinanceiro?.invalidar();
    carregarCabecalhoProcesso();
    [['processoResumo','lstResumo'],['processoResumoCCP','lstResumoCCP'],['processoMilestones','lstFasesProcesso'],['processoRelacoes','lstRelacoes']].forEach(a=>carregar(...a));
    const buttons=[...document.querySelectorAll('#tabMenu button')];
    buttons.forEach(b=>{
        const id=b.getAttribute('data-bs-target').slice(1);
        b.removeAttribute('data-bs-toggle');
        b.onclick=()=>{
            buttons.forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-selected',String(x===b));});
            document.querySelectorAll('#tabContent > .tab-pane').forEach(x=>{x.classList.toggle('active',x.id===id);x.classList.toggle('show',x.id===id);});
            atualizarBotaoPDF(id);
            if(id==='historico')carregar('processoHistorico','lstHistorico');
            if(id==='faturas')carregar('processoFaturas','lstFaturas');
            if(id==='financeiro')Financeiro(processoCodigo);
        };
    });
    atualizarBotaoPDF('resumo');
}
function redirectProcesso(codigo){location.href='processoResults.html?'+new URLSearchParams({codigoProcesso:codigo});}
function redirectObras(){location.href='../obras/obraResults.html?'+new URLSearchParams({codigoProcesso:processoCodigo});}
function redirectHome(){location.href='processosDashboard.html';}
function atualizarBotaoPDF(aba){
    const faturacao=document.getElementById('btnProcessoPDF');
    const financeiro=document.getElementById('btnFinanceiroPDF');
    if(faturacao) faturacao.disabled=aba!=='faturas';
    if(financeiro){
        financeiro.disabled=aba!=='financeiro';
        financeiro.classList.toggle('btn-success',aba==='financeiro');
        financeiro.classList.toggle('btn-secondary',aba!=='financeiro');
    }
}
function gerarRelatorioProcesso(){
    const financeiro=document.getElementById('financeiro');
    const host=document.getElementById('lstFinanceiro');
    if(!financeiro?.classList.contains('active'))return;
    if(typeof window.PlaneamentoFinanceiroRelatorio?.visualizar!=='function'){alert('Módulo de relatório financeiro indisponível.');return;}
    if(!window.jspdf?.jsPDF){alert('Biblioteca PDF indisponível.');return;}
    if(!host?.querySelector('.pf-kpis') || !host.querySelector('.pf-meses table')){alert('Aguarde pelo carregamento dos dados financeiros.');return;}
    window.PlaneamentoFinanceiroRelatorio.visualizar(host);
}
function redirectInformacoesCPV(){alert('Consulta CPV ainda não implementada.');}
async function Financeiro(codigo){const host=document.getElementById('lstFinanceiro');if(!window.PlaneamentoFinanceiro){host.textContent='Componente financeiro indisponível';return;} await PlaneamentoFinanceiro.mostrar(host,codigo);}

function carregarCabecalhoProcesso() {
    const dados = ProcessoHeader.obter(processoCodigo) || {
        proces_check: processoCodigo, proces_padm: '',
        proces_nome: 'Identificação indisponível — selecione o processo no Dashboard'
    };
    ProcessoHeader.render('processoSelected', dados, {
        pesquisar: true, imprimir: true,
        onPesquisar: () => redirectHome(),
        onImprimir: d => {
            if (typeof imprimeRelatorio === 'function') imprimeRelatorio(Number(d.proces_check));
            else alert('Relatório indisponível.');
        }
    });
}
