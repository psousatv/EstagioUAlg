/* Compras — atalho contextual para a administração da matriz.
 * A autorização efetiva continua a ser feita no Apache/PHP.
 */
(function () {
  'use strict';

  function iniciar() {
    const cabecalho = document.getElementById('acessoMatrizDocumental');
    const separador = document.getElementById('historico-tab');
    const painel = document.getElementById('historico');
    const historico = document.getElementById('lstHistorico');
    if (!cabecalho) return;

    const texto = cabecalho.textContent;
    let armado = false;
    let link = null;
    cabecalho.textContent = texto;

    function paginaDetalhe() {
      return location.protocol === 'https:' &&
        location.pathname === '/compras/producao/processos/processoResults.html' &&
        /^[1-9]\d*$/.test(new URLSearchParams(location.search).get('codigoProcesso') || '');
    }

    function historicoSelecionado() {
      return Boolean(separador && painel &&
        separador.classList.contains('active') &&
        painel.classList.contains('active') &&
        painel.classList.contains('show') &&
        separador.getAttribute('aria-selected') === 'true');
    }

    function botaoControlo() {
      return historico && historico.querySelector('button[data-modo="controlo"]');
    }

    function contextoValido() {
      const botao = botaoControlo();
      return paginaDetalhe() && historicoSelecionado() &&
        Boolean(botao && botao.getAttribute('aria-pressed') === 'true');
    }

    function desativar() {
      armado = false;
      if (link) {
        cabecalho.textContent = texto;
        link = null;
      }
    }

    function sincronizar() {
      if (!armado || !contextoValido()) {
        desativar();
        return;
      }
      if (link) return;
      link = document.createElement('a');
      link.textContent = texto;
      link.href = 'adminMatriz/index.php';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.style.color = 'inherit';
      link.style.textDecoration = 'none';
      link.style.cursor = 'default';
      link.addEventListener('click', function (evento) {
        if (!armado || !contextoValido()) {
          evento.preventDefault();
          desativar();
        }
      });
      cabecalho.replaceChildren(link);
    }

    if (!paginaDetalhe() || !separador || !painel || !historico) return;

    // O click chega ao contentor depois do onclick do botão, que atualiza aria-pressed.
    historico.addEventListener('click', function (evento) {
      const botao = evento.target.closest('button[data-modo]');
      if (!botao || !historico.contains(botao)) return;
      if (botao === botaoControlo() && contextoValido()) {
        armado = true;
        sincronizar();
      } else {
        desativar();
      }
    });

    // Rejeitar mudanças de separador, inclusive por teclado ou por código,
    // e recriações do Histórico (por exemplo, ao atualizar o processo).
    const observador = new MutationObserver(sincronizar);
    observador.observe(separador, { attributes: true, attributeFilter: ['class', 'aria-selected'] });
    observador.observe(painel, { attributes: true, attributeFilter: ['class'] });
    observador.observe(historico, { childList: true });
    separador.addEventListener('hide.bs.tab', desativar);
    // Compatibilidade quando o evento Bootstrap é emitido via jQuery.
    if (window.jQuery) window.jQuery(separador).on('hide.bs.tab', desativar);
    window.addEventListener('pagehide', desativar);
    window.addEventListener('pageshow', desativar);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar, { once: true });
  } else {
    iniciar();
  }
}());
