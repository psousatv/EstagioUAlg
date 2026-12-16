/* Relatório de consulta: utiliza os dados já apresentados, sem novas consultas. */
window.PlaneamentoFinanceiroRelatorio = (() => {
    const texto = el => (el?.innerText || '').trim();
    const linhas = el => [...el.querySelectorAll('.obras-autos-linha')].map(l => [texto(l.querySelector('span')), texto(l.querySelector('b'))]);
    function visualizar(host = document.querySelector('#financeiro'), imprimir=false) {
        if (!host?.querySelector('.pf-kpis') || !host.querySelector('.pf-meses table')) {
            alert('Aguarde pelo carregamento do planeamento financeiro.'); return;
        }
        if (!window.jspdf?.jsPDF) { alert('Biblioteca jsPDF indisponível.'); return; }
        const janela = window.open('', '_blank');
        if (!janela) { alert('Permita a abertura de novos separadores para visualizar o relatório.'); return; }
        try {
            const doc = new window.jspdf.jsPDF({orientation:'portrait',unit:'mm',format:'a4'});
            if (typeof doc.autoTable !== 'function') throw Error('Biblioteca AutoTable indisponível.');
            const codigo = new URLSearchParams(location.search).get('codigoProcesso') || '';
            const margem=12, largura=doc.internal.pageSize.getWidth()-2*margem, limite=doc.internal.pageSize.getHeight()-15;
            let y=14;
            const pagina = () => {doc.addPage(); y=14;};
            const espaco = h => {if(y+h>limite)pagina();};
            const titulo = t => {espaco(15);doc.setFont('helvetica','bold');doc.setFontSize(12);doc.setTextColor(36,73,108);doc.text(t,margem,y);y+=6;};
            const paragrafo = t => {if(!t)return;doc.setFont('helvetica','normal');doc.setFontSize(8);doc.setTextColor(65);const ls=doc.splitTextToSize(t,largura);espaco(ls.length*4+3);doc.text(ls,margem,y);y+=ls.length*4+3;};
            const tabela = (head,body,extra={}) => {doc.autoTable({startY:y,head:[head],body,margin:{left:margem,right:margem,top:14,bottom:15},styles:{fontSize:8,cellPadding:2,overflow:'linebreak'},headStyles:{fillColor:[36,73,108]},rowPageBreak:'avoid',...extra});y=doc.lastAutoTable.finalY+7;};
            titulo('Planeamento e execução financeira');
            paragrafo('Processo n.º '+codigo+' | '+texto(document.querySelector('#processoSelected')));
            paragrafo('Emitido em '+new Date().toLocaleDateString('pt-PT'));
            const kpis=[...host.querySelectorAll('.pf-kpi')];
            for(let i=0;i<kpis.length;i+=3){const grupo=kpis.slice(i,i+3);tabela(grupo.map(k=>texto(k.querySelector('span'))),[grupo.map(k=>texto(k.querySelector('b')))],{bodyStyles:{halign:'right',fontStyle:'bold'}});}
            paragrafo(texto(host.querySelector('.pf-kpis + p')));
            titulo('Planeamento financeiro acumulado');
            const sel=host.querySelector('.pf-versao');paragrafo('Versão apresentada: '+(sel?.selectedOptions[0]?.textContent || 'Original'));
            const canvas=host.querySelector('.pf-chart canvas');
            if(canvas?.width && canvas.height){const h=Math.min(75,largura*canvas.height/canvas.width);const w=Math.min(largura,h*canvas.width/canvas.height);espaco(h+6);doc.addImage(canvas.toDataURL('image/png'),'PNG',margem+(largura-w)/2,y,w,h);y+=h+6;}
            const tbl=host.querySelector('.pf-meses table');
            titulo('Planeamento mensal');
            tabela([...tbl.querySelectorAll('thead th')].map(texto),[...tbl.querySelectorAll('tbody tr')].map(tr=>[...tr.cells].map(texto)),{styles:{fontSize:8,cellPadding:2,halign:'right'},columnStyles:{0:{halign:'left'}}});
            paragrafo(texto(host.querySelector('.pf-meses > p')));paragrafo(texto(host.querySelector('.pf-meses + p')));
            const historico=[...host.querySelectorAll('.obras-autos-grid')].find(g=>!g.closest('.pf-autos'));
            function cartoes(cards, colunas=3){
                const w=(largura-(colunas-1)*4)/colunas;
                for(let i=0;i<cards.length;i+=colunas){
                    const grupo=cards.slice(i,i+colunas);
                    const layouts=grupo.map(card=>{
                        const blocos=[...card.children].map(el=>{
                            const linha=el.matches('.obras-autos-linha');
                            const titulo=el.matches('.obras-autos-titulo');
                            doc.setFontSize(8);doc.setFont('helvetica','normal');
                            if(linha){const k=doc.splitTextToSize(texto(el.querySelector('span')),w*.46-3);doc.setFont('helvetica','bold');const v=doc.splitTextToSize(texto(el.querySelector('b')),w*.54-3);return {k,v,h:Math.max(k.length,v.length)*3.6+2};}
                            doc.setFont('helvetica',titulo?'bold':'normal');const t=doc.splitTextToSize(texto(el),w-6);return {t,titulo,h:t.length*3.6+2};
                        });
                        return {blocos,h:8+blocos.reduce((t,b)=>t+b.h,0),cor:card.classList.contains('obras-autos-positivo')?[37,134,75]:card.classList.contains('obras-autos-negativo')?[196,60,60]:card.classList.contains('obras-autos-neutro')?[156,163,175]:[71,121,165]};
                    });
                    const h=Math.max(...layouts.map(l=>l.h));espaco(h+4);
                    layouts.forEach((l,j)=>{const x=margem+j*(w+4);doc.setDrawColor(205);doc.rect(x,y,w,h);doc.setDrawColor(...l.cor);doc.setLineWidth(.8);doc.line(x,y,x+w,y);doc.setLineWidth(.2);let z=y+6;doc.setFontSize(8);doc.setTextColor(35);
                        l.blocos.forEach(b=>{if(b.k){doc.setFont('helvetica','normal');doc.text(b.k,x+3,z);doc.setFont('helvetica','bold');doc.text(b.v,x+w-3,z,{align:'right'});}else{doc.setFont('helvetica',b.titulo?'bold':'normal');doc.text(b.t,x+w/2,z,{align:'center'});}z+=b.h;});
                    });y+=h+4;
                }
            }
            if(historico){espaco(65);titulo('Histórico de planeamento');cartoes([...historico.children],3);}
            titulo(texto(host.querySelector('.pf-autos')?.previousElementSibling)||'Execução financeira');
            const autos=host.querySelector('.pf-autos');if(autos){paragrafo(texto(autos.querySelector('p.text-danger')));cartoes([...autos.querySelectorAll('.obras-autos-grid > .card')]);const total=autos.querySelector('.obras-autos-total');if(total){titulo(texto(total.querySelector('.obras-autos-titulo')));tabela(['Indicador','Valor'],[...total.querySelectorAll('.obras-autos-total-grid > div')].map(e=>[texto(e.querySelector('span')),texto(e.querySelector('b'))]));}else paragrafo(texto(autos));[...autos.querySelectorAll('p:not(.text-danger)')].forEach(e=>paragrafo(texto(e)));}
            const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.setTextColor(100);doc.text(`Processo ${codigo} | ${i} / ${n}`,doc.internal.pageSize.getWidth()-margem,doc.internal.pageSize.getHeight()-8,{align:'right'});}
            const url=URL.createObjectURL(doc.output('blob'));
            janela.document.title='Pré-visualização — Financeiro';
            const body=janela.document.body;body.style.cssText='margin:0;display:flex;flex-direction:column;height:100vh;font:14px Arial';
            const barra=janela.document.createElement('div');barra.style.cssText='padding:10px;display:flex;gap:12px;align-items:center';barra.textContent='Relatório financeiro — Pré-visualização';
            const guardar=janela.document.createElement('button');guardar.textContent='Guardar PDF';guardar.onclick=()=>doc.save(`Financeiro_${codigo}.pdf`);barra.append(guardar);
            const fechar=janela.document.createElement('button');fechar.textContent='Fechar';fechar.onclick=()=>janela.close();barra.append(fechar);body.append(barra);
            const frame=janela.document.createElement('iframe');frame.title='Pré-visualização PDF';frame.src=url;frame.style.cssText='border:0;flex:1;width:100%';body.append(frame);const print=janela.document.createElement('button');print.textContent='Imprimir';print.onclick=()=>{try{frame.contentWindow.focus();frame.contentWindow.print();}catch(e){alert('Utilize o botão de impressão do visualizador PDF.');}};barra.insertBefore(print,fechar);if(imprimir)print.focus();janela.addEventListener('pagehide',()=>URL.revokeObjectURL(url),{once:true});
        } catch(e){janela.close();alert('Erro ao gerar relatório: '+e.message);}
    }
    return Object.freeze({visualizar});
})();
