/* Relatórios autónomos — dependências: AppFormatters, jsPDF e AutoTable. */
(() => {
    'use strict';
    /* Relatórios: reutiliza os subtotais calculados por renderMapa. */
    function exportarMapaPDF(mapa, dados) {
        const JsPDF = window.jspdf?.jsPDF;
        if (!JsPDF) throw new Error('Biblioteca jsPDF indisponível.');
        const doc = new JsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
        if (typeof doc.autoTable !== 'function') throw new Error('Plugin AutoTable indisponível.');
        const f = window.AppFormatters;
        const { rows, totalO, totalP, situacao } = mapa;
        const titulo = situacao ? 'Mapa de Situação' : 'Mapa de Trabalhos';
        const texto = (v) => String(v ?? '');
        const moeda = (v) => f.currency(v).replace(/\u00a0|\u202f/g, ' ');
        const qtd = (v) =>
            f
                .number(v)
                .toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 3 })
                .replace(/\u00a0|\u202f/g, ' ');
        const pct = (o, p) => (o ? f.percentagem((p / o) * 100) : '—');
        const head = situacao
            ? [
                  'Item',
                  'Designação',
                  'Un.',
                  'Qt. contratual',
                  'Qt. executada',
                  'Contratual',
                  'Executado',
                  'Por executar',
                  'Exec. %',
              ]
            : [
                  'Item',
                  'Designação',
                  'Un.',
                  'Quantidade',
                  'PU orçamento',
                  'PU proposta',
                  'Orçamento',
                  'Proposta',
                  'Desvio',
              ];
        const body = rows.map((r) => {
            const artigo = r.tipo === 'M';
            const valores = artigo || r.grupo;
            const comuns = [
                texto(r.item),
                texto(r.designacao),
                artigo ? texto(r.unidades) : '',
                artigo ? qtd(r.quantidade) : '',
            ];
            return situacao
                ? [
                      ...comuns,
                      artigo ? qtd(r.quantidade_executado) : '',
                      valores ? moeda(r.o) : '',
                      valores ? moeda(r.p) : '',
                      valores ? moeda(r.o - r.p) : '',
                      valores ? pct(r.o, r.p) : '',
                  ]
                : [
                      ...comuns,
                      artigo ? moeda(f.number(r.preco_unitario_orcamento)) : '',
                      artigo ? moeda(f.number(r.preco_unitario_empreiteiro)) : '',
                      valores ? moeda(r.o) : '',
                      valores ? moeda(r.p) : '',
                      valores ? moeda(r.p - r.o) : '',
                  ];
        });
        const foot = situacao
            ? [
                  '',
                  'Total geral',
                  '',
                  '',
                  '',
                  moeda(totalO),
                  moeda(totalP),
                  moeda(totalO - totalP),
                  pct(totalO, totalP),
              ]
            : [
                  '',
                  'Total geral',
                  '',
                  '',
                  '',
                  '',
                  moeda(totalO),
                  moeda(totalP),
                  moeda(totalP - totalO),
              ];
        const largura = doc.internal.pageSize.getWidth();
        const altura = doc.internal.pageSize.getHeight();
        const identificacao = `${texto(dados.proces_padm)} | Processo n.º ${texto(
            dados.proces_check
        )}`;
        doc.setFontSize(10);
        const nome = doc.splitTextToSize(texto(dados.proces_nome), largura - 24);
        const topo = 30 + nome.length * 4;
        // Capa: utiliza os mesmos dados da aba Resumo.
        const val = (v) => (v == null || !String(v).trim() ? '—' : String(v));
        const date = (v) =>
            !v || !String(v).trim() || String(v).startsWith('0000-00-00') ? '—' : f.date(v) || '—';
        const prazo =
            dados.proces_prz_exec == null || dados.proces_prz_exec === ''
                ? '—'
                : val(dados.proces_prz_exec) + ' dias';
        const azul = [71, 121, 165];
        const margem = 12,
            util = largura - 2 * margem;
        const kpis = [
            ['Estado da empreitada', val(dados.proces_estado_nome), date(dados.proces_data_estado)],
            ['Prazo contratual', prazo],
            ['Consignação', date(dados.proces_data_csgn)],
            ['Termo previsto', date(dados.proces_data_fim)],
            ['Receção Provisória', date(dados.proces_data_rp)],
            ['Receção Definitiva', date(dados.proces_data_rd)],
        ];
        const cabecalhoCapa = () => {
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(36, 73, 108);
            doc.setFontSize(11);
            doc.text('TAVIRAVERDE, E.M.', 12, 12);
            doc.setFontSize(16);
            doc.text(titulo.toUpperCase() + ' — I. ADMINISTRATIVA', 12, 21);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(10);
            doc.setTextColor(40);
            doc.text(nome, 12, 29);
        };
        cabecalhoCapa();
        const y = 33 + nome.length * 4,
            gap = 3,
            w = (util - 5 * gap) / 6;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        const linhas = kpis.map((k) => doc.splitTextToSize(k[1], w - 4));
        const h = Math.max(26, 17 + Math.max(...linhas.map((l) => l.length)) * 5);
        kpis.forEach(([label, valor, extra], i) => {
            const x = margem + i * (w + gap);
            doc.setDrawColor(210);
            doc.setFillColor(255);
            doc.rect(x, y, w, h, 'FD');
            doc.setFillColor(...azul);
            doc.rect(x, y, w, 1, 'F');
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(8);
            doc.setTextColor(70);
            doc.text(label, x + w / 2, y + 7, { align: 'center' });
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(12);
            doc.setTextColor(35);
            doc.text(linhas[i], x + w / 2, y + 14, { align: 'center' });
            if (extra && extra !== '—') {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(8);
                doc.text(extra, x + w / 2, y + h - 3, { align: 'center' });
            }
        });
        const secoes = [
            [
                'Identificação administrativa',
                [
                    ['Processo administrativo', val(dados.proces_padm)],
                    ['Código interno', val(dados.proces_check)],
                    ['Enquadramento', date(dados.proces_data_enquadramento)],
                    ['Aprovação', date(dados.proces_data_aprovacao)],
                    ['Descrição', val(dados.proces_obs)],
                ],
            ],
            [
                'Adjudicatário',
                [
                    ['Entidade', val(dados.ent_nome)],
                    ['Código', val(dados.ent_cod)],
                    ['NIF', val(dados.ent_nif)],
                    ['Alvará', val(dados.ent_alvara)],
                ],
            ],
        ];
        const capa = secoes.flatMap(([label, campos]) => [
            [
                {
                    content: label,
                    colSpan: 2,
                    styles: { fillColor: [36, 73, 108], textColor: 255, fontStyle: 'bold' },
                },
            ],
            ...campos,
        ]);
        doc.autoTable({
            body: capa,
            startY: y + h + 5,
            margin: { top: 33 + nome.length * 4, left: 12, right: 12, bottom: 15 },
            theme: 'plain',
            styles: { font: 'helvetica', fontSize: 9, cellPadding: 1.5, overflow: 'linebreak' },
            columnStyles: { 0: { cellWidth: 65, fontStyle: 'bold' }, 1: { cellWidth: 'auto' } },
            willDrawPage: cabecalhoCapa,
            rowPageBreak: 'avoid',
        });
        let t = doc.lastAutoTable.finalY + 6;
        if (t + 35 > altura - 15) {
            doc.addPage();
            cabecalhoCapa();
            t = 33 + nome.length * 4;
        }
        doc.setDrawColor(210);
        doc.rect(margem, t, util, 35);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(36, 73, 108);
        doc.text('Prazos contratuais', margem + 4, t + 6);
        const marcos = [kpis[2], ['Prazo de execução', prazo], ...kpis.slice(3)];
        const passo = util / 5,
            cy = t + 22;
        doc.setDrawColor(135, 149, 165);
        doc.setLineWidth(0.4);
        doc.line(margem + passo / 2, cy, margem + passo * 4.5, cy);
        marcos.forEach(([label, valor], i) => {
            const x = margem + passo * (i + 0.5);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.setTextColor(65);
            doc.text(label, x, t + 15, { align: 'center' });
            doc.setFillColor(...(valor === '—' ? [156, 163, 175] : azul));
            doc.circle(x, cy, 1.8, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(valor === '—' ? 120 : 35);
            doc.text(valor, x, t + 30, { align: 'center' });
        });
        doc.addPage();
        const grupos = rows.filter((r) => r.grupo);
        const resumoValores = (o, p) => [
            moeda(o),
            moeda(p),
            moeda(situacao ? o - p : p - o),
            o ? f.percentagem(((situacao ? p : p - o) / o) * 100) : '—',
        ];
        const cabecalhoMapa = (parte) => {
            doc.setTextColor(36, 73, 108);
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(15);
            doc.text(titulo + ' — ' + parte, 12, 12);
            doc.setTextColor(40);
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(9);
            doc.text(identificacao, 12, 19);
            doc.text(nome, 12, 25);
        };
        doc.autoTable({
            head: [
                [
                    'Item',
                    'Designação',
                    ...(situacao
                        ? ['Proposto', 'Executado', 'Por executar', 'Execução %']
                        : ['Orçamento', 'Proposta', 'Desvio €', 'Desvio %']),
                ],
            ],
            body: grupos.map((r) => [
                texto(r.item),
                texto(r.designacao),
                ...resumoValores(r.o, r.p),
            ]),
            foot: [['', 'Total geral', ...resumoValores(totalO, totalP)]],
            showFoot: 'lastPage',
            margin: { top: topo, left: 12, right: 12, bottom: 15 },
            styles: {
                font: 'helvetica',
                fontSize: 8,
                cellPadding: 1.6,
                overflow: 'linebreak',
                valign: 'middle',
            },
            headStyles: { fillColor: [36, 73, 108], textColor: 255, halign: 'center' },
            footStyles: { fillColor: [36, 73, 108], textColor: 255, fontStyle: 'bold' },
            columnStyles: {
                0: { cellWidth: 18 },
                1: { cellWidth: 'auto' },
                2: { cellWidth: 30, halign: 'right' },
                3: { cellWidth: 30, halign: 'right' },
                4: { cellWidth: 30, halign: 'right' },
                5: { cellWidth: 25, halign: 'right' },
            },
            rowPageBreak: 'avoid',
            didParseCell(h) {
                if (h.section !== 'body') return;
                const r = grupos[h.row.index];
                h.cell.styles.fontStyle = 'bold';
                h.cell.styles.fillColor = [
                    [215, 228, 240],
                    [230, 238, 245],
                    [242, 246, 250],
                ][Math.min(r.level, 2)];
                if (h.column.index === 1)
                    h.cell.styles.cellPadding = {
                        top: 1.6,
                        bottom: 1.6,
                        left: 1.6 + r.level * 2,
                        right: 1.6,
                    };
            },
            willDrawPage: () => cabecalhoMapa('II. Resumo do Mapa'),
        });
        doc.addPage();
        const colunas = { 0: { cellWidth: 18 }, 1: { cellWidth: 'auto' }, 2: { cellWidth: 10 } };
        for (let i = 3; i < 9; i++) colunas[i] = { halign: 'right', cellWidth: i === 8 ? 23 : 27 };
        doc.autoTable({
            head: [head],
            body,
            foot: [foot],
            showFoot: 'lastPage',
            margin: { top: topo, left: 12, right: 12, bottom: 15 },
            styles: {
                font: 'helvetica',
                fontSize: 7,
                cellPadding: 1.6,
                overflow: 'linebreak',
                valign: 'middle',
            },
            headStyles: { fillColor: [36, 73, 108], textColor: 255, halign: 'center' },
            footStyles: { fillColor: [36, 73, 108], textColor: 255, fontStyle: 'bold' },
            columnStyles: colunas,
            rowPageBreak: 'avoid',
            didParseCell(h) {
                if (h.section !== 'body') return;
                const r = rows[h.row.index];
                if (r.grupo) {
                    h.cell.styles.fontStyle = 'bold';
                    h.cell.styles.fillColor = [
                        [215, 228, 240],
                        [230, 238, 245],
                        [242, 246, 250],
                    ][Math.min(r.level, 2)];
                }
                if (h.column.index === 1)
                    h.cell.styles.cellPadding = {
                        top: 1.6,
                        bottom: 1.6,
                        left: 1.6 + r.level * 2,
                        right: 1.6,
                    };
            },
            willDrawPage() {
                doc.setTextColor(36, 73, 108);
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(15);
                doc.text(titulo + ' — III. Desenvolvimento do Mapa', 12, 12);
                doc.setTextColor(40);
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(9);
                doc.text(identificacao, 12, 19);
                doc.text(nome, 12, 25);
            },
        });
        const paginas = doc.getNumberOfPages();
        for (let i = 1; i <= paginas; i++) {
            doc.setPage(i);
            doc.setFontSize(8);
            doc.setTextColor(90);
            doc.text(new Date().toLocaleDateString('pt-PT'), 12, altura - 7);
            doc.text(`Página ${i} / ${paginas}`, largura - 12, altura - 7, { align: 'right' });
        }
        const codigo = texto(dados.proces_padm || dados.proces_check).replace(
            /[^a-zA-Z0-9_-]/g,
            '_'
        );
        return { doc, filename: `${situacao ? 'Mapa_Situacao' : 'Mapa_Trabalhos'}_${codigo}.pdf` };
    }

    // Pré-visualização local: o mesmo documento é usado para guardar.
    function mostrarPrevisualizacaoPDF({ doc, filename }) {
        const anterior = document.getElementById('obrasPDFPreview');
        if (anterior) anterior.close();
        const url = URL.createObjectURL(doc.output('blob'));
        const dialog = document.createElement('dialog');
        dialog.id = 'obrasPDFPreview';
        dialog.setAttribute('aria-label', 'Pré-visualização do relatório PDF');
        dialog.style.cssText =
            'width:96vw;height:94vh;max-width:none;max-height:none;padding:12px;border:1px solid #999;border-radius:6px;';
        dialog.innerHTML = `<div class="d-flex align-items-center mb-2" style="gap:8px"><strong class="flex-grow-1">Pré-visualização do relatório</strong><button type="button" class="btn btn-primary btn-sm" data-pdf-save>Guardar PDF</button><button type="button" class="btn btn-secondary btn-sm" data-pdf-close>Fechar</button></div><iframe title="Relatório PDF" style="width:100%;height:calc(100% - 48px);border:0"></iframe>`;
        dialog.querySelector('iframe').src = url;
        dialog.querySelector('[data-pdf-save]').onclick = () => doc.save(filename);
        dialog.querySelector('[data-pdf-close]').onclick = () => dialog.close();
        dialog.addEventListener(
            'close',
            () => {
                URL.revokeObjectURL(url);
                dialog.remove();
            },
            { once: true }
        );
        document.body.appendChild(dialog);
        try {
            dialog.showModal();
        } catch (e) {
            URL.revokeObjectURL(url);
            dialog.remove();
            throw e;
        }
    }

    window.ObrasTrabalhosRelatorios = Object.freeze({
        visualizar(mapa, dados) {
            mostrarPrevisualizacaoPDF(exportarMapaPDF(mapa, dados));
        },
    });
})();
