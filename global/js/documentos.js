window.Documentos = (() => {
  const endpoint = new URL('../dados/documentos.php', document.currentScript.src);
  function url(codigo,acao,id) { const u=new URL(endpoint); u.search=new URLSearchParams({codigoProcesso:codigo,acao,...(id?{id}:{})}); return u.href; }
  async function listar(codigo) { const r=await fetch(url(codigo,'listar'),{cache:'no-store',credentials:'same-origin'}); const j=await r.json(); if(!r.ok||!j.success) throw Error(j.message||'Documentos indisponíveis'); return j.data; }
  function montar(host,codigo,docs,erro) {
    host.replaceChildren();
    const titulo=document.createElement('div'); titulo.className='hist-documento-titulo'; titulo.textContent=`Documentos (${docs.length})`; host.append(titulo);
    if(!docs.length){const p=document.createElement('small');p.textContent=erro||'Sem documentos associados.';host.append(p);return;}
    const select=document.createElement('select');select.className='form-control form-control-sm';select.setAttribute('aria-label','Selecionar documento');
    for(const d of docs){const o=document.createElement('option');o.value=d.id;o.textContent=d.nome;select.append(o);}
    const frame=document.createElement('iframe');frame.title='Pré-visualização documental';frame.style.cssText='width:100%;height:220px;border:0';
    const link=document.createElement('a');link.className='btn btn-sm btn-outline-secondary btn-block';link.textContent='Abrir documento';link.target='_blank';link.rel='noopener';
    const atualizar=()=>{frame.src=url(codigo,'visualizar',select.value);link.href=frame.src;};select.onchange=atualizar;host.append(select,frame,link);atualizar();
  }
  function abrir(codigo,docs){ const dialog=document.createElement('dialog');dialog.style.cssText='width:min(900px,95vw);max-height:90vh;border:1px solid #ccc;border-radius:8px;padding:16px';const close=document.createElement('button');close.className='btn btn-sm btn-secondary mb-2';close.textContent='Fechar';close.onclick=()=>dialog.close();const body=document.createElement('div');dialog.append(close,body);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});montar(body,codigo,docs);body.querySelector('iframe').style.height='65vh';dialog.showModal(); }
  return {listar,montar,abrir};
})();
