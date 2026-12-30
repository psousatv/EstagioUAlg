/* Componente autónomo */
window.identificacaoProcesso = {
  guardar(dados) {
    if (!dados?.proces_check) return false;
    const { proces_check, proces_padm, proces_nome } = dados;
    try {
      sessionStorage.setItem(
        "identificacaoProcesso_" + proces_check,
        JSON.stringify({ proces_check, proces_padm, proces_nome })
      );
      return true;
    } catch (e) {
      return false;
    }
  },
  obter(codigo) {
    try {
      const d = JSON.parse(
        sessionStorage.getItem("identificacaoProcesso_" + codigo)
      );
      return d && String(d.proces_check) === String(codigo) ? d : null;
    } catch (e) {
      return null;
    }
  },
  render(host, dados, opcoes = {}) {
    if (typeof host === "string") host = document.getElementById(host);
    if (!host || !dados) return;
    const esc = (v) => { const el = document.createElement("span"); el.textContent = String(v ?? ""); return el.innerHTML; };
    const val = (v) => (v == null || String(v).trim() === "" ? "—" : String(v));
    const config = {
      atualizar: true,
      pesquisar: false,
      imprimir: false,
      onAtualizar: () => location.reload(),
      onPesquisar: null,
      onImprimir: null,
      ...opcoes,
    };
    const botao = (acao, icone, titulo) =>
      `<button type="button" class="btn btn-outline-light btn-sm" data-action="${acao}" title="${titulo}" aria-label="${titulo}"><i class="${icone}"></i></button>`;
    host.innerHTML = `<div class="processo-header d-flex align-items-center"><div class="flex-grow-1 processo-header-ident"><div class="processo-header-meta">${esc(
      val(dados.proces_padm)
    )} · Processo n.º ${esc(
      val(dados.proces_check)
    )}</div><div class="processo-header-titulo">${esc(
      val(dados.proces_nome)
    )}</div></div><div class="processo-header-acoes">${
      config.atualizar ? botao("atualizar", "fas fa-sync", "Atualizar") : ""
    }${
      config.pesquisar ? botao("pesquisar", "fas fa-search", "Pesquisar") : ""
    }${
      config.imprimir ? botao("imprimir", "fas fa-print", "Ficha do Processo") : ""
    }</div></div>`;
    for (const [acao, callback] of [
      ["atualizar", config.onAtualizar],
      ["pesquisar", config.onPesquisar],
      ["imprimir", config.onImprimir],
    ]) {
      const btn = host.querySelector(`[data-action="${acao}"]`);
      if (btn) {
        if (typeof callback === "function") btn.onclick = () => callback(dados);
        else btn.disabled = true;
      }
    }
  },
};
