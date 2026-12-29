(() => {
  'use strict';
  const el=(tag,cls='',txt)=>{const n=document.createElement(tag);n.className=cls;if(txt!==undefined)n.textContent=txt;return n;};
  // Data ISO para comparação cronológica: não é um formatador de apresentação.
  const data=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')&&!v.startsWith('0000')?v:'';
  const tipo=r=>r.origem==='H'?(String(r.tipo)==='10'?'Proposta':'Adjudicação'):(r.tipo==='NC'?'Nota de crédito':'Fatura');
  const rotuloTipo=r=>r.origem==='H'?({'9':'Compra Presencial','10':'Proposta','14':'Adjudicação','15':'Outros Gastos','100':'Compra Protocolar'}[String(r.tipo)]||tipo(r)):tipo(r);
  const exigeProposta=r=>r.origem==='H'&&String(r.tipo)==='14';
  const temLigacao=r=>r.associacao_id!==null&&r.associacao_id!==undefined&&r.associacao_id!=='';
  const idLigacao=r=>Number.isSafeInteger(Number(r.associacao_id))&&Number(r.associacao_id)>0?String(Number(r.associacao_id)):'';
  const idDocumento=r=>String(Number(r.id));
  function reservasPropostas(rows){
    const reservas=new Map();
    for(const a of rows.filter(r=>tipo(r)==='Adjudicação'&&temLigacao(r))){
      const id=idLigacao(a);
      if(id)reservas.set(id,(reservas.get(id)||0)+1);
    }
    return reservas;
  }
  const soma=rs=>rs.reduce((s,r)=>s+(r.cent??0),0);
  const ref=v=>String(v??'').trim().toUpperCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const compact=v=>ref(v).replace(/[^A-Z0-9]/g,'');
  // Só abreviar o ano se estiver explicitamente separado no expediente.
  function expedientes(v){
    const t=ref(v), c=compact(t), out=new Set();
    if(c && !['NA','ND','0'].includes(c))out.add(c);
    const m=/^([A-Z]+)[.\s/-]+(\d+)[.\s/-]+(20\d{2})$/.exec(t);
    if(m)out.add(m[1]+m[2]+m[3].slice(-2));
    return out;
  }
  function documento(v){
    const t=ref(v);
    if(/^\d+$/.test(t))return t.replace(/^0+(?=\d)/,'');
    const m=/^(?:[A-Z]+[.\s/-]+)+(\d+)$/.exec(t);
    return m?m[1].replace(/^0+(?=\d)/,''):'';
  }
  const igualExp=(a,b)=>[...expedientes(a.expediente)].some(x=>expedientes(b.expediente).has(x));
  const igualDoc=(a,b)=>!!documento(a.documento)&&documento(a.documento)===documento(b.documento)&&documento(a.documento)!=='0';
  const positiva=r=>r.cent!==null&&r.cent>0;
  const chave=r=>r.origem+':'+r.id;
  function ordenar(rows,ordem){
    return [...rows].sort((a,b)=>{
      const x=data(a.data),y=data(b.data);
      return (!x?(y?1:0):!y?-1:ordem==='asc'?x.localeCompare(y):y.localeCompare(x))||a.origem.localeCompare(b.origem)||Number(a.id)-Number(b.id);
    });
  }
  const limiteAdjudicacao=a=>data(a.aprovacao)>data(a.data)?data(a.aprovacao):data(a.data);
  const creditoNegativo=r=>tipo(r)==='Nota de crédito'&&r.cent!==null&&r.cent<0;
  // Pesquisa exata de montantes com sinal: FTN/FTC positivas e NC negativas.
  // Se a pesquisa parar antes de provar unicidade, nenhuma associação é aceite.
  function pesquisarCombinacoes(candidatas,alvo,orcamento){
    const ordenadas=[...candidatas].sort((a,b)=>Math.abs(b.cent)-Math.abs(a.cent)||Number(a.id)-Number(b.id));
    const possiveis=new Set(),solucoes=[];
    if(!ordenadas.length)return {solucoes,possiveis,incompleta:false};
    if(ordenadas.length>60||!Number.isSafeInteger(ordenadas.reduce((s,f)=>s+Math.abs(f.cent),Math.abs(alvo))))
      return {solucoes,possiveis:new Set(ordenadas.map(chave)),incompleta:true};
    const minimo=Array(ordenadas.length+1).fill(0),maximo=Array(ordenadas.length+1).fill(0);
    for(let i=ordenadas.length-1;i>=0;i--){
      minimo[i]=minimo[i+1]+Math.min(0,ordenadas[i].cent);
      maximo[i]=maximo[i+1]+Math.max(0,ordenadas[i].cent);
    }
    let incompleta=false,visitas=0;
    const escolhidas=[];
    function procurar(i,falta){
      if(incompleta)return;
      if(++visitas>50000||--orcamento.restante<0){incompleta=true;return;}
      if(falta<minimo[i]||falta>maximo[i])return;
      // Com sinais mistos, continua mesmo após atingir o alvo: ainda pode
      // existir uma combinação adicional de soma zero, tornando-o ambíguo.
      if(falta===0&&(i===ordenadas.length||minimo[i]===0||maximo[i]===0)){
        const encontrados=[...escolhidas];
        solucoes.push(encontrados);
        encontrados.forEach(f=>possiveis.add(chave(f)));
        if(solucoes.length>=32)incompleta=true;
        return;
      }
      if(i>=ordenadas.length)return;
      const f=ordenadas[i];
      escolhidas.push(f);procurar(i+1,falta-f.cent);escolhidas.pop();
      procurar(i+1,falta);
    }
    procurar(0,alvo);
    return {solucoes,possiveis:incompleta?new Set(ordenadas.map(chave)):possiveis,incompleta};
  }

  function completarPorMontantes(ativos,faturas,usados,motivos){
    const livres=faturas.filter(f=>((tipo(f)==='Fatura'&&positiva(f))||creditoNegativo(f))&&
      Number.isSafeInteger(f.cent)&&data(f.data)&&!usados.has(chave(f))&&!motivos.has(chave(f)));
    const pesquisas=[],orcamento={restante:200000};
    // Todas as adjudicações são avaliadas antes de atribuir qualquer documento.
    for(const g of ativos){
      if(!data(g.a.data)||!Number.isSafeInteger(g.a.cent)||
         g.f.some(x=>x.r.cent===null||!Number.isSafeInteger(x.r.cent)||(tipo(x.r)==='Nota de crédito'&&x.r.cent>0)))continue;
      const alvo=g.a.cent-soma(g.f.map(x=>x.r));
      if(!Number.isSafeInteger(alvo)||alvo===0)continue;
      const cronologicas=livres.filter(f=>f.data>=limiteAdjudicacao(g.a));
      const negativos=cronologicas.reduce((s,f)=>s+Math.min(0,f.cent),0);
      const positivos=cronologicas.reduce((s,f)=>s+Math.max(0,f.cent),0);
      const candidatas=cronologicas.filter(f=>f.cent>0?f.cent<=alvo-negativos:f.cent>=alvo-positivos);
      if(!candidatas.length)continue;
      const p=pesquisarCombinacoes(candidatas,alvo,orcamento);
      pesquisas.push({g,...p});
    }
    const concorrencia=new Map();
    for(const p of pesquisas)for(const k of p.possiveis)concorrencia.set(k,(concorrencia.get(k)||0)+1);
    for(const p of pesquisas){
      if(!p.incompleta&&!p.solucoes.length)continue;
      const sol=p.solucoes[0]||[];
      const conflito=p.solucoes.length===1&&sol.some(f=>concorrencia.get(chave(f))>1);
      const descricao=p.incompleta?'Pesquisa de combinações limitada — por confirmar':
        p.solucoes.length>1?'Várias combinações de faturas/NC — por confirmar':
        conflito?'Combinação concorrente noutra adjudicação — por confirmar':'';
      if(descricao){
        p.g.fEstado=descricao;
        for(const k of p.possiveis)if(!motivos.has(k))motivos.set(k,descricao);
        continue;
      }
      const temNC=sol.some(creditoNegativo);
      const nivel=sol.length>1?'Combinação de '+sol.length+(temNC?' documentos (faturas/NC)':' faturas')+' — por confirmar':
        temNC?'NC com valor do saldo coincidente — por confirmar':
        sol[0].cent===p.g.a.cent&&sol[0].data===p.g.a.data?'Valor e data — por confirmar':
          'Valor do saldo coincidente — por confirmar';
      for(const f of sol){p.g.f.push({r:f,nivel});usados.add(chave(f));}
    }
  }

  // NC sem fatura correspondente registada: testar o valor absoluto da
  // adjudicação ou de uma fatura já sugerida. Não alterar o sinal da NC.
  function ligarCreditosIsolados(ativos,faturas,usados,motivos){
    const candidatos=new Map();
    for(const nc of faturas){
      if(!creditoNegativo(nc)||!Number.isSafeInteger(nc.cent)||!data(nc.data)||usados.has(chave(nc))||motivos.has(chave(nc)))continue;
      const gs=ativos.filter(g=>data(g.a.data)&&nc.data>=limiteAdjudicacao(g.a)&&
        (g.a.cent===-nc.cent||g.f.some(x=>tipo(x.r)==='Fatura'&&x.r.cent===-nc.cent&&data(x.r.data)&&x.r.data<=nc.data)));
      if(gs.length)candidatos.set(nc,gs);
    }
    for(const [nc,gs] of candidatos){
      if(gs.length!==1||[...candidatos.values()].filter(xs=>xs.includes(gs[0])).length!==1){
        motivos.set(chave(nc),'Nota de crédito com correspondência ambígua — por confirmar');continue;
      }
      const g=gs[0];
      g.f.push({r:nc,nivel:'NC por valor absoluto — por confirmar'});usados.add(chave(nc));
    }
  }

  // O registo confirmado no Access prevalece; apenas movimentos sem chave
  // entram no motor de sugestões. Reservas globais impedem reutilizar propostas.
  function associar(rows, fornecedorIdentificado=true, processoFornecedorUnico=false,reservas=reservasPropostas(rows)){
    const propostas=rows.filter(r=>tipo(r)==='Proposta');
    const adjud=rows.filter(r=>tipo(r)==='Adjudicação');
    const faturas=rows.filter(r=>r.origem==='F');
    const grupos=adjud.map(a=>({a,p:null,f:[],pEstado:'',fEstado:'',pObrigatoria:exigeProposta(a),pInvalida:false}));
    const usados=new Set(), motivos=new Map();
    const ativos=grupos.filter(g=>fornecedorIdentificado&&positiva(g.a));
    const pp=propostas.filter(positiva);
    const propostasPorId=new Map(propostas.map(p=>[idDocumento(p),p]));
    const movimentosPorId=new Map(grupos.map(g=>[idDocumento(g.a),g]));

    // Primeiro, chaves persistidas (mesmo quando há outros valores iguais).
    for(const g of grupos){
      if(!temLigacao(g.a))continue;
      const id=idLigacao(g.a),p=propostasPorId.get(id);
      if(!fornecedorIdentificado||!p||reservas.get(id)!==1){
        g.pInvalida=true;
        g.pEstado='Ligação registada inválida: H:'+String(g.a.associacao_id)+
          (!fornecedorIdentificado?' — fornecedor não identificado':!p?' — proposta não encontrada neste processo/fornecedor':' — proposta referenciada mais de uma vez');
        continue;
      }
      const inconsistente=!positiva(p)||!positiva(g.a)||p.cent!==g.a.cent;
      g.p={r:p,nivel:inconsistente?'Ligação registada — valor divergente':'Associação confirmada (Access)',confirmada:true,inconsistente};
      usados.add(chave(p));
    }
    for(const f of faturas){
      if(!temLigacao(f))continue;
      const g=movimentosPorId.get(idLigacao(f));
      if(!fornecedorIdentificado||!g){
        motivos.set(chave(f),'Ligação registada inválida: H:'+String(f.associacao_id)+
          (!fornecedorIdentificado?' — fornecedor não identificado':' — aquisição não encontrada neste processo/fornecedor'));
        continue;
      }
      const inconsistente=!positiva(g.a)||f.cent===null;
      g.f.push({r:f,nivel:inconsistente?'Ligação registada — valor a conferir':'Associação confirmada (Access)',confirmada:true,inconsistente});
      usados.add(chave(f));
    }

    // Compras presenciais (9/15/100) não precisam de proposta. Se houve associação manual
    // no Access, é apresentada acima, mas nunca a inferimos por valor.
    const candidatosP=ativos.filter(g=>g.pObrigatoria&&!temLigacao(g.a));
    function ligarPropostas(candidatos,nivel){
      const mapa=new Map(candidatosP.filter(g=>!g.p).map(g=>[g,candidatos(g).filter(p=>!usados.has(chave(p))&&!reservas.has(idDocumento(p)))]));
      for(const [g,ps] of mapa){
        if(ps.length!==1)continue;
        const p=ps[0];
        if([...mapa.values()].filter(xs=>xs.includes(p)).length!==1)continue;
        g.p={r:p,nivel};usados.add(chave(p));
      }
    }
    ligarPropostas(g=>pp.filter(p=>p.cent===g.a.cent&&igualExp(p,g.a)),'Referência e valor coincidentes — por confirmar');
    ligarPropostas(g=>pp.filter(p=>p.cent===g.a.cent),'Valor único — por confirmar');
    for(const g of grupos){
      if(g.p||g.pInvalida)continue;
      if(!g.pObrigatoria)g.pEstado='Não aplicável — compra presencial';
      else if(!fornecedorIdentificado||!positiva(g.a))g.pEstado='Por avaliar — fornecedor/valor';
      else if(pp.some(p=>p.cent===g.a.cent))g.pEstado='Ambígua / proposta já candidata';
      else g.pEstado='Sem proposta de igual valor';
    }

    // Referências documentais apenas para documentos sem chave persistida.
    for(const f of faturas){
      if(temLigacao(f))continue;
      if(!fornecedorIdentificado){motivos.set(chave(f),'Fornecedor não identificado');continue;}
      const ex=ativos.filter(g=>igualExp(g.a,f)), dn=ativos.filter(g=>igualDoc(g.a,f));
      const inter=ex.filter(g=>dn.includes(g));
      const candidatos=ex.length&&dn.length?inter:ex.length?ex:dn;
      if(candidatos.length===1){
        const g=candidatos[0];
        const nivel=ex.length&&dn.length?'Expediente e documento coincidentes — por confirmar':ex.length?'Expediente coincidente — por confirmar':'N.º documento coincidente — por confirmar';
        g.f.push({r:f,nivel});usados.add(chave(f));
      }else if(ex.length||dn.length){
        motivos.set(chave(f),candidatos.length?'Referências ambíguas':'Referências contraditórias');
      }
    }
    // Depois das referências documentais, completar montantes individuais ou
    // combinações de faturas ainda não associadas, sem reutilizar documentos.
    const faturacaoGlobal=processoFornecedorUnico&&fornecedorIdentificado&&adjud.length===1&&ativos.length===1;
    if(faturacaoGlobal){
      // Um único fornecedor e uma única adjudicação: não esperar pelo fecho
      // financeiro. Mostrar todos os documentos do processo nesse contrato.
      const g=ativos[0];
      for(const f of faturas){
        if(!temLigacao(f)&&!usados.has(chave(f))){
          g.f.push({r:f,nivel:'Fornecedor e adjudicação únicos — por confirmar'});
          usados.add(chave(f));
        }
      }
      for(const x of g.f){
        if(data(x.r.data)&&limiteAdjudicacao(g.a)&&x.r.data<limiteAdjudicacao(g.a))
          x.nivel+=' · Data anterior à aquisição — por confirmar';
      }
    }else{
      completarPorMontantes(ativos,faturas,usados,motivos);
      ligarCreditosIsolados(ativos,faturas,usados,motivos);
    }
    for(const g of grupos){
      for(const x of g.f){
        if(x.confirmada&&data(x.r.data)&&limiteAdjudicacao(g.a)&&x.r.data<limiteAdjudicacao(g.a)&&!x.nivel.includes('Data anterior'))
          x.nivel+=' · Data anterior à aquisição — por confirmar';
      }
      if(!g.fEstado&&!g.f.some(x=>tipo(x.r)==='Fatura')){
        g.fEstado=!fornecedorIdentificado||!positiva(g.a)?'Por avaliar — fornecedor/valor':
          faturas.some(f=>!usados.has(chave(f)))?'Sem fatura associada — por conferir':'Sem fatura candidata';
      }
      g.saldo=g.a.cent===null||g.f.some(x=>x.r.cent===null)?null:g.a.cent-soma(g.f.map(x=>x.r));
    }
    const livres=[...propostas,...faturas].filter(r=>!usados.has(chave(r))).map(r=>({r,motivo:motivos.get(chave(r))||
      (!fornecedorIdentificado?'Fornecedor não identificado':tipo(r)==='Proposta'?(reservas.has(idDocumento(r))?'Proposta reservada por ligação registada inválida':adjud.some(a=>exigeProposta(a)&&a.cent===r.cent)?'Proposta não atribuída / ambígua':'Sem adjudicação de igual valor'):'Sem correspondência identificada')}));
    const avisos=grupos.some(g=>prioridade(g)!==2)||livres.length>0;
    return {grupos,livres,avisos,faturacaoGlobal};
  }
  function analisar(rows,assoc=null){
    const p=rows.filter(r=>tipo(r)==='Proposta'), a=rows.filter(r=>tipo(r)==='Adjudicação'), f=rows.filter(r=>tipo(r)==='Fatura'), nc=rows.filter(r=>tipo(r)==='Nota de crédito');
    const soma=rs=>rs.reduce((s,r)=>s+(r.cent??0),0), vp=soma(p), va=soma(a), vf=soma(f)+soma(nc);
    const avisos=[];
    if(assoc){
      const falta=assoc.grupos.filter(g=>g.pObrigatoria&&!g.p&&!g.pInvalida&&g.pEstado.startsWith('Sem proposta')).length;
      const ambiguo=assoc.grupos.filter(g=>g.pObrigatoria&&!g.p&&g.pEstado.startsWith('Ambígua')).length;
      const invalidas=assoc.grupos.filter(g=>g.pInvalida||g.p?.inconsistente).length+
        assoc.livres.filter(x=>x.motivo.startsWith('Ligação registada inválida')).length;
      if(falta)avisos.push(falta+' adjudicação(ões) sem proposta de igual valor');
      if(ambiguo)avisos.push(ambiguo+' adjudicação(ões) com proposta ambígua');
      if(invalidas)avisos.push(invalidas+' ligação(ões) registada(s) a verificar');
    }
    if(a.length&&!f.length)avisos.push('Sem faturas');
    if(f.length&&!a.length)avisos.push('Faturas sem aquisição registada');
    if(a.length&&f.length&&f.length<a.filter(r=>r.cent>0).length)avisos.push('Menos faturas do que aquisições positivas');
    if(va!==vf)avisos.push(va>vf?'Saldo por faturar':'Faturação excedente');
    if(rows.some(r=>r.cent===null||!data(r.data)||!Number.isFinite(Number(r.fornecedor))||Number(r.fornecedor)<=0))avisos.push('Dados incompletos');
    if([...p,...a].some(r=>r.cent!==null&&r.cent<=0))avisos.push('Movimentos nulos/negativos: verificar correções');
    if(nc.some(r=>r.cent>0))avisos.push('NC positiva: confirmar convenção de sinal');
    return {p:p.length,a:a.length,f:f.length,nc:nc.length,vp,va,vf,avisos};
  }
  const classesConferencia=[
    {label:'Inconsistências / pendências',cor:'danger'},
    {label:'Por confirmar',cor:'warning'},
    {label:'Sem divergências detetadas',cor:'success'}
  ];
  // O saldo documental de faturação não comprova pagamento.
  // Exige ligações persistidas, pelo menos uma fatura positiva e sinal válido.
  function faturacaoSaldada(x){
    return positiva(x.a)&&Number.isSafeInteger(x.a.cent)&&x.saldo===0&&
      x.f.some(y=>tipo(y.r)==='Fatura'&&positiva(y.r))&&
      x.f.every(y=>y.confirmada&&!y.inconsistente&&Number.isSafeInteger(y.r.cent)&&
        (tipo(y.r)==='Fatura'?positiva(y.r):creditoNegativo(y.r)));
  }
  function estadoFaturacao(x){
    const nome=String(x.a.tipo)==='14'?'Adjudicação':'Compra';
    if(faturacaoSaldada(x))return nome+' Saldada';
    if(!positiva(x.a)||!Number.isSafeInteger(x.a.cent)||x.saldo===null||
        x.f.some(y=>y.inconsistente||!Number.isSafeInteger(y.r.cent)||
          (tipo(y.r)==='Fatura'?!positiva(y.r):!creditoNegativo(y.r))))
      return 'Conferir faturação';
    if(x.f.some(y=>!y.confirmada))return 'Saldo por confirmar';
    if(x.saldo<0)return 'Faturação excedente';
    return nome+' por saldar';
  }
  function prioridade(x){
    const docs=[x.a,...(x.p?[x.p.r]:[]),...x.f.map(f=>f.r)];
    if(!positiva(x.a)||x.saldo===null||x.saldo!==0||x.pInvalida||x.p?.inconsistente||x.f.some(f=>f.inconsistente)||
       x.pEstado.startsWith('Sem proposta')||!x.f.some(f=>tipo(f.r)==='Fatura')||
       docs.some(r=>r.cent===null||!data(r.data)||(tipo(r)==='Nota de crédito'&&r.cent>0))||x.f.some(y=>y.nivel.includes('Data anterior')))return 0;
    if((x.pObrigatoria&&!x.p)||(x.p&&!x.p.confirmada)||!x.f.some(f=>tipo(f.r)==='Fatura')||
       x.f.some(f=>!f.confirmada||f.nivel.includes('confirmar')))return 1;
    return 2;
  }
  // O agrupamento exterior é estritamente financeiro: um saldo zero não
  // significa que todas as associações documentais tenham sido validadas.
  const classesFornecedor=[
    {label:'Fornecedores com saldo',cor:'danger'},
    {label:'Fornecedores sem saldo',cor:'secondary'}
  ];
  const prioridadeFornecedor=g=>g.s.va!==g.s.vf?0:1;
  function render(host,raw,codigo,processo=null){
    // Identificação já disponibilizada pelo carregamento do processo.
    // Não consultar o DOM do cabeçalho nem duplicar pedidos à base de dados.
    const dadosProcesso=processo&&(
      processo.proces_check==null||String(processo.proces_check)===String(codigo))?processo:{};
    const referenciaProcesso=String(dadosProcesso.proces_padm??'').trim();
    const nomeProcesso=String(dadosProcesso.proces_nome??'').trim();
    const tituloProcesso=[referenciaProcesso,nomeProcesso].filter(Boolean).join(' - ');
    const formatadores=window.AppFormatters;
    if(!formatadores||['number','currency','date','expediente'].some(k=>typeof formatadores[k]!=='function')){
      throw new Error('Formatadores globais indisponíveis. Verifique global/js/formatadores.js.');
    }
    const grupos=new Map();for(const r of raw){r.cent=r.valor==null||!Number.isFinite(Number(r.valor))?null:Math.round(formatadores.number(r.valor)*100);const k=r.fornecedor==null||!Number.isFinite(Number(r.fornecedor))||Number(r.fornecedor)<=0?'?':String(r.fornecedor);if(!grupos.has(k))grupos.set(k,{k,nome:r.nome|| (k==='?'?'Fornecedor não identificado':'Fornecedor '+k),rows:[]});grupos.get(k).rows.push(r);}
    const gs=[...grupos.values()].sort((a,b)=>a.nome.localeCompare(b.nome,'pt'));const reservas=reservasPropostas(raw);gs.forEach(g=>{g.assoc=associar(g.rows,g.k!=='?',gs.length===1&&g.k!=='?',reservas);g.s=analisar(g.rows,g.assoc);});
    host.replaceChildren(el('h5','bg-primary text-white p-3 rounded','Conferência de lançamentos'));
    const total=analisar(raw), cards=el('div','row mb-3');for(const [label,v] of [['Propostas',`${total.p} · ${formatadores.currency(total.vp/100)}`],['Adjudicações / compras',`${total.a} · ${formatadores.currency(total.va/100)}`],['Faturação líquida',formatadores.currency(total.vf/100)],['Saldo',formatadores.currency((total.va-total.vf)/100)]]){const c=el('div','col-md-3 mb-2'),b=el('div','border rounded p-2');b.append(el('small','text-muted',label),el('div','font-weight-bold'+(label==='Saldo'?(total.va!==total.vf?' text-danger':' text-success'):''),v));c.append(b);cards.append(c);}host.append(cards,el('p','small text-muted','Associações registadas no Access têm prioridade. Na faturação, "Por associar" identifica sugestões sem chave; ligações válidas não repetem notas. Compras Presenciais (9/15/100) dispensam proposta. Totais incluem todo o processo; NC somadas com o sinal registado. Fornecedores com saldo primeiro; no detalhe, prioridade às inconsistências/pendências e ordem por data dentro de cada grupo. Os filtros mostram o conjunto completo quando algum documento corresponde.'));
    const bar=el('div','form-row align-items-end mb-3');
    function campo(label,tag){const w=el('label','col-md mb-2 small',label),n=el(tag,'form-control form-control-sm');w.append(n);bar.append(w);return n;}
    const fornecedor=campo('Fornecedor','select'), movimento=campo('Movimento','select'), inicio=campo('Desde','input'), fim=campo('Até','input'), ordem=campo('Ordenação','select');inicio.type=fim.type='date';
    const opt=(s,v,t)=>{const o=el('option','',t);o.value=v;s.append(o);};opt(fornecedor,'','Todos');gs.forEach(g=>opt(fornecedor,g.k,g.nome));['Todos','Proposta','Adjudicação','Fatura','Nota de crédito'].forEach(v=>opt(movimento,v,v==='Adjudicação'?'Adjudicação / compra':v));opt(ordem,'desc','Mais recentes');opt(ordem,'asc','Mais antigos');
    const check=el('input');check.type='checkbox';const lab=el('label','col-md mb-2 small');lab.append(check,document.createTextNode(' Apenas fornecedores com saldo'));bar.append(lab);
    const pdf=el('button','btn btn-sm btn-outline-danger mb-2','Ver PDF');
    pdf.type='button';pdf.title='Pré-visualizar relatório PDF';bar.append(pdf);host.append(bar);
    const avisoPDF=el('div','small text-muted mb-2');avisoPDF.hidden=true;avisoPDF.setAttribute('role','status');host.append(avisoPDF);
    const lista=el('div');host.append(lista);let exportar=[];
    const estadoAberto=new Map();
    function atualizar(){lista.replaceChildren();exportar=[];pdf.disabled=true;avisoPDF.replaceChildren();avisoPDF.hidden=true;let ultimoGrupo=-1;
      if(inicio.value&&fim.value&&inicio.value>fim.value){lista.append(el('p','text-danger','Período inválido.'));return;}
      const passa=r=>(movimento.value==='Todos'||tipo(r)===movimento.value)&&(!inicio.value||data(r.data)&&r.data>=inicio.value)&&(!fim.value||data(r.data)&&r.data<=fim.value);
      function indicador(txt){
        const neutro=txt.startsWith('Não aplicável');
        const forte=['Adjudicação Saldada','Compra Saldada'].includes(txt)||txt.startsWith('Associação confirmada (');
        const falta=txt.startsWith('Sem proposta')||txt.startsWith('Sem fatura candidata')||txt.startsWith('Ligação registada inválida')||txt.startsWith('Ligação registada —')||['Faturação excedente','Conferir faturação','Adjudicação por saldar','Compra por saldar'].includes(txt);
        return el('span','badge badge-'+(neutro?'secondary':forte?'success':falta?'danger':'warning')+' text-wrap font-weight-bold',txt);
      }
      function camposDocumento(r){
        const original=String(r.expediente??'').trim();
        return {
          // A função global espera um único carácter seguido de algarismos.
          // Referências já normalizadas ou com prefixo ED/SD/ECF mantêm-se.
          expediente:/^(?:[A-Za-z0-9]\.\d+\.\d+|[A-Za-z]\d{3,})$/.test(original)?formatadores.expediente(original):original||'—',
          emissao:formatadores.date(data(r.data))||'—',
          aprovacao:formatadores.date(data(r.aprovacao)),
          valor:r.cent===null?'—':formatadores.currency(r.cent/100),
          documento:rotuloTipo(r)+' ('+r.tipo+') · '+(r.documento||'—')
        };
      }
      // Referência real da aquisição a que a chave aponta, sem mostrar "Access".
      // Mantém a indicação de divergência quando a ligação não é consistente.
      function confirmacaoDaAquisicao(a){
        const c=camposDocumento(a);
        const numero=String(a.documento??'').trim();
        const refs=[c.expediente==='—'?'':c.expediente,numero].filter(Boolean).join(' - ');
        return 'Associação confirmada ('+(refs||chave(a))+')';
      }
      function notaProposta(x){
        return x.p.confirmada&&!x.p.inconsistente?confirmacaoDaAquisicao(x.a):x.p.nivel;
      }
      function docLinha(r,nivel,detalhe){
        const c=camposDocumento(r),b=el('div','mb-0');
        const linha=el('div','d-flex flex-wrap justify-content-between align-items-baseline');
        linha.append(el('span','font-weight-bold text-break mr-2',c.expediente),
          el('span','font-weight-bold text-nowrap'+(creditoNegativo(r)?' text-danger':''),c.valor));
        b.append(linha,el('div','text-muted',c.emissao+(c.aprovacao?' · Aprov. '+c.aprovacao:'')+' · '+chave(r)),
          el('div','text-muted text-break',c.documento));
        if(nivel){
          const badge=indicador(nivel);
          if(detalhe)badge.title=detalhe;
          b.append(badge);
        }else if(detalhe){b.title=detalhe;}
        return b;
      }
      function docPDF(r,nivel){
        const c=camposDocumento(r);
        return [c.emissao+(c.aprovacao?' | Aprov. '+c.aprovacao:''),c.expediente,c.documento,c.valor,chave(r),nivel].filter(Boolean).join('\n');
      }
      // Não repetir notas de confiança nas faturas com ligação válida.
      // Uma proposta confirmada não confirma a chave da fatura.
      // Alertas reais (valor, data, sinal) mantêm-se, mesmo com chave registada.
      function notaFatura(x){
        if(x.inconsistente)return x.nivel;
        if(x.r.cent===null)return 'Valor incompleto — por conferir';
        if(tipo(x.r)==='Nota de crédito'&&x.r.cent>0)return 'NC positiva — por conferir';
        if(x.nivel.includes('Data anterior'))return x.confirmada?'Data anterior à aquisição — por conferir':'Por associar · data anterior à aquisição';
        return x.confirmada?'':'Por associar';
      }
      for(const g of [...gs].sort((a,b)=>prioridadeFornecedor(a)-prioridadeFornecedor(b)||a.nome.localeCompare(b.nome,'pt'))){
        if((fornecedor.value&&fornecedor.value!==g.k)||(check.checked&&g.s.va===g.s.vf))continue;
        const selecionados=g.assoc.grupos.filter(x=>[x.a,...(x.p?[x.p.r]:[]),...x.f.map(f=>f.r)].some(passa));
        const porA=new Map(selecionados.map(x=>[x.a,x]));
        const conjuntos=ordenar([...porA.keys()],ordem.value).map(a=>porA.get(a)).sort((a,b)=>prioridade(a)-prioridade(b));
        const porLivre=new Map(g.assoc.livres.filter(x=>passa(x.r)).map(x=>[x.r,x]));
        const livres=ordenar([...porLivre.keys()],ordem.value).map(r=>porLivre.get(r));
        if(!conjuntos.length&&!livres.length)continue;
        const nivel=prioridadeFornecedor(g),classe=classesFornecedor[nivel];
        if(nivel!==ultimoGrupo){
          lista.append(el('div','small font-weight-bold text-'+classe.cor+' border-bottom mt-2 mb-1 pb-1',classe.label));
          ultimoGrupo=nivel;
        }
        const s=g.s,d=el('details','border rounded mb-1');
        const summary=el('summary','bg-light px-2 py-1 text-dark clearfix');
        const titulo=el('span','font-weight-bold text-break mr-2',g.nome);
        titulo.title='Fornecedor '+g.k;
        const bal=el('span','small font-weight-bold text-nowrap ml-2 float-right text-'+(s.va===s.vf?'muted':'danger'),'Saldo '+formatadores.currency((s.va-s.vf)/100));
        summary.append(titulo,bal);d.append(summary);
        d.open=!!fornecedor.value||(estadoAberto.has(g.k)?estadoAberto.get(g.k):gs.length===1);
        d.addEventListener('toggle',()=>estadoAberto.set(g.k,d.open));
        const conteudo=el('div','p-2'),kpis=el('div','row no-gutters mb-1');
        const kpiDados=[['Propostas',formatadores.currency(s.vp/100),s.p+' documento(s)'],['Adjudicado / comprado',formatadores.currency(s.va/100),s.a+' documento(s)'],['Faturado',formatadores.currency(s.vf/100),s.f+' fatura(s) · '+s.nc+' NC'],['Saldo',formatadores.currency((s.va-s.vf)/100),'Global do fornecedor']];
        kpiDados.forEach(([label,v,sub],i)=>{const c=el('div','col-6 col-lg-3 pr-1 pb-1'),b=el('div','border rounded px-2 py-1 h-100');b.append(el('small','text-muted',label),el('div','font-weight-bold '+(i===3?(s.va===s.vf?'text-success':'text-danger'):''),v),el('small','text-muted',sub));c.append(b);kpis.append(c);});conteudo.append(kpis);
        const temSaldoFornecedor=s.va!==s.vf;
        const info=kpiDados.filter((_,i)=>!temSaldoFornecedor||i!==3).map(x=>x[0]+' '+x[1]).join(' | ')+' | NC: '+s.nc;
        const saldoFornecedor=temSaldoFornecedor?'Saldo '+formatadores.currency((s.va-s.vf)/100):'';
        const avisos=[...s.avisos];if(g.assoc.faturacaoGlobal&&g.assoc.grupos.some(x=>x.f.some(y=>!y.confirmada)))avisos.unshift('Fornecedor e aquisição únicos: documentos sem chave são sugeridos nesta aquisição, mesmo em execução parcial.');if(g.assoc.avisos)avisos.push('Existem pendências, divergências ou associações por confirmar.');
        conteudo.append(el('div','small mb-1 '+(avisos.length?'text-warning':'text-muted'),avisos.join(' · ')||'Sem divergências globais detetadas nas associações apresentadas.'));
        const cols=['Proposta','Adjudicação / Compra','Faturação'],out=[]; let ultimoNivel=-1;
        if(conjuntos.length){
          const wrap=el('div','table-responsive'),t=el('table','table table-bordered table-sm small mb-1'),head=t.createTHead().insertRow();
          cols.forEach((v,i)=>{const h=el('th','text-white w-25 '+['bg-secondary','bg-primary','bg-success'][i],v);h.scope='col';if(i===2)h.classList.remove('w-25');head.append(h);});
          const body=t.createTBody();
          for(const x of conjuntos){
            const nivelLinha=prioridade(x), grupoLinha=classesConferencia[nivelLinha];
            if(ultimoNivel!==nivelLinha){
              const linha=body.insertRow(),cel=el('th','bg-light text-'+grupoLinha.cor+' py-1 px-2',grupoLinha.label+' ('+conjuntos.filter(v=>prioridade(v)===nivelLinha).length+')');
              cel.colSpan=3;cel.scope='row';linha.append(cel);ultimoNivel=nivelLinha;
              out.push({grupo:grupoLinha.label,cor:grupoLinha.cor,linhas:[]});
            }
            const tr=body.insertRow(),p=el('td','align-top px-2 py-1'),a=el('td','align-top px-2 py-1'),f=el('td','align-top px-2 py-1');
            const estado=estadoFaturacao(x);
            p.append(x.p?docLinha(x.p.r,notaProposta(x)):indicador(x.pEstado));
            a.append(docLinha(x.a,estado,
              faturacaoSaldada(x)?'Faturação líquida confirmada igual ao valor da aquisição. Não comprova pagamento.':estado==='Saldo por confirmar'?'Existem documentos sugeridos ainda sem associação registada.':''));

            const fs=ordenar(x.f.map(y=>y.r),ordem.value),porF=new Map(x.f.map(y=>[y.r,y]));
            for(const [i,r] of fs.entries()){
              if(i)f.append(el('hr','my-1'));
              const y=porF.get(r);
              f.append(docLinha(r,notaFatura(y),y.confirmada&&!y.inconsistente&&!notaFatura(y)?confirmacaoDaAquisicao(x.a):y.nivel));
            }
            if(x.fEstado)f.append(indicador(x.fEstado));
            // O montante de uma única fatura já é visível; o líquido só
            // acrescenta informação quando existem vários documentos.
            const liquidoTxt=fs.length>1?'Faturação líquida: '+(fs.some(r=>r.cent===null)?'indeterminada':formatadores.currency(soma(fs)/100)):'';
            const todasConfirmadas=x.f.length>0&&x.f.every(y=>y.confirmada&&!y.inconsistente);
            const saldoTxt=(todasConfirmadas?'Saldo: ':'Saldo indicativo: ')+(x.saldo===null?'indeterminado':formatadores.currency(x.saldo/100));
            if(liquidoTxt)f.append(el('div','font-weight-bold mt-1',liquidoTxt));
            f.append(el('div','border-top pt-1 mt-1 font-weight-bold '+(x.saldo===null?'text-muted':x.saldo===0?'text-success':'text-danger'),saldoTxt));
            tr.append(p,a,f);
            out[out.length-1].linhas.push([x.p?docPDF(x.p.r,notaProposta(x)):x.pEstado,docPDF(x.a,estado),[...fs.map(r=>docPDF(r,notaFatura(porF.get(r)))),x.fEstado,liquidoTxt,saldoTxt].filter(Boolean).join('\n\n')]);
          }
          wrap.append(t);conteudo.append(wrap);
        }
        const livresPDF=[];
        if(livres.length){
          conteudo.append(el('h6','small font-weight-bold text-warning mt-2 mb-1','Movimentos não associados ('+livres.length+')'));
          const wrap=el('div','table-responsive'),t=el('table','table table-sm small table-bordered mb-1'),head=t.createTHead().insertRow();
          ['Propostas','Faturação','Motivo'].forEach(v=>head.append(el('th','bg-light',v)));
          const body=t.createTBody();
          for(const x of livres){const tr=body.insertRow(),p=el('td','align-top px-2 py-1'),f=el('td','align-top px-2 py-1'),m=el('td','align-top px-2 py-1 '+(x.motivo.startsWith('Ligação registada inválida')?'text-danger':'text-warning'),x.motivo);const prop=tipo(x.r)==='Proposta';(prop?p:f).append(docLinha(x.r));(prop?f:p).textContent='—';tr.append(p,f,m);livresPDF.push([prop?docPDF(x.r):'—',prop?'—':docPDF(x.r),x.motivo]);}
          wrap.append(t);conteudo.append(wrap);
        }
        d.append(conteudo);lista.append(d);exportar.push({nome:g.nome+' ('+g.k+')',nivel,info,saldoFornecedor,avisos,cols,out,livresPDF});
      }
      if(!exportar.length)lista.append(el('p','text-muted','Sem movimentos para os filtros selecionados.'));
      pdf.disabled=!exportar.length;
    }
    bar.addEventListener('change',atualizar);
    pdf.onclick=()=>{try{
      if(!exportar.length)return;
      avisoPDF.replaceChildren();avisoPDF.hidden=true;
      const doc=new window.jspdf.jsPDF({orientation:'portrait',format:'a4'});
      const largura=doc.internal.pageSize.getWidth(),altura=doc.internal.pageSize.getHeight(),margin=12;
      const opts={margin:{top:15,bottom:15,left:margin,right:margin},styles:{fontSize:8,overflow:'linebreak',cellPadding:1.5, valign:'top'},theme:'grid',rowPageBreak:'avoid',showHead:'everyPage'};
      let y=12;
      const vermelho=[184,35,49],azulEscuro=[30,64,96],azulClaro=[222,234,244];
      const escala=doc.internal.scaleFactor||72/25.4;
      function texto(t,size=9,destaque=false){
        doc.setFont('helvetica',destaque?'bold':'normal');
        doc.setTextColor(...(destaque?vermelho:[0,0,0]));
        doc.setFontSize(size);
        const linhas=doc.splitTextToSize(t,largura-2*margin);
        const alturaLinha=size/escala*1.25;
        for(const l of linhas){
          if(y+alturaLinha>altura-15){doc.addPage();y=15;}
          doc.text(l,margin,y,{baseline:'top'});y+=alturaLinha;
        }
        y+=2;
        doc.setFont('helvetica','normal');doc.setTextColor(0,0,0);
      }

      // Faixas gráficas exclusivamente no PDF, com texto adaptado à largura.
      function faixa(t,fundo,cor,size=10){
        const pad=2,alturaLinha=size/escala*1.25;
        doc.setFont('helvetica','bold');doc.setFontSize(size);
        const linhas=doc.splitTextToSize(t,largura-2*margin-2*pad);
        const h=linhas.length*alturaLinha+2*pad;
        if(y+h>altura-15){doc.addPage();y=15;}
        doc.setFillColor(...fundo);doc.rect(margin,y,largura-2*margin,h,'F');
        doc.setTextColor(...cor);
        for(const [i,l] of linhas.entries())doc.text(l,margin+pad,y+pad+i*alturaLinha,{baseline:'top'});
        y+=h+2;
        doc.setFont('helvetica','normal');doc.setTextColor(0,0,0);
      }

      // AutoTable permite estilo por célula, mas não por fragmento de texto.
      // Em células de documentos, manter a altura calculada e substituir
      // somente as linhas de estado/saldo a destacar no momento de desenho.
      const linhasEmDestaque=new WeakMap();
      const zero=formatadores.currency(0).trim().replace(/\s+/g,' ');
      function destacarLinha(linha,coluna){
        const t=String(linha).trim();
        if(coluna===1)return ['Adjudicação por saldar','Compra por saldar','Faturação excedente','Conferir faturação'].includes(t);
        if(coluna!==2)return false;
        const m=/^Saldo(?: indicativo)?:\s*(.+)$/.exec(t);
        return !!m&&m[1].trim().replace(/\s+/g,' ')!==zero&&m[1]!=='indeterminado';
      }
      function prepararDestaques({section,column,cell}){
        if(section!=='body'||!Array.isArray(cell.text))return;
        const real=cell.text.slice();
        const posicoes=real.map((l,i)=>destacarLinha(l,column.index)?i:-1).filter(i=>i>=0);
        if(!posicoes.length)return;
        linhasEmDestaque.set(cell,{real,posicoes});
        // Preservar todas as linhas, incluindo a posição vertical de cada uma.
        cell.text=real.map((l,i)=>posicoes.includes(i)?' ':l);
      }
      function desenharDestaques({cell}){
        const d=linhasEmDestaque.get(cell);
        if(!d)return;
        linhasEmDestaque.delete(cell);
        // As linhas já estão divididas pelo AutoTable. Usar a mesma unidade
        // (pt -> mm), o espaçamento e a margem interior da célula.
        const st=cell.styles, escala=doc.internal.scaleFactor||72/25.4;
        const fator=typeof doc.getLineHeightFactor==='function'?doc.getLineHeightFactor():1.15;
        const alturaLinha=st.fontSize/escala*fator;
        const x=cell.x+cell.padding('left'),top=cell.y+cell.padding('top');
        doc.setFont(st.font||'helvetica','bold');doc.setFontSize(st.fontSize);
        doc.setTextColor(...vermelho);
        for(const i of d.posicoes)doc.text(d.real[i],x,top+i*alturaLinha,{baseline:'top'});
        cell.text=d.real;
        doc.setFont(st.font||'helvetica',st.fontStyle||'normal');
        const cor=st.textColor;
        if(Array.isArray(cor))doc.setTextColor(...cor);
        else if(typeof cor==='number'||typeof cor==='string')doc.setTextColor(cor);
        else doc.setTextColor(0,0,0);
      }
      // A identificação completa substitui o título numérico quando disponível.
      texto('Conferência - '+(tituloProcesso||'Processo '+codigo),13);
      let grupoAnterior=-1;
      for(const g of exportar){
        if(y>altura-65){doc.addPage();y=15;}
        if(grupoAnterior!==g.nivel){
          faixa(classesFornecedor[g.nivel].label,azulEscuro,[255,255,255],11);
          grupoAnterior=g.nivel;
        }
        faixa(g.nome,azulClaro,azulEscuro,10);
        if(g.saldoFornecedor)texto(g.saldoFornecedor,9,true);
        // Manter a ordem por prioridade, sem imprimir os subtítulos nem repetir
        // o cabeçalho das três colunas para cada bloco do mesmo fornecedor.
        const linhas=g.out.flatMap(bloco=>bloco.linhas);
        if(linhas.length){
          doc.autoTable({...opts,startY:y,head:[g.cols],body:linhas,columnStyles:{0:{cellWidth:56},1:{cellWidth:56},2:{cellWidth:'auto'}},didParseCell:({section,column,cell})=>{if(section==='head')cell.styles.fillColor=[[108,117,125],[0,86,179],[40,125,73]][column.index];},willDrawCell:prepararDestaques,didDrawCell:desenharDestaques});y=doc.lastAutoTable.finalY+6;
        }
        if(g.livresPDF.length){
          if(y>altura-45){doc.addPage();y=15;}
          texto('Movimentos não associados ('+g.livresPDF.length+')');
          doc.autoTable({...opts,startY:y,head:[['Propostas','Faturação','Motivo']],body:g.livresPDF});y=doc.lastAutoTable.finalY+6;
        }
      }
      const n=doc.getNumberOfPages();for(let i=1;i<=n;i++){doc.setPage(i);doc.setFontSize(8);doc.text(i+' / '+n,largura-margin,altura-8,{align:'right'});}
      // Igual ao preview do relatório de fases: visualizar em vez de descarregar.
      // O URL do PDF fica vivo enquanto a página estiver aberta, permitindo
      // imprimir/guardar no visualizador do navegador.
      const url=String(doc.output('bloburl')||'');
      if(!url.startsWith('blob:'))throw new Error('Não foi possível preparar a pré-visualização.');
      let pagina=null;
      try{pagina=window.open(url,'_blank');}catch(e){console.warn('Abertura do PDF bloqueada:',e);}
      if(pagina){
        try{pagina.opener=null;}catch(e){/* O visualizador pode restringir o acesso. */}
      }else{
        // Alternativa quando o browser bloqueia janelas abertas por JavaScript.
        const link=el('a','btn btn-sm btn-outline-primary','Abrir pré-visualização');
        link.href=url;link.target='_blank';link.rel='noopener noreferrer';
        avisoPDF.append(document.createTextNode('Se a pré-visualização não abrir automaticamente, '),link);
        avisoPDF.hidden=false;
      }
    }catch(e){console.error(e);alert('Não foi possível gerar o PDF.');}};
    atualizar();
  }
  const pedidosConferencia=new WeakMap();
  async function mostrar(host,codigo,identificacao=null){
    if(!host)return;
    const token=Symbol();pedidosConferencia.set(host,token);host.textContent='A carregar…';
    // O pedido inicial é partilhado/cacheado pelo processoResults.js.
    // Se a identificação falhar, a conferência continua com o código numérico.
    const contexto=Promise.resolve(identificacao).catch(()=>null);
    try{
      const r=await fetch('dados/processoConferencia.php?'+new URLSearchParams({codigoProcesso:codigo}),{
        cache:'no-store',headers:{Accept:'application/json'}
      });
      const j=await r.json();
      if(!r.ok||!j.success||!Array.isArray(j.data))throw Error(j.message||'Resposta inválida');
      const processo=await contexto;
      if(pedidosConferencia.get(host)===token)render(host,j.data,codigo,processo);
    }catch(e){if(pedidosConferencia.get(host)===token)host.textContent='Erro na conferência: '+e.message;}
  }
  window.ProcessoConferencia={mostrar};
})();
