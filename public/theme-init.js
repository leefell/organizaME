// Aplica o tema salvo antes da primeira pintura (evita piscar Leite no Musgo).
// Arquivo externo porque a CSP não permite script inline.
;(function () {
  try {
    var t = localStorage.getItem('om:theme')
    if (t === 'leite' || t === 'musgo' || t === 'neon86') {
      document.documentElement.setAttribute('data-theme', t)
    }
  } catch (e) {
    /* sem storage: segue o sistema pelo CSS */
  }
})()
