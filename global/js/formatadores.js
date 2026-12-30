// ==========================================================
// FORMATADORES GLOBAIS — compatibilidade com os módulos existentes
// ==========================================================
function formatNumero(valor) {
    const resultado = Number(valor);
    return Number.isFinite(resultado) ? resultado : 0;
  }
  
  function formatCurrency(valor) {
    return new Intl.NumberFormat("de-DE", {
      style: "currency",
      currency: "EUR",
    }).format(formatNumero(valor));
  }
  
  function formatDate(valor) {
    if (!valor) {
      return "";
    }
  
    const data = String(valor).substring(0, 10);
    const partes = data.split("-");
  
    if (partes.length !== 3) {
      return escapeHtml(valor);
    }
  
    const [ano, mes, dia] = partes;
  
    return `${dia}-${mes}-${ano}`;
  }
  
  function formatPercentagem(valor) {
    const resultado = Number(valor);
  
    if (!Number.isFinite(resultado)) {
      return "";
    }
  
    return `${resultado.toLocaleString("pt-PT", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}%`;
  }
  function formatarNIF(valor) {
    const nif = String(valor ?? '').replace(/\D/g, '');

    if (nif.length !== 9) return '';

    return nif.replace(/^(\d{3})(\d{3})(\d{3})$/, '$1.$2.$3');
  }

  function escapeHtml(valor) {
    return String(valor ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }
  
  function formatExpediente(valor) {
    if (!valor) {
      return "";
    }
  
    const texto = String(valor).trim();
  
    if (/^[A-Za-z0-9]\.\d+\.\d+$/.test(texto)) {
      return texto;
    }
  
    const prefixo = texto.charAt(0);
    const registo = texto.slice(1, -2);
    const ano = texto.slice(-2);
  
    return `${prefixo}.${registo.padStart(5, "0")}.${ano}`;
  }
  
  // API agrupada para novos módulos. Percentagens: 82 = 82%.
  window.AppFormatters = Object.freeze({
    number: formatNumero,
    currency: formatCurrency,
    date: formatDate,
    percentage: formatPercentagem,
    expediente: formatExpediente,
    escapeHtml: escapeHtml
  });
  