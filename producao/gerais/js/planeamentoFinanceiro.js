/* Componente partilhado de produção. Requer AppFormatters. */
window.PlaneamentoFinanceiro = (() => {
    const cache = new Map();
    const endpoint = new URL('../dados/planeamentoFinanceiro.php', document.currentScript.src);
    function obter(codigo, acao = 'planeamento') {
        const url = new URL(endpoint);
        url.search = new URLSearchParams({ codigoProcesso: codigo, acao });
        const key = url.href;
        if (!cache.has(key))
            cache.set(
                key,
                fetch(key, { credentials: 'same-origin' })
                    .then(async (r) => {
                        const j = await r.json();
                        if (!r.ok || !j.success) throw new Error(j.message || 'Erro na consulta');
                        return j.data;
                    })
                    .catch((e) => {
                        cache.delete(key);
                        throw e;
                    })
            );
        return cache.get(key);
    }
    const ultimaAprovada = (revs) =>
        [...(revs || [])]
            .filter((r) => r.ppr_estado === 'Aprovado')
            .sort((a, b) => Number(b.ppr_numero) - Number(a.ppr_numero))[0];
    const dataPt = (v) => {
        const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        return m ? `${m[3]}-${m[2]}-${m[1]}` : '—';
    };
    const diaUTC = (v) => {
        const m = String(v || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m || Number(m[1]) < 1900) return null;
        const t = Date.UTC(+m[1], +m[2] - 1, +m[3]);
        const d = new Date(t);
        return d.getUTCFullYear() === +m[1] &&
            d.getUTCMonth() === +m[2] - 1 &&
            d.getUTCDate() === +m[3]
            ? t
            : null;
    };
    const periodoPt = (v) => {
        const m = /^(\d{4})-(\d{2})$/.exec(v);
        return m
            ? new Date(Number(m[1]), Number(m[2]) - 1, 1).toLocaleDateString('pt-PT', {
                  month: 'long',
                  year: 'numeric',
              })
            : v;
    };
    const api = {
        async mostrar(host, codigo) {
            if (!host) return;
            host.textContent = 'A carregar planeamento…';
            try {
                api.render(host, await obter(codigo));
            } catch (e) {
                host.textContent = 'Erro ao carregar planeamento: ' + e.message;
            }
        },
        render(host, data) {
            const f = window.AppFormatters,
                esc = f.escapeHtml;
            const c = (v) => Math.round((Number(v) || 0) * 100),
                money = (v) => f.currency(v / 100);
            const rows = data.original,
                revs = data.revisoes,
                fatur = data.faturas || [];
            const sum = (arr, key) => arr.reduce((t, r) => t + c(r[key]), 0);
            const exec = data.autos || [],
                proxy =
                    !exec.length &&
                    ['Aquisição de Serviços', 'Aquisição de Bens'].includes(data.contrato);
            const realizados = proxy ? fatur : exec;
            const original = sum(rows, 'valor_previsto'),
                autos = sum(realizados, 'valor'),
                billed = sum(fatur, 'valor');
            const active = ultimaAprovada(revs);
            const termoOriginal = data.termo_original;
            const diasRevisao = new Map();
            let termoAnterior = termoOriginal;
            for (const r of [...revs].sort((a, b) => Number(a.ppr_numero) - Number(b.ppr_numero))) {
                const a = diaUTC(termoAnterior),
                    b = diaUTC(r.ppr_data_termo);
                diasRevisao.set(
                    String(r.ppr_id),
                    a === null || b === null ? '—' : `${(b - a) / 86400000} dias`
                );
                if (['Aprovado', 'Substituído'].includes(r.ppr_estado))
                    termoAnterior = r.ppr_data_termo;
            }
            const contract = active ? c(active.ppr_valor_contratual) : original;
            const kpis = [
                ['Plano original', original],
                ['Plano vigente', contract],
                [proxy ? 'Realização (faturação)' : 'Executado', autos],
                ['Faturado líquido', billed],
                ['Remanescente estimado', rows.length || active ? contract - autos : null],
                ['Diferença autos / faturação', autos - billed],
            ];
            host.innerHTML = `<div class="pf-kpis">${kpis
                .map(
                    ([k, v]) =>
                        `<div class="card pf-kpi"><span>${k}</span><b>${
                            v === null ? '—' : esc(money(v))
                        }</b></div>`
                )
                .join('')}</div>
            <p class="small mt-2">${
                proxy
                    ? 'Realização financeira baseada na faturação (sem autos).'
                    : 'Execução: autos com número inferior a 90.'
            } Faturação: FTN, FTC e NC, sem IVA, pela data da fatura. NC consideradas com o sinal registado. RPR e IND excluídos provisoriamente. Remanescente estimado com base no plano vigente ou original.</p>
            <div class="card p-3 mb-3"><div class="d-flex justify-content-between align-items-center flex-wrap"><strong>Planeamento mensal</strong><select class="form-control form-control-sm pf-versao" aria-label="Versão"><option value="">Original</option>${revs
                .map(
                    (r) =>
                        `<option value="${esc(r.ppr_id)}">Revisão ${esc(r.ppr_numero)} — ${esc(
                            r.ppr_estado
                        )}</option>`
                )
                .join(
                    ''
                )}</select></div><div class="pf-chart"><canvas></canvas></div><div class="table-responsive pf-meses"></div><p class="small mb-0">Datas reais de execução e faturação. Registos sem data válida entram nos totais, mas não no gráfico mensal. A curva reprogramada é apresentada quando o detalhe representa o plano integral e coincide com o valor contratual.</p></div>
            <div class="card p-3 mb-3"><strong class="mb-2">Histórico de planeamento</strong><div class="obras-autos-grid">
            <div class="card obras-autos-kpi obras-autos-neutro"><div class="obras-autos-titulo">Plano original</div><div class="obras-autos-linha"><span>Consignação</span><b>${
                diaUTC(data.consignacao_original) === null ? '—' : dataPt(data.consignacao_original)
            }</b></div><div class="obras-autos-linha"><span>Prazo inicial</span><b>${
                Number(data.prazo_original) > 0 ? esc(data.prazo_original) + ' dias' : '—'
            }</b></div><div class="obras-autos-linha"><span>Termo inicial</span><b>${
                diaUTC(termoOriginal) === null ? '—' : dataPt(termoOriginal)
            }</b></div><div class="obras-autos-linha"><span>Valor</span><b>${esc(
                money(original)
            )}</b></div><div class="text-center">${
                active ? 'Referência inicial' : 'Plano vigente'
            }</div></div>
            ${[...revs]
                .sort((a, b) => Number(a.ppr_numero) - Number(b.ppr_numero))
                .map((r) => {
                    const vigente = active && String(active.ppr_id) === String(r.ppr_id);
                    return `<div class="card obras-autos-kpi obras-autos-${
                        vigente ? 'positivo' : 'neutro'
                    }"><div class="obras-autos-titulo">Revisão n.º ${esc(r.ppr_numero)}</div>${
                        r.ppr_motivo
                            ? `<div class="text-center mb-2">${esc(r.ppr_motivo)}</div>`
                            : ''
                    }<div class="obras-autos-linha"><span>Aprovação</span><b>${dataPt(
                        r.ppr_data_aprovacao
                    )}</b></div><div class="obras-autos-linha"><span>Corte</span><b>${dataPt(
                        r.ppr_data_corte
                    )}</b></div><div class="obras-autos-linha"><span>Termo</span><b>${dataPt(
                        r.ppr_data_termo
                    )}</b></div><div class="obras-autos-linha"><span>${
                        r.ppr_estado === 'rascunho' ? 'Variação proposta' : 'Variação do prazo'
                    }</span><b>${esc(
                        diasRevisao.get(String(r.ppr_id))
                    )}</b></div><div class="obras-autos-linha"><span>Valor</span><b>${esc(
                        money(c(r.ppr_valor_contratual))
                    )}</b></div><div class="obras-autos-linha"><span>Remanescente no corte</span><b>${esc(
                        money(c(r.ppr_valor_remanescente))
                    )}</b></div><div class="text-center">${
                        vigente
                            ? 'Plano vigente'
                            : esc(
                                  r.ppr_estado === 'Substituído'
                                      ? 'Substituído'
                                      : r.ppr_estado === 'rascunho'
                                      ? 'Rascunho'
                                      : r.ppr_estado
                              )
                    }</div></div>`;
                })
                .join('')}</div></div>
            <h6>Execução financeira — ${
                active ? `Revisão n.º ${esc(active.ppr_numero)} (vigente)` : 'Plano original'
            }</h6><div class="pf-autos"></div>`;
            api.renderAutos(host.querySelector('.pf-autos'), data);
            const sel = host.querySelector('.pf-versao');
            if (active) sel.value = String(active.ppr_id);
            let chart;
            const renderMonths = () => {
                const map = new Map();
                const add = (y, m, k, v) => {
                    y = Number(y);
                    m = Number(m);
                    if (
                        !Number.isInteger(y) ||
                        y < 1900 ||
                        y > 2200 ||
                        !Number.isInteger(m) ||
                        m < 1 ||
                        m > 12
                    )
                        return;
                    const key = `${y}-${String(m).padStart(2, '0')}`;
                    if (!map.has(key)) map.set(key, { p: 0, e: 0, f: 0, r: 0 });
                    map.get(key)[k] += c(v);
                };
                rows.forEach((a) => add(a.ano, a.mes_previsto, 'p', a.valor_previsto));
                realizados.forEach((a) => add(a.ano, a.mes, 'e', a.valor));
                fatur.forEach((a) => add(a.ano, a.mes, 'f', a.valor));
                const rev = revs.find((r) => String(r.ppr_id) === sel.value);
                if (rev)
                    rev.detalhe.forEach((a) =>
                        add(a.pprd_ano, a.pprd_mes, 'r', a.pprd_valor_previsto)
                    );
                const integral =
                    rev && sum(rev.detalhe, 'pprd_valor_previsto') === c(rev.ppr_valor_contratual);
                const keys = [...map.keys()].sort(),
                    series = [
                        ['p', 'Original'],
                        ['e', proxy ? 'Realização (faturação)' : 'Executado'],
                        ['f', 'Faturado'],
                        ...(rev
                            ? [['r', integral ? 'Reprogramado integral' : 'Reprogramado (detalhe)']]
                            : []),
                    ];
                host.querySelector('.pf-meses').innerHTML =
                    (rev && !integral
                        ? `<p class="small text-danger">Revisão: detalhe ${esc(
                              money(sum(rev.detalhe, 'pprd_valor_previsto'))
                          )}; contratual ${esc(
                              money(c(rev.ppr_valor_contratual))
                          )}; diferença ${esc(
                              money(
                                  sum(rev.detalhe, 'pprd_valor_previsto') -
                                      c(rev.ppr_valor_contratual)
                              )
                          )}. Curva indisponível.</p>`
                        : '') +
                    `<table class="table table-sm table-striped"><thead><tr><th>Mês</th>${series
                        .map((x) => `<th class="text-right">${x[1]}</th>`)
                        .join('')}</tr></thead><tbody>${keys
                        .map(
                            (k) =>
                                `<tr><td>${k}</td>${series
                                    .map(
                                        ([x]) =>
                                            `<td class="text-right">${esc(
                                                money(map.get(k)[x])
                                            )}</td>`
                                    )
                                    .join('')}</tr>`
                        )
                        .join('')}</tbody></table>`;
                if (chart) chart.destroy();
                if (window.Chart) {
                    chart = new Chart(host.querySelector('canvas'), {
                        type: 'line',
                        data: {
                            labels: keys,
                            datasets: series
                                .filter(([k]) => k !== 'r' || integral)
                                .map(([k, label]) => {
                                    let total = 0;
                                    return {
                                        label,
                                        data: keys.map((m) => (total += map.get(m)[k]) / 100),
                                        tension: 0.15,
                                    };
                                }),
                        },
                        options: { responsive: true, maintainAspectRatio: false },
                    });
                }
            };
            sel.onchange = renderMonths;
            renderMonths();
        },
        obter,
        invalidar() {
            cache.clear();
        },
        async mostrarAutos(host, codigo) {
            if (!host) return;
            host.textContent = 'A carregar autos…';
            try {
                api.renderAutos(host, await obter(codigo, 'planeamento'));
            } catch (e) {
                host.textContent = 'Não foi possível carregar os autos. ';
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'btn btn-outline-secondary btn-sm';
                b.textContent = 'Tentar novamente';
                b.onclick = () => api.mostrarAutos(host, codigo);
                host.appendChild(b);
            }
        },
        renderAutos(host, data) {
            const f = window.AppFormatters,
                esc = f.escapeHtml;
            const cent = (v) => Math.round((Number(v) || 0) * 100);
            const money = (v) => (v === null ? '—' : f.currency(v / 100));
            const signed = (v) => (v === null ? '—' : (v > 0 ? '+' : '') + money(v));
            const pct = (p, e) =>
                p === null || p === 0
                    ? '—'
                    : (e - p > 0 ? '+' : '') + f.percentagem(((e - p) / p) * 100);
            const key = (y, m) =>
                Number.isInteger(Number(y)) &&
                Number(y) >= 1900 &&
                Number(y) <= 2200 &&
                Number.isInteger(Number(m)) &&
                Number(m) >= 1 &&
                Number(m) <= 12
                    ? `${Number(y)}-${String(Number(m)).padStart(2, '0')}`
                    : null;
            const active = ultimaAprovada(data.revisoes);
            const integral =
                !active ||
                ((active.detalhe || []).length > 0 &&
                    (active.detalhe || []).reduce((t, r) => t + cent(r.pprd_valor_previsto), 0) ===
                        cent(active.ppr_valor_contratual) &&
                    (active.detalhe || []).every((r) => key(r.pprd_ano, r.pprd_mes)));
            const map = new Map(),
                byAuto = new Map();
            const item = (k) => {
                if (!map.has(k)) map.set(k, { k, p: 0, r: 0, e: 0, f: 0, nums: new Set() });
                return map.get(k);
            };
            for (const a of data.original || []) {
                const k = key(a.ano, a.mes_previsto);
                if (k) item(k).p += cent(a.valor_previsto);
            }
            if (active && integral)
                for (const a of active.detalhe) {
                    item(key(a.pprd_ano, a.pprd_mes)).r += cent(a.pprd_valor_previsto);
                }
            const exec = data.autos || [];
            if (!exec.length) {
                host.textContent = 'Sem autos de medição registados.';
                return;
            }
            for (const a of exec) {
                const k = key(a.ano, a.mes) || 'Sem data';
                const x = item(k),
                    n = String(a.numero);
                x.e += cent(a.valor);
                x.nums.add(n);
                if (!byAuto.has(n)) byAuto.set(n, new Set());
                byAuto.get(n).add(k);
            }
            let naoAssociado = 0;
            for (const a of data.faturas || []) {
                const ks = byAuto.get(String(a.numero));
                if (ks && ks.size === 1) item([...ks][0]).f += cent(a.valor);
                else naoAssociado += cent(a.valor);
            }
            const meses = [...map.values()]
                .filter((x) => x.nums.size && x.k !== 'Sem data')
                .map((x) => x.k)
                .sort();
            const ultimo = meses[meses.length - 1];
            const itens = [...map.values()]
                .filter((x) => x.nums.size || (ultimo && x.k <= ultimo))
                .sort((a, b) => a.k.localeCompare(b.k));
            for (const x of itens) {
                if (x.k === 'Sem data') {
                    x.p = null;
                    x.r = null;
                } else if (!active) x.r = x.p;
                else if (!integral) x.r = null;
            }
            const classe = (p, e) =>
                p === null || p === 0
                    ? 'neutro'
                    : e > p
                    ? 'positivo'
                    : e < p
                    ? 'negativo'
                    : 'igual';
            const linha = (k, v, c = '') =>
                `<div class="obras-autos-linha ${c}"><span>${k}</span><b>${esc(v)}</b></div>`;
            const soma = (k) =>
                itens.some((x) => x[k] === null) ? null : itens.reduce((t, x) => t + x[k], 0);
            const p = soma('p'),
                r = soma('r'),
                e = soma('e'),
                fat = soma('f');
            const desvio = (p, e) => (p === null ? null : e - p);
            const detalheTotal = active
                ? (active.detalhe || []).reduce((t, x) => t + cent(x.pprd_valor_previsto), 0)
                : 0;
            host.innerHTML = `${
                !integral
                    ? `<p class="small text-danger">Revisão n.º ${esc(
                          active.ppr_numero
                      )}: detalhe ${esc(money(detalheTotal))}; contratual ${esc(
                          money(cent(active.ppr_valor_contratual))
                      )}; diferença ${esc(
                          signed(detalheTotal - cent(active.ppr_valor_contratual))
                      )}. ${
                          !(active.detalhe || []).length
                              ? 'Sem detalhe mensal.'
                              : (active.detalhe || []).some((x) => !key(x.pprd_ano, x.pprd_mes))
                              ? 'Existem períodos inválidos.'
                              : ''
                      } Desvios vigentes indisponíveis.</p>`
                    : ''
            }
        <div class="obras-autos-grid">${itens
            .map(
                (x) => `<div class="card obras-autos-kpi obras-autos-${classe(x.r, x.e)}">
        <div class="obras-autos-titulo">${esc(periodoPt(x.k))} — ${
                    x.nums.size
                        ? 'Auto(s) ' +
                          esc([...x.nums].sort((a, b) => Number(a) - Number(b)).join(', '))
                        : 'Sem autos'
                }</div>
        ${linha('Previsto original', money(x.p))}${linha('Previsto vigente', money(x.r))}${linha(
                    'Executado',
                    money(x.e)
                )}${linha('Faturado associado', money(x.f))}${linha(
                    'Por faturar (associado)',
                    money(x.e - x.f)
                )}
        ${linha(
            'Desvio original',
            signed(desvio(x.p, x.e))
        )}<div class="obras-autos-percentagem">${esc(pct(x.p, x.e))}</div>
        ${linha(
            'Desvio vigente',
            signed(desvio(x.r, x.e)),
            'obras-autos-desvio'
        )}<div class="obras-autos-percentagem obras-autos-desvio">${esc(pct(x.r, x.e))}</div></div>`
            )
            .join('')}</div>
        <div class="card obras-autos-total obras-autos-${classe(
            r,
            e
        )} mt-3"><div class="obras-autos-titulo">Total acumulado — ${
                ultimo ? esc(periodoPt(ultimo)) : 'Sem data'
            } — ${byAuto.size} autos</div><div class="obras-autos-total-grid">${[
                ['Previsto original', money(p)],
                ['Previsto vigente', money(r)],
                ['Executado', money(e)],
                ['Faturado associado', money(fat)],
                ['Por faturar (associado)', money(e - fat)],
                ['Desvio original', signed(desvio(p, e)) + ' / ' + pct(p, e)],
                ['Desvio vigente', signed(desvio(r, e)) + ' / ' + pct(r, e)],
            ]
                .map(([k, v]) => `<div><span>${k}</span><b>${esc(v)}</b></div>`)
                .join('')}</div></div>
        ${
            naoAssociado !== 0
                ? `<p class="small mt-2">Faturação não associada aos cartões: ${esc(
                      money(naoAssociado)
                  )} (incluída nos KPI globais).</p>`
                : ''
        }`;
        },
    };
    return Object.freeze(api);
})();
