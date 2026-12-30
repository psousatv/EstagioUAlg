'use strict';
(() => {
    const $id = (id) => document.getElementById(id);
    const anoAtual = new Date().getFullYear();
    let dados = [],
        pedido = 0,
        anoCarregado = null;
    const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    const moeda = (v) => formatCurrency(num(v));
    const especial = (p) => p.proced_regime === 'Setores Especiais';
    const soma = (a, k) => a.reduce((s, r) => s + num(r[k]), 0);
    const el = (tag, texto = '', classe = '') => {
        const e = document.createElement(tag);
        e.textContent = texto ?? '';
        e.className = classe;
        return e;
    };
    const cel = (tr, v, c = '') => tr.appendChild(el('td', v, c));
    const botao = (titulo, acao) => {
        const b = el('button', '', 'btn btn-outline-primary btn-sm');
        b.type = 'button';
        b.title = titulo;
        b.setAttribute('aria-label', titulo);
        b.append(el('i', '', 'fas fa-info-circle'));
        b.addEventListener('click', acao);
        return b;
    };
    const cor = (e) =>
        ({
            Publicado: 'danger',
            'Em Curso': 'success',
            Finalizado: 'success',
            Encerrada: 'success',
            'Em Preparação': 'warning',
        }[e] || 'info');
    function opcoes(id, valores, atual, todos = false) {
        const s = $id(id);
        s.replaceChildren();
        if (todos) s.append(new Option('Todos os estados', ''));
        valores.forEach((v) => s.append(new Option(v, v)));
        s.value = String(atual);
        if (s.selectedIndex < 0) s.selectedIndex = 0;
    }
    function mensagem(t, c = 'info') {
        $id('mensagem').replaceChildren();
        if (t) $id('mensagem').append(el('div', t, 'alert alert-' + c + ' py-2'));
    }
    function indicadores() {
        const p = soma(dados, 'valor_publicado');
        const c = soma(dados, 'total_adjudicado');
        const f = soma(dados, 'total_faturacao');

        const k = $id('kpis');
        k.replaceChildren();

        const percentagemComprometido =
            AppFormatters.percentagem(p ? (100 * c) / p : 0) + ' do publicado';

        const percentagemFaturado =
            AppFormatters.percentagem(c ? (100 * f) / c : 0) + ' do comprometido';

        const indicadores = [
            ['Publicado', p],
            ['Comprometido', c],
            ['Faturado', f],
            ['Saldo por comprometer', p - c],
        ];

        indicadores.forEach(([t, v]) => {
            const col = el('div', '', 'col-sm-6 col-xl-3 mb-3');
            const card = el('div', '', 'card shadow-sm h-100');
            const body = el('div', '', 'card-body py-2');

            // Título do indicador
            const titulo = el('small', t, 'text-muted');

            // Percentagem na mesma linha do título
            if (t === 'Comprometido') {
                titulo.append(el('span', ' — ' + percentagemComprometido, 'text-muted'));
            }

            if (t === 'Faturado') {
                titulo.append(el('span', ' — ' + percentagemFaturado, 'text-muted'));
            }

            // Valor financeiro
            body.append(titulo, el('h5', moeda(v), 'mb-0'));

            card.append(body);
            col.append(card);
            k.append(col);
        });
    }
    function render() {
        const q = $id('pesquisa').value.trim().toLocaleLowerCase('pt-PT'),
            estado = $id('estado').value;
        const lista = dados.filter(
            (r) =>
                (!estado || r.estado === estado) &&
                [r.linha_se, r.linha_orcamento, r.descritivo].some((v) =>
                    String(v ?? '')
                        .toLocaleLowerCase('pt-PT')
                        .includes(q)
                )
        );
        const tbody = $id('linhas');
        tbody.replaceChildren();
        lista.forEach((r) => {
            const tr = el('tr');
            const td = cel(tr, '');
            td.append(el('span', r.estado || '—', 'badge badge-' + cor(r.estado)));
            [r.linha_se, r.linha_orcamento, r.descritivo].forEach((v) => cel(tr, v));
            ['valor_publicado', 'total_adjudicado', 'total_faturacao'].forEach((k) =>
                cel(tr, moeda(r[k]), 'text-right text-nowrap')
            );
            cel(tr, '', 'text-center').append(botao('Processos associados', () => detalhes(r)));
            tbody.append(tr);
        });
        if (!lista.length) {
            const tr = el('tr');
            cel(tr, 'Sem linhas para apresentar.', 'text-center text-muted').colSpan = 8;
            tbody.append(tr);
        }
        const tr = el('tr');
        cel(tr, `Total da listagem (${lista.length})`).colSpan = 4;
        ['valor_publicado', 'total_adjudicado', 'total_faturacao'].forEach((k) =>
            cel(tr, moeda(soma(lista, k)), 'text-right text-nowrap')
        );
        cel(tr, '');
        $id('totais').replaceChildren(tr);
    }
    function detalhes(r) {
        $id('modalTitulo').textContent = 'Processos associados — SE ' + r.linha_se;
        const body = $id('processosBody');
        body.replaceChildren();
        r.processos.forEach((p) => {
            const tr = el('tr', '', '' + (!especial(p) ? 'table-light' : ''));
            [p.proces_contrato, p.proced_regime, p.proces_padm, p.proces_nome].forEach((v) =>
                cel(tr, v)
            );
            ['proces_val_max', 'proces_val_adjudicacoes', 'proces_val_faturacao'].forEach((k) =>
                cel(tr, moeda(p[k]), 'text-right text-nowrap')
            );
            cel(tr, '').append(
                botao('Abrir processo', () => {
                    location.href =
                        '../../producao/processos/processoResults.html?codigoProcesso=' +
                        encodeURIComponent(p.proces_check);
                })
            );
            body.append(tr);
        });
        if (!r.processos.length) {
            const tr = el('tr');
            cel(tr, 'Sem processos associados.').colSpan = 8;
            body.append(tr);
        }
        window.jQuery('#modalDetalhes').modal('show');
    }
    async function carregar() {
        const ano = $id('anoCorrente').value || anoAtual,
            seq = ++pedido;
        $id('exportar').disabled = true;
        $id('relatorioPDF').disabled = true;
        dados = [];
        anoCarregado = null;
        $id('kpis').replaceChildren();
        $id('publicacao').textContent = 'DAS — ' + ano;
        render();
        mensagem('A carregar...');
        try {
            const resp = await fetch(
                'dados/setoresEspeciais.php?anoCorrente=' + encodeURIComponent(ano),
                { cache: 'no-store' }
            );
            const d = await resp.json();
            if (seq !== pedido) return;
            if (!resp.ok || d.error) throw Error(d.error || 'Erro na consulta.');
            const anos = [...new Set([anoAtual, Number(ano), ...d.anos.map(Number)])]
                .filter(Number.isInteger)
                .sort((a, b) => b - a);
            opcoes('anoCorrente', anos, ano);
            const mapa = new Map();
            d.processos.forEach((p) => {
                const k = String(p.se_check);
                if (!mapa.has(k)) mapa.set(k, []);
                mapa.get(k).push(p);
            });
            dados = d.listagem.map((r) => {
                const processos = mapa.get(String(r.se_check)) || [],
                    elegiveis = processos.filter(especial);
                return {
                    ...r,
                    processos,
                    total_adjudicado: soma(elegiveis, 'proces_val_adjudicacoes'),
                    total_faturacao: soma(elegiveis, 'proces_val_faturacao'),
                };
            });
            anoCarregado = Number(ano);
            const datas = [...new Set(dados.map((r) => r.data_publicacao).filter(Boolean))];
            $id('publicacao').textContent =
                'DAS — ' +
                ano +
                (datas.length
                    ? ' | Publicação: ' +
                      datas
                          .map((v) => {
                              const m = String(v).match(/^(\d{4})-(\d{2})-(\d{2})/);
                              return m ? `${m[3]}-${m[2]}-${m[1]}` : v;
                          })
                          .join(', ')
                    : '');
            opcoes(
                'estado',
                [...new Set(dados.map((r) => r.estado).filter(Boolean))].sort(),
                '',
                true
            );
            indicadores();
            render();
            mensagem(dados.length ? '' : 'Sem dados para o ano selecionado.');
            $id('exportar').disabled = !dados.length;
            $id('relatorioPDF').disabled = !dados.length;
        } catch (e) {
            if (seq === pedido) mensagem(e.message, 'danger');
        }
    }
    function exportar() {
        if (!dados.length || anoCarregado === null) return;
        const wb = XLSX.utils.book_new();
        const resumo = dados.map((r) => ({
            SE: r.linha_se,
            Orçamento: r.linha_orcamento,
            Descritivo: r.descritivo,
            Estado: r.estado,
            Publicado: num(r.valor_publicado),
            Comprometido: r.total_adjudicado,
            Faturado: r.total_faturacao,
        }));
        const detalhe = dados.flatMap((r) =>
            r.processos.map((p) => ({
                SE: r.linha_se,
                PADM: p.proces_padm,
                Contrato: p.proces_contrato,
                Regime: p.proced_regime,
                Designação: p.proces_nome,
                'Integra totais': especial(p) ? 'Sim' : 'Não',
                Máximo: num(p.proces_val_max),
                Adjudicado: num(p.proces_val_adjudicacoes),
                Faturado: num(p.proces_val_faturacao),
            }))
        );
        for (const [nome, rows, cols] of [
            ['Resumo', resumo, [4, 5, 6]],
            ['Processos', detalhe, [6, 7, 8]],
        ]) {
            const ws = XLSX.utils.json_to_sheet(rows);
            rows.forEach((r, i) =>
                cols.forEach((c) => {
                    const cell = ws[XLSX.utils.encode_cell({ r: i + 1, c })];
                    if (cell) cell.z = '#,##0.00';
                })
            );
            XLSX.utils.book_append_sheet(wb, ws, nome);
        }
        XLSX.writeFile(wb, `SETORES_ESPECIAIS_${anoCarregado}.xlsx`);
    }
    // Relatório integral do ano selecionado, independente dos filtros.
    function gerarRelatorioPDF() {
        if (!dados.length || anoCarregado === null) return;
        try {
            const doc = new window.jspdf.jsPDF({
                orientation: 'portrait',
                unit: 'mm',
                format: 'a3',
            });
            const largura = doc.internal.pageSize.getWidth();
            const altura = doc.internal.pageSize.getHeight();
            const margem = 12;
            const p = soma(dados, 'valor_publicado');
            const c = soma(dados, 'total_adjudicado');
            const f = soma(dados, 'total_faturacao');
            const dinheiro = (v) => moeda(v).replace(/[\u00a0\u202f]/g, ' ');
            const resumo = [
                ['Publicado', p],
                ['Comprometido', c],
                ['Faturado', f],
                ['Saldo por comprometer', p - c],
            ];
            const titulo = 'Plano Anual de Obras, Investimentos e Aquisições';
            doc.setProperties({ title: 'Setores Especiais - ' + anoCarregado });
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(18);
            doc.text(titulo, margem, 19);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            const subtitulo = doc.splitTextToSize(
                $id('publicacao').textContent,
                largura - 2 * margem
            );
            doc.text(subtitulo, margem, 27);
            let y = 30 + subtitulo.length * 5;
            const w = (largura - 2 * margem - 9) / 4;
            resumo.forEach(([label, valor], i) => {
                const x = margem + i * (w + 3);
                doc.setFillColor(242, 245, 248);
                doc.roundedRect(x, y, w, 19, 1, 1, 'F');
                doc.setTextColor(85);
                doc.setFontSize(10);
                doc.text(label, x + 3, y + 6);
                doc.setTextColor(25);
                doc.setFontSize(13);
                doc.setFont('helvetica', 'bold');
                doc.text(dinheiro(valor), x + 3, y + 14);
                doc.setFont('helvetica', 'normal');
            });
            doc.setFontSize(10);
            doc.text(
                'Taxa de compromisso: ' +
                    (p
                        ? ((100 * c) / p).toLocaleString('pt-PT', {
                              maximumFractionDigits: 2,
                          }) + '%'
                        : '—'),
                margem,
                y + 25
            );
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(110, 110, 110);
            doc.text('Valores Líquidos de IVA', 14, y);
            doc.setTextColor(0, 0, 0);
            y += 6;
            doc.autoTable({
                startY: y + 30,
                margin: { top: 16, bottom: 18, left: margem, right: margem },
                head: [
                    [
                        'Estado',
                        'SE',
                        'Orçamento',
                        'Descritivo',
                        'Publicado',
                        'Comprometido',
                        'Faturado',
                    ],
                ],
                body: dados.map((r) => [
                    r.estado ?? '',
                    r.linha_se ?? '',
                    r.linha_orcamento ?? '',
                    r.descritivo ?? '',
                    dinheiro(r.valor_publicado),
                    dinheiro(r.total_adjudicado),
                    dinheiro(r.total_faturacao),
                ]),
                foot: [
                    [
                        { content: 'Total (' + dados.length + ' linhas)', colSpan: 4 },
                        dinheiro(p),
                        dinheiro(c),
                        dinheiro(f),
                    ],
                ],
                showHead: 'everyPage',
                showFoot: 'lastPage',
                rowPageBreak: 'avoid',
                theme: 'grid',
                styles: {
                    font: 'helvetica',
                    fontSize: 9,
                    cellPadding: 2,
                    overflow: 'linebreak',
                    valign: 'middle',
                },
                headStyles: { fillColor: [52, 58, 64], textColor: 255 },
                footStyles: {
                    fillColor: [232, 237, 241],
                    textColor: 30,
                    fontStyle: 'bold',
                },
                columnStyles: {
                    0: { cellWidth: 28 },
                    1: { cellWidth: 15 },
                    2: { cellWidth: 27 },
                    3: { cellWidth: 98 },
                    4: { cellWidth: 35, halign: 'right' },
                    5: { cellWidth: 35, halign: 'right' },
                    6: { cellWidth: 35, halign: 'right' },
                },
            });
            const paginas = doc.getNumberOfPages();
            for (let i = 1; i <= paginas; i++) {
                doc.setPage(i);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(9);
                doc.setTextColor(100);
                doc.text(
                    'Setores Especiais | ' +
                        anoCarregado +
                        ' | ' +
                        new Date().toLocaleDateString('pt-PT'),
                    margem,
                    altura - 8
                );
                doc.text('Página ' + i + ' / ' + paginas, largura - margem, altura - 8, {
                    align: 'right',
                });
            }
            const url = doc.output('bloburl');
            const janela = window.open(url, '_blank');
            if (!janela) {
                URL.revokeObjectURL(url);
                mensagem('Permita a abertura de janelas para visualizar o PDF.', 'warning');
            }
        } catch (e) {
            mensagem('Não foi possível gerar o PDF: ' + e.message, 'danger');
        }
    }
    document.addEventListener('DOMContentLoaded', () => {
        if (typeof formatCurrency !== 'function') {
            mensagem(
                'Formatador formatCurrency indisponível. Verifique global/js/formatadores.js.',
                'danger'
            );
            return;
        }
        opcoes('anoCorrente', [anoAtual], anoAtual);
        $id('anoCorrente').addEventListener('change', carregar);
        $id('atualizar').addEventListener('click', carregar);
        $id('pesquisa').addEventListener('input', render);
        $id('estado').addEventListener('change', render);
        $id('exportar').addEventListener('click', exportar);
        $id('relatorioPDF').addEventListener('click', gerarRelatorioPDF);
        carregar();
    });
})();

// Fecho explícito do modal de detalhes.
function fecharModalDetalhes() {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    window.jQuery('#modalDetalhes').modal('hide');
}
document.addEventListener('DOMContentLoaded', function () {
    document.getElementById('btnFecharModalX').addEventListener('click', fecharModalDetalhes);
    document.getElementById('btnFecharModal').addEventListener('click', fecharModalDetalhes);
});
