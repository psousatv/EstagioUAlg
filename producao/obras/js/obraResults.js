/* Depende de global/js/formatadores.js */
function renderMapa(data, situacao = false) {
    const host = document.getElementById(situacao ? 'lstMapaSituacao' : 'lstMapaTrabalhos');
    if (!host) return;
    host.textContent = 'A carregar mapa de trabalhos…';
    try {
        const f = window.AppFormatters;
        if (!data.length) {
            host.textContent = 'Sem trabalhos registados.';
            return;
        }
        const levels = { R: 0, T: 1, I: 2 };
        const stack = [],
            rows = [];
        let totalO = 0,
            totalP = 0;
        for (const raw of data) {
            const tipo = String(raw.tipo_conta || '')
                .trim()
                .toUpperCase();
            const grupo = Object.prototype.hasOwnProperty.call(levels, tipo);
            if (grupo)
                while (stack.length && stack[stack.length - 1].level >= levels[tipo]) stack.pop();
            const row = {
                ...raw,
                tipo,
                grupo,
                id: rows.length,
                parents: stack.map((x) => x.id),
                level: grupo ? levels[tipo] : stack.length ? stack[stack.length - 1].level + 1 : 0,
                o: 0,
                p: 0,
            };
            rows.push(row);
            if (grupo) stack.push(row);
            if (tipo === 'M') {
                row.o = f.number(situacao ? raw.valor_empreiteiro : raw.valor_orcamento);
                row.p = f.number(situacao ? raw.valor_executado : raw.valor_empreiteiro);
                totalO += row.o;
                totalP += row.p;
                stack.forEach((x) => {
                    x.o += row.o;
                    x.p += row.p;
                });
            }
        }
        const closed = new Set();
        let mode = 'financeiro';
        const esc = f.escapeHtml,
            money = f.currency;
        const pct = (o, p) => (o === 0 ? '—' : f.percentagem(((situacao ? p : p - o) / o) * 100));
        const delta = (o, p) =>
            situacao ? '' : p > o ? 'text-danger' : p < o ? 'text-success' : '';
        const num = (v) =>
            f.number(v).toLocaleString('pt-PT', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 3,
            });
        Obras.mapas.set(situacao ? 'situacao' : 'trabalhos', {
            rows,
            totalO,
            totalP,
            situacao,
        });
        const render = () => {
            const unit = mode === 'unitarios';
            const heads = situacao
                ? unit
                    ? ['Un.', 'Qt. proposta', 'PU', 'Qt. executada', 'Qt. por executar']
                    : ['Proposto', 'Executado', 'Por executar', 'Execução %']
                : unit
                ? ['Un.', 'Qt.', 'PU Orç.', 'PU Prop.', 'Desvio PU']
                : ['Orçamento', 'Proposta', 'Desvio €', 'Desvio %'];
            const cells = (o, p) =>
                `<td>${money(o)}</td><td>${money(p)}</td><td class="${delta(o, p)}">${money(
                    situacao ? o - p : p - o
                )}</td><td class="${delta(o, p)}">${pct(o, p)}</td>`;
            const kpis = situacao
                ? [
                      ['Valor contratual', money(totalO)],
                      ['Executado', money(totalP)],
                      ['Por executar', money(totalO - totalP)],
                      ['Grau de execução', pct(totalO, totalP)],
                  ]
                : [
                      ['Orçamento', money(totalO)],
                      ['Proposta', money(totalP)],
                      ['Variação financeira', money(totalP - totalO)],
                      ['Variação percentual', pct(totalO, totalP)],
                  ];
            host.innerHTML = `<section class="obras-mapa"><div class="row mb-2">${kpis
                .map(
                    ([k, v]) =>
                        `<div class="col-6 col-lg-3 mb-2"><div class="card text-center p-2"><div>${k}</div><strong>${v}</strong></div></div>`
                )
                .join(
                    ''
                )}</div><div class="d-flex flex-wrap align-items-center mb-2"><div class="btn-group btn-group-sm mr-2 mb-1"><button type="button" class="btn btn-outline-secondary" data-action="expand">Expandir</button><button type="button" class="btn btn-outline-secondary" data-action="collapse">Recolher</button></div><div class="btn-group btn-group-sm mb-1">${[
                ['financeiro', 'Financeiro'],
                ['unitarios', situacao ? 'Quantidades' : 'Preços unitários'],
                ['resumo', 'Resumo'],
            ]
                .map(
                    ([m, t]) =>
                        `<button type="button" class="btn btn-outline-secondary ${
                            mode === m ? 'active' : ''
                        }" data-mode="${m}">${t}</button>`
                )
                .join(
                    ''
                )}</div></div><div class="obras-mapa-scroll"><table class="table table-sm table-hover mb-0"><thead><tr><th>Item</th><th>Designação</th>${heads
                .map((h) => `<th>${h}</th>`)
                .join('')}</tr></thead><tbody>${rows
                .filter(
                    (r) => !r.parents.some((id) => closed.has(id)) && (mode !== 'resumo' || r.grupo)
                )
                .map((r) => {
                    const article = r.tipo === 'M';
                    const a = f.number(r.preco_unitario_orcamento),
                        b = f.number(r.preco_unitario_empreiteiro);
                    const values = unit
                        ? article
                            ? situacao
                                ? `<td>${esc(r.unidades)}</td><td>${num(
                                      r.quantidade
                                  )}</td><td>${money(b)}</td><td>${num(
                                      r.quantidade_executado
                                  )}</td><td>${num(
                                      f.number(r.quantidade) - f.number(r.quantidade_executado)
                                  )}</td>`
                                : `<td>${esc(r.unidades)}</td><td>${num(
                                      r.quantidade
                                  )}</td><td>${money(a)}</td><td>${money(b)}</td><td class="${delta(
                                      a,
                                      b
                                  )}">${money(b - a)}</td>`
                            : '<td colspan="5"></td>'
                        : article || r.grupo
                        ? cells(r.o, r.p)
                        : '<td colspan="4"></td>';
                    return `<tr class="${
                        r.grupo ? 'obras-grupo obras-nivel-' + r.level : ''
                    }"><td>${esc(r.item)}</td><td style="padding-left:${8 + r.level * 16}px">${
                        r.grupo
                            ? `<button type="button" class="obras-toggle" data-toggle-id="${
                                  r.id
                              }" aria-expanded="${!closed.has(
                                  r.id
                              )}" aria-label="Expandir ou recolher capítulo">${
                                  closed.has(r.id) ? '▸' : '▾'
                              }</button>`
                            : ''
                    }${esc(r.designacao)}</td>${values}</tr>`;
                })
                .join('')}</tbody>${
                unit
                    ? ''
                    : `<tfoot><tr><th colspan="2">Total geral</th>${cells(
                          totalO,
                          totalP
                      )}</tr></tfoot>`
            }</table></div></section>`;
        };
        host.onclick = (e) => {
            const b = e.target.closest('button');
            if (!b || !host.contains(b)) return;
            if (b.dataset.mode) {
                mode = b.dataset.mode;
                closed.clear();
            } else if (b.dataset.action === 'expand') closed.clear();
            else if (b.dataset.action === 'collapse')
                rows.filter((r) => r.grupo).forEach((r) => closed.add(r.id));
            else if (b.dataset.toggleId !== undefined) {
                const id = Number(b.dataset.toggleId);
                closed.has(id) ? closed.delete(id) : closed.add(id);
            } else return;
            render();
        };
        render();
    } catch (e) {
        host.textContent = 'Não foi possível apresentar o mapa: ' + e.message;
    }
}

const Obras = {
    Estado: { codigo: null, cache: new Map() },
    mapas: new Map(),
    async gerarPDF() {
        const aba = document.querySelector('#tabContent > .tab-pane.active')?.id;
        if (!['trabalhos', 'situacao'].includes(aba)) return;
        const mapa = this.mapas.get(aba);
        if (!mapa) {
            alert('O mapa ainda não está disponível ou não contém trabalhos.');
            return;
        }
        try {
            const dados = await this.API.obter('inicial');
            window.ObrasTrabalhosRelatorios.visualizar(mapa, dados);
        } catch (e) {
            alert('Não foi possível gerar o PDF: ' + e.message);
        }
    },
    API: {
        obter(acao) {
            const cache = Obras.Estado.cache;
            if (!cache.has(acao)) {
                const params = new URLSearchParams({
                    codigoProcesso: Obras.Estado.codigo,
                    acao,
                });
                cache.set(
                    acao,
                    fetch('dados/obraResults.php?' + params)
                        .then(async (r) => {
                            const j = await r.json();
                            if (!r.ok || !j.success)
                                throw new Error(j.message || 'Erro na consulta');
                            return j.data;
                        })
                        .catch((e) => {
                            cache.delete(acao);
                            throw e;
                        })
                );
            }
            return cache.get(acao);
        },
    },
    Resumo(d) {
        const f = window.AppFormatters;
        const esc = f.escapeHtml;
        const val = (v) => (v == null || String(v).trim() === '' ? '—' : String(v));
        const date = (v) =>
            !v || !String(v).trim() || String(v).startsWith('0000-00-00') ? '—' : f.date(v) || '—';
        const prazo =
            d.proces_prz_exec == null || d.proces_prz_exec === ''
                ? '—'
                : val(d.proces_prz_exec) + ' dias';
        const campo = (k, v) =>
            `<div class="obras-resumo-campo"><dt>${esc(k)}</dt><dd>${esc(val(v))}</dd></div>`;
        const kpis = [
            ['Estado da empreitada', val(d.proces_estado_nome)],
            ['Prazo contratual', prazo],
            ['Consignação', date(d.proces_data_csgn)],
            ['Termo previsto', date(d.proces_data_fim)],
            ['Receção Provisória', date(d.proces_data_rp)],
            ['Receção Definitiva', date(d.proces_data_rd)],
        ];
        identificacaoProcesso.guardar(d);
        identificacaoProcesso.render('obraSelected', d);
        document.getElementById(
            'lstObraResults'
        ).innerHTML = `<section class="obras-resumo"><div class="row">${kpis
            .map(
                ([k, v]) =>
                    `<div class="col-6 col-md-4 col-xl-2 mb-3"><div class="card obras-resumo-kpi h-100"><div>${esc(
                        k
                    )}</div><strong>${esc(v)}</strong>${
                        k === 'Estado da empreitada'
                            ? `<small>${esc(date(d.proces_data_estado))}</small>`
                            : ''
                    }</div></div>`
            )
            .join(
                ''
            )}</div><div class="row"><div class="col-lg-7 mb-3"><section class="card obras-resumo-painel h-100"><h6>Identificação da empreitada</h6><dl>${campo(
            'Processo administrativo',
            d.proces_padm
        )}${campo('Código interno', d.proces_check)}${campo(
            'Enquadramento',
            date(d.proces_data_enquadramento)
        )}${campo('Aprovação', date(d.proces_data_aprovacao))}${campo(
            'Descrição',
            d.proces_obs
        )}</dl></section></div><div class="col-lg-5 mb-3"><section class="card obras-resumo-painel h-100"><h6>Adjudicatário</h6><div class="obras-resumo-empresa">${esc(
            val(d.ent_nome)
        )}</div><dl>${campo('Código', d.ent_cod)}${campo('NIF', d.ent_nif)}${campo(
            'Alvará',
            d.ent_alvara
        )}</dl></section></div></div><section class="card obras-resumo-painel"><h6>Prazos contratuais</h6><div class="obras-resumo-tempo">${[
            ['Consignação', date(d.proces_data_csgn)],
            ['Prazo de execução', prazo],
            ['Termo previsto', date(d.proces_data_fim)],
            ['Receção Provisória', date(d.proces_data_rp)],
            ['Receção Definitiva', date(d.proces_data_rd)],
        ]
            .map(
                ([k, v]) =>
                    `<div class="obras-resumo-marco${
                        v === '—' ? ' obras-resumo-marco-vazio' : ''
                    }"><span>${esc(k)}</span><i aria-hidden="true"></i><strong>${esc(
                        v
                    )}</strong></div>`
            )
            .join(
                ''
            )}</div></section><section class="card obras-resumo-painel mt-3"><h6>Valores — Autos de Medição</h6><div id="lstObraAutos" aria-live="polite"></div></section></section>`;
    },
    async carregarAutos() {
        const host = document.getElementById('lstObraAutos');
        if (!host) return;
        if (!window.PlaneamentoFinanceiro) {
            host.textContent = 'Componente financeiro indisponível.';
            return;
        }
        await window.PlaneamentoFinanceiro.mostrarAutos(host, this.Estado.codigo);
    },
    async Metricas(data) {
        const f = window.AppFormatters,
            host = document.getElementById('lstMetricasProgress');
        const pct = (m) =>
            f.number(m.valor_proposto) > 0
                ? (f.number(m.valor_trabalhos) / f.number(m.valor_proposto)) * 100
                : 0;
        host.innerHTML = data.length
            ? data
                  .map(
                      (m) =>
                          `<div class="mb-3"><small>${f.escapeHtml(m.metrica)} — ${f.percentagem(
                              pct(m)
                          )}</small><div class="progress"><div class="progress-bar" style="width:${Math.max(
                              0,
                              Math.min(100, pct(m))
                          )}%"></div></div></div>`
                  )
                  .join('')
            : 'Sem métricas registadas.';
        if (!data.length) return;
        if (!window.Chart)
            await new Promise((resolve, reject) => {
                const s = document.createElement('script');
                s.src = '../../vendors/charts/chart.umd.min.js';
                s.onload = resolve;
                s.onerror = () => reject(new Error('Chart.js indisponível'));
                document.head.appendChild(s);
            });
        if (this.chart) this.chart.destroy();
        this.chart = new Chart(document.getElementById('lstMetricasGrafico'), {
            type: 'bar',
            data: {
                labels: data.map((m) => m.metrica),
                datasets: [
                    {
                        label: 'Proposto (€)',
                        data: data.map((m) => f.number(m.valor_proposto)),
                    },
                    {
                        label: 'Executado (€)',
                        data: data.map((m) => f.number(m.valor_trabalhos)),
                    },
                ],
            },
            options: {
                responsive: true,
                scales: {
                    y: { beginAtZero: true, ticks: { callback: (v) => f.currency(v) } },
                },
            },
        });
    },
    carregadas: new Set(),
    pendentes: new Set(),
    async carregar(acao) {
        if (this.carregadas.has(acao) || this.pendentes.has(acao)) return;
        const ids = {
            inicial: 'lstObraResults',
            trabalhos: 'lstMapaTrabalhos',
            situacao: 'lstMapaSituacao',
            metricas: 'lstMetricasProgress',
        };
        const host = document.getElementById(ids[acao]);
        if (!host) return;
        this.pendentes.add(acao);
        host.textContent = 'A carregar…';
        try {
            const data = await this.API.obter(acao);
            if (acao === 'inicial') {
                this.Resumo(data);
                this.carregarAutos();
            } else if (acao === 'metricas') await this.Metricas(data);
            else renderMapa(data, acao === 'situacao');
            this.carregadas.add(acao);
        } catch (e) {
            host.textContent = e.message + ' — ';
            const b = document.createElement('button');
            b.textContent = 'Tentar novamente';
            b.onclick = () => this.carregar(acao);
            host.appendChild(b);
        } finally {
            this.pendentes.delete(acao);
        }
    },
    init() {
        this.Estado.codigo = new URLSearchParams(location.search).get('codigoProcesso');
        if (!/^[1-9]\d*$/.test(this.Estado.codigo || '')) {
            document.getElementById('lstObraResults').textContent = 'Código de processo inválido.';
            return;
        }
        const abas = {
            '#resumo': 'inicial',
            '#trabalhos': 'trabalhos',
            '#situacao': 'situacao',
            '#metricas': 'metricas',
        };
        const botoes = [
            ...document.querySelectorAll('#tabMenu [data-target], #tabMenu [data-bs-target]'),
        ];
        botoes.forEach((botao) => {
            const destino =
                botao.getAttribute('data-target') || botao.getAttribute('data-bs-target');
            botao.removeAttribute('data-toggle');
            botao.removeAttribute('data-bs-toggle');
            botao.addEventListener('click', (event) => {
                event.preventDefault();
                const painel = document.getElementById(destino.slice(1));
                if (!painel) return;
                botoes.forEach((b) => {
                    b.classList.toggle('active', b === botao);
                    b.setAttribute('aria-selected', String(b === botao));
                });
                document.querySelectorAll('#tabContent > .tab-pane').forEach((p) => {
                    p.classList.toggle('active', p === painel);
                    p.classList.toggle('show', p === painel);
                });
                if (abas[destino]) this.carregar(abas[destino]);
            });
        });
        const pdf = document.querySelector('button[title="Gerar PDF"]');
        if (pdf) {
            pdf.type = 'button';
            const atualizarPDF = () => {
                const aba = document.querySelector('#tabContent > .tab-pane.active')?.id;

                const ativo = ['trabalhos', 'situacao'].includes(aba);

                // Ativar ou desativar o botão
                pdf.disabled = !ativo;

                // Alterar a cor do botão
                pdf.classList.toggle('btn-success', ativo);
                pdf.classList.toggle('btn-secondary', !ativo);
            };
            pdf.addEventListener('click', () => this.gerarPDF());
            botoes.forEach((b) => b.addEventListener('click', atualizarPDF));
            atualizarPDF();
        }
        this.carregar('inicial');
    },
};
function redirectHome() {
    location.href =
        '../processos/processoResults.html?codigoProcesso=' +
        encodeURIComponent(Obras.Estado.codigo);
}
document.addEventListener('DOMContentLoaded', () => Obras.init());
