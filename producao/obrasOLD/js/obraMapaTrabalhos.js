/* Depende de global/js/formatadores.js */
async function mapaTrabalhos(codigo) {
    const host = document.getElementById('lstMapaTrabalhos');
    if (!host) return;
    host.textContent = 'A carregar mapa de trabalhos…';
    try {
        const f = window.AppFormatters;
        const response = await fetch('dados/obraMapaTrabalhos.php?codigoProcesso=' + encodeURIComponent(codigo));
        const json = await response.json();
        if (!response.ok || !json.success) throw new Error(json.message || 'Erro na consulta.');
        if (!json.data.length) { host.textContent = 'Sem trabalhos registados.'; return; }
        const levels = {R:0,T:1,I:2};
        const stack = [], rows = [];
        let totalO = 0, totalP = 0;
        for (const raw of json.data) {
            const tipo = String(raw.tipo_conta || '').trim().toUpperCase();
            const grupo = Object.prototype.hasOwnProperty.call(levels,tipo);
            if (grupo) while (stack.length && stack[stack.length-1].level >= levels[tipo]) stack.pop();
            const row = {...raw, tipo, grupo, id:rows.length, parents:stack.map(x=>x.id), level:grupo?levels[tipo]:(stack.length?stack[stack.length-1].level+1:0), o:0,p:0};
            rows.push(row);
            if (grupo) stack.push(row);
            if (tipo === 'M') {
                row.o = f.number(raw.valor_orcamento); row.p = f.number(raw.valor_empreiteiro);
                totalO += row.o; totalP += row.p;
                stack.forEach(x=>{x.o+=row.o;x.p+=row.p;});
            }
        }
        const closed = new Set();
        let mode = 'financeiro';
        const esc = f.escapeHtml, money = f.currency;
        const pct = (o,p)=>o===0?'—':f.percentage((p-o)/o*100);
        const delta = (o,p)=>p>o?'text-danger':p<o?'text-success':'';
        const num = v=>f.number(v).toLocaleString('pt-PT',{minimumFractionDigits:2,maximumFractionDigits:3});
        const render = ()=>{
            const unit = mode==='unitarios';
            const heads = unit?['Un.','Qt.','PU Orç.','PU Prop.','Desvio PU']:['Orçamento','Proposta','Desvio €','Desvio %'];
            const cells = (o,p)=>`<td>${money(o)}</td><td>${money(p)}</td><td class="${delta(o,p)}">${money(p-o)}</td><td class="${delta(o,p)}">${pct(o,p)}</td>`;
            const kpis = [['Orçamento',money(totalO)],['Proposta',money(totalP)],['Variação financeira',money(totalP-totalO)],['Variação percentual',pct(totalO,totalP)]];
            host.innerHTML = `<section class="obras-mapa"><div class="row mb-2">${kpis.map(([k,v])=>`<div class="col-6 col-lg-3 mb-2"><div class="card text-center p-2"><div>${k}</div><strong>${v}</strong></div></div>`).join('')}</div><div class="d-flex flex-wrap align-items-center mb-2"><div class="btn-group btn-group-sm mr-2 mb-1"><button type="button" class="btn btn-outline-secondary" data-action="expand">Expandir</button><button type="button" class="btn btn-outline-secondary" data-action="collapse">Recolher</button></div><div class="btn-group btn-group-sm mb-1">${[['financeiro','Financeiro'],['unitarios','Preços unitários'],['resumo','Resumo']].map(([m,t])=>`<button type="button" class="btn btn-outline-secondary ${mode===m?'active':''}" data-mode="${m}">${t}</button>`).join('')}</div></div><div class="obras-mapa-scroll"><table class="table table-sm table-hover mb-0"><thead><tr><th>Item</th><th>Designação</th>${heads.map(h=>`<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.filter(r=>!r.parents.some(id=>closed.has(id))&&(mode!=='resumo'||r.grupo)).map(r=>{
                const article = r.tipo==='M';
                const a=f.number(r.preco_unitario_orcamento), b=f.number(r.preco_unitario_empreiteiro);
                const values=unit?(article?`<td>${esc(r.unidades)}</td><td>${num(r.quantidade)}</td><td>${money(a)}</td><td>${money(b)}</td><td class="${delta(a,b)}">${money(b-a)}</td>`:'<td colspan="5"></td>'):(article||r.grupo?cells(r.o,r.p):'<td colspan="4"></td>');
                return `<tr class="${r.grupo?'obras-grupo obras-nivel-'+r.level:''}"><td>${esc(r.item)}</td><td style="padding-left:${8+r.level*16}px">${r.grupo?`<button type="button" class="obras-toggle" data-toggle-id="${r.id}" aria-expanded="${!closed.has(r.id)}" aria-label="Expandir ou recolher capítulo">${closed.has(r.id)?'▸':'▾'}</button>`:''}${esc(r.designacao)}</td>${values}</tr>`;
            }).join('')}</tbody>${unit?'':`<tfoot><tr><th colspan="2">Total geral</th>${cells(totalO,totalP)}</tr></tfoot>`}</table></div></section>`;
        };
        host.onclick = e=>{
            const b=e.target.closest('button'); if(!b||!host.contains(b))return;
            if(b.dataset.mode){mode=b.dataset.mode;closed.clear();}
            else if(b.dataset.action==='expand')closed.clear();
            else if(b.dataset.action==='collapse')rows.filter(r=>r.grupo).forEach(r=>closed.add(r.id));
            else if(b.dataset.toggleId!==undefined){const id=Number(b.dataset.toggleId);closed.has(id)?closed.delete(id):closed.add(id);}
            else return;
            render();
        };
        render();
    } catch (e) { host.textContent = 'Não foi possível carregar o mapa de trabalhos: '+e.message; }
}
