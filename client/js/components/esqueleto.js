// Tarjetas de relleno que se muestran mientras llega el catálogo
export function crearEsqueletos(cantidad, clasesColumna = 'col-12 col-sm-6 col-lg-4 col-xl-3') {
  const fragmento = document.createDocumentFragment();
  for (let i = 0; i < cantidad; i++) {
    const columna = document.createElement('div');
    columna.className = clasesColumna;
    columna.setAttribute('aria-hidden', 'true');
    columna.innerHTML = `
      <div class="ip-esqueleto-tarjeta">
        <div class="ip-esqueleto ip-esqueleto-foto"></div>
        <div class="p-3">
          <div class="ip-esqueleto ip-esqueleto-linea w-50 mb-2"></div>
          <div class="ip-esqueleto ip-esqueleto-linea w-75 mb-2"></div>
          <div class="ip-esqueleto ip-esqueleto-linea w-100"></div>
        </div>
      </div>`;
    fragmento.appendChild(columna);
  }
  return fragmento;
}
