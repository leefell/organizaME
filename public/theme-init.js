// Aplica o tema salvo antes da primeira pintura (evita piscar Leite no Pimenta).
// Arquivo externo porque a CSP não permite script inline.
;(function () {
  try {
    var t = localStorage.getItem('om:theme')
    if (t === null || t === 'musgo') t = 'pimenta' // padrão escuro; musgo foi removido na rodada 2
    if (t === 'leite' || t === 'pimenta' || t === 'neon86') {
      document.documentElement.setAttribute('data-theme', t)
    }
  } catch (e) {
    /* sem storage: segue o sistema pelo CSS */
  }
})()
