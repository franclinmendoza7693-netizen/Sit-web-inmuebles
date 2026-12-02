// Pie de página compartido por todas las pantallas
export function renderFooter() {
  const contenedor = document.getElementById('footer');
  if (!contenedor) return;

  contenedor.className = 'ip-footer';
  contenedor.innerHTML = `
    <div class="container">
      <div class="row g-4">
        <div class="col-lg-5">
          <p class="ip-footer-marca"><i class="bi bi-house-heart-fill" aria-hidden="true"></i> InmoPredict</p>
          <p class="mb-0">Estima el precio de venta de tu inmueble con inteligencia artificial y publícalo en un catálogo para compradores.</p>
        </div>
        <nav class="col-6 col-lg-2 offset-lg-1" aria-label="Explorar">
          <p class="ip-footer-titulo">Explorar</p>
          <ul>
            <li><a href="/index.html">Catálogo</a></li>
            <li><a href="/predecir.html">Estimar precio</a></li>
            <li><a href="/publicar.html">Publicar inmueble</a></li>
          </ul>
        </nav>
        <nav class="col-6 col-lg-2" aria-label="Mi cuenta">
          <p class="ip-footer-titulo">Mi cuenta</p>
          <ul>
            <li><a href="/login.html">Ingresar</a></li>
            <li><a href="/registro.html">Registrarme</a></li>
            <li><a href="/panel.html">Mi panel</a></li>
          </ul>
        </nav>
        <nav class="col-6 col-lg-2" aria-label="Proyecto">
          <p class="ip-footer-titulo">Proyecto</p>
          <ul>
            <li><a href="/modelo.html">Cómo funciona el modelo</a></li>
          </ul>
        </nav>
      </div>
      <p class="ip-footer-legal mb-0">© 2026 InmoPredict · Proyecto académico, Caso 01. Los precios estimados son referenciales.</p>
    </div>
  `;
}
