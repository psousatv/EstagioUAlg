(() => {
    'use strict';
    const input = document.getElementById('txtPesquisa');
    const host = document.getElementById('showResultsForm');
    const kpiHost = document.getElementById('processosKpis');
    const countHost = document.getElementById('processosCount');
    const config = {
        total: ['Total de processos','total','folder-open'],
        '208': ['Estado 208','208','folder-open'],
        '206': ['Estado 206','206','folder-open'],
        '202': ['Estado 202','202','folder-open'],
        '203': ['Estado 203','203','folder-open'],
        '219': ['Estado 219','219','folder-open'],
        '220': ['Estado 220','220','folder-open'],
        '0': ['Outros Estados','outros','layer-group']
    };
    const order = ['total','208','206','202','203','219','220','0'];
    const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const number = new Intl.NumberFormat('pt-PT');
    const euro = new Intl.NumberFormat('pt-PT',{style:'currency',currency:'EUR'});
    const money = v => v == null || !Number.isFinite(Number(v)) ? '— €' : euro.format(Number(v));
    let timer, controller, seq = 0, filter = '', lastKpis = [];
    function renderKpis(kpis) {
        kpis = kpis.map(k => ({...k, estado: String(k.estado)}));
        lastKpis = kpis;
        kpiHost.innerHTML = kpis.map(k => {
            const [label,cls,icon] = config[k.estado] || config['0'];
            return `<button type="button" class="ps-kpi ps-${cls}" data-estado="${esc(k.estado)}" aria-pressed="${filter === k.estado}">
                <span class="ps-kpi-title">${esc(k.nome || label)}<i class="fas fa-${icon}"></i></span>
                <span class="ps-number">${k.total == null ? '—' : number.format(k.total)}</span>
                <small>Processos</small>
                <span class="ps-finance d-block">
                    <span>Previsto <b>${money(k.previsto)}</b></span>
                    <span>Adjudicado <b>${money(k.adjudicado)}</b></span>
                    <span>Faturado <b>${money(k.faturado)}</b></span>
                </span></button>`;
        }).join('');
    }
    function renderResults(j, q, incomplete) {
        if (!q && !filter) {
            host.textContent = incomplete ? 'Introduza pelo menos três caracteres.' : 'Introduza pelo menos três caracteres ou selecione um KPI.';
            countHost.textContent = '';
            return;
        }
        const total = j.kpis.find(k => String(k.estado) === (filter || 'total'))?.total ?? 0;
        countHost.textContent = `${number.format(total)} processos encontrados` + (j.mais ? ' · primeiros 100 apresentados' : '');
        if (!j.data.length) { host.textContent = 'Não foram encontrados processos.'; return; }
        const groups = new Map();
        j.data.forEach(d => {
            const key = d.estado_normalizado;
            if (!groups.has(key)) groups.set(key, []);
            groups.get(key).push(d);
        });
        host.innerHTML = Array.from(groups.values()).map(rows => {
            const first = rows[0], bucket = first.estado_grupo;
            const [label,cls] = config[bucket] || config['0'];
            const title = first.proces_estado_nome?.trim() || (Number(first.estado_normalizado) === -1 ? 'Sem estado' : `Estado ${first.estado_normalizado}`);
            return `<details class="ps-group ps-${cls}" open>
                <summary>${esc(title)} (${number.format(rows.length)} apresentados)</summary>
                <div class="table-responsive"><table class="table table-sm table-hover">
                <thead><tr><th>Processo</th><th>Designação</th><th>Fornecedor</th><th>NIF</th><th>Estado</th></tr></thead>
                <tbody>${rows.map(d => `<tr><td><a href="processoResults.html?codigoProcesso=${encodeURIComponent(d.proces_check)}">${esc(d.proces_padm || d.proces_check)}</a></td><td>${esc(d.proces_nome)}</td><td>${esc(d.ent_nome)}</td><td>${esc(d.ent_nif)}</td><td>${esc(d.proces_estado_nome)}</td></tr>`).join('')}</tbody></table></div></details>`;
        }).join('');
    }
    function change(immediate = false) {
        clearTimeout(timer);
        controller?.abort();
        const n = ++seq;
        const raw = input.value.trim();
        const incomplete = raw.length > 0 && raw.length < 3;
        const q = incomplete ? '' : raw;
        countHost.textContent = '';
        host.textContent = incomplete ? 'Introduza pelo menos três caracteres.' : 'A pesquisar…';
        renderKpis(order.map(estado => ({estado,total:null,nome:lastKpis.find(k => k.estado === estado)?.nome})));
        kpiHost.setAttribute('aria-busy','true');
        timer = setTimeout(async () => {
            controller = new AbortController();
            try {
                const params = new URLSearchParams({q,estado:filter});
                const r = await fetch('dados/processosDashboard.php?' + params,{signal:controller.signal, cache:'no-store'});
                const j = await r.json();
                if (!r.ok || !j.success) throw new Error(j.message || 'Erro na pesquisa.');
                if (n !== seq) return;
                if (!Array.isArray(j.kpis) || !Array.isArray(j.data)) throw new Error('Resposta JSON incompatível.');
                renderKpis(j.kpis);
                renderResults(j,q,incomplete);
            } catch(e) {
                if (e.name !== 'AbortError' && n === seq) {
                    console.error('processosSearch:', e);
                    host.textContent = 'Erro na pesquisa: ' + e.message;
                }
            } finally {
                if (n === seq) kpiHost.removeAttribute('aria-busy');
            }
        }, immediate ? 0 : 300);
    }
    input.addEventListener('input', () => { filter = ''; change(); });
    document.getElementById('btnLimpar').addEventListener('click', () => {
        input.value = ''; filter = ''; change(true); input.focus();
    });
    kpiHost.addEventListener('click', e => {
        const button = e.target.closest('[data-estado]');
        if (!button) return;
        if (input.value.trim().length < 3) input.value = '';
        filter = filter === button.dataset.estado ? '' : button.dataset.estado;
        change(true);
    });
    host.addEventListener('click', e => {
        const tr = e.target.closest('tbody tr');
        if (tr && !e.target.closest('a')) location.href = tr.querySelector('a').href;
    });
    change(true);
})();
