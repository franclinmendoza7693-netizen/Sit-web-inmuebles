// Se carga en el <head>, antes de pintar, para que la página no parpadee en claro cuando el
// usuario eligió el tema oscuro. No es un módulo para poder ejecutarse de inmediato.
(function aplicarTemaGuardado() {
  var tema = null;
  try {
    tema = localStorage.getItem('ip_tema');
  } catch (e) {
    tema = null;
  }
  var oscuro = tema === 'oscuro' || (tema !== 'claro' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.setAttribute('data-bs-theme', oscuro ? 'dark' : 'light');
})();
