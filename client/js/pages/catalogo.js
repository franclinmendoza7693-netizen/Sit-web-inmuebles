import { api } from '../api.js';
import { crearCardInmueble } from '../components/card-inmueble.js';
import { crearEsqueletos } from '../components/esqueleto.js';
import { iniciarLayout } from '../components/layout.js';
import { mostrarToast } from '../components/toast.js';
import { leerErrorPorcentual } from '../ml/metricas.js';
import { deUSD, aUSD } from '../utils/formato.js';
import {
  guardarMoneda,
  guardarVista,
  leerMoneda,
  leerVista,
} from '../utils/preferencias.js';
import { POR_PAGINA } from '/shared/contrato.js';

iniciarLayout();

const CLASES_COLUMNA = {
  cuadricula: 'col-12 col-sm-6 col-lg-4 col-xl-3',
  lista: 'col-12',
};

let debounceTimer = null;
let paginaActual = 1;
let ordenActual = 'recientes';
let moneda = leerMoneda();
let vista = leerVista();
let ultimosItems = [];
let totalInicialMostrado = false;

// La cifra de la portada sale del modelo publicado: así nunca queda desactualizada
async function mostrarErrorDelModelo() {
  const error = await leerErrorPorcentual();
  document.getElementById('cifra-error').textContent = `${Math.round(error)} %`;
}

document.addEventListener('DOMContentLoaded', () => {
  const formFiltros = document.getElementById('form-filtros');
  const contenedor = document.getElementById('lista-inmuebles');
  const estadoTxt = document.getElementById('estado-catalogo');
  const selectOrden = document.getElementById('f-orden');

  if (new URLSearchParams(window.location.search).get('aviso') === 'permisos') {
    mostrarToast('No tienes permisos para entrar a esa sección.', 'error');
  }

  document.getElementById(`moneda-${moneda.toLowerCase()}`).checked = true;
  document.getElementById(`vista-${vista}`).checked = true;
  pintarSimboloMoneda();
  mostrarErrorDelModelo();
  cargarInmuebles();

  selectOrden.addEventListener('change', () => {
    ordenActual = selectOrden.value;
    paginaActual = 1;
    cargarInmuebles();
  });

  formFiltros.addEventListener('submit', (e) => {
    e.preventDefault();
    paginaActual = 1;
    cargarInmuebles();
  });

  document.getElementById('f-distrito').addEventListener('input', () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      paginaActual = 1;
      cargarInmuebles();
    }, 350);
  });

  ['f-tipo', 'f-zona'].forEach((id) => {
    document.getElementById(id).addEventListener('change', () => {
      paginaActual = 1;
      cargarInmuebles();
    });
  });

  document.querySelectorAll('input[name="moneda"]').forEach((radio) => {
    radio.addEventListener('change', () => cambiarMoneda(radio.value));
  });

  document.querySelectorAll('input[name="vista"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      vista = radio.value;
      guardarVista(vista);
      pintarTarjetas();
    });
  });

  // Al cambiar de moneda, los precios escritos en los filtros se convierten para que sigan
  // significando lo mismo
  function cambiarMoneda(nueva) {
    const anterior = moneda;
    moneda = nueva;
    guardarMoneda(moneda);
    for (const id of ['f-min', 'f-max']) {
      const campo = document.getElementById(id);
      if (campo.value !== '') campo.value = deUSD(aUSD(campo.value, anterior), moneda);
    }
    pintarSimboloMoneda();
    pintarTarjetas();
  }

  function pintarSimboloMoneda() {
    document.querySelectorAll('.ip-simbolo-moneda').forEach((el) => {
      el.textContent = moneda === 'PEN' ? 'S/' : 'USD';
    });
  }

  function construirParametros() {
    const params = new URLSearchParams();
    params.set('pagina', paginaActual);
    params.set('orden', ordenActual);

    for (const [clave, valor] of new FormData(formFiltros).entries()) {
      const texto = valor.trim();
      if (texto === '') continue;
      // La API guarda y filtra en USD: lo escrito en soles se convierte
      const esPrecio = clave === 'precio_min' || clave === 'precio_max';
      params.set(clave, esPrecio ? aUSD(texto, moneda) : texto);
    }
    return params;
  }

  async function cargarInmuebles() {
    estadoTxt.textContent = 'Buscando inmuebles…';
    contenedor.replaceChildren(crearEsqueletos(POR_PAGINA, CLASES_COLUMNA[vista]));

    try {
      const res = await api(`/inmuebles?${construirParametros().toString()}`);
      ultimosItems = res.items || [];
      const total = res.total ?? ultimosItems.length;

      if (!totalInicialMostrado) {
        document.getElementById('cifra-inmuebles').textContent = total;
        totalInicialMostrado = true;
      }

      estadoTxt.textContent =
        total === 0
          ? '0 inmuebles encontrados'
          : `${total} inmueble${total === 1 ? '' : 's'} disponible${total === 1 ? '' : 's'}`;
      pintarTarjetas();
      renderizarPaginacion(total);
    } catch {
      estadoTxt.textContent = 'Error al cargar propiedades.';
      mostrarMensaje('bi-exclamation-triangle', 'No se pudieron cargar los datos del catálogo', 'Revisa que el servidor esté encendido e inténtalo otra vez.', 'Reintentar', cargarInmuebles);
      renderizarPaginacion(0);
    }
  }

  function pintarTarjetas() {
    if (ultimosItems.length === 0) {
      if (estadoTxt.textContent.startsWith('0')) {
        mostrarMensaje('bi-search', 'No se encontraron inmuebles', 'Prueba modificando los filtros de búsqueda.', 'Limpiar filtros', limpiarFiltros);
      }
      return;
    }
    contenedor.replaceChildren();
    for (const inmueble of ultimosItems) {
      const columna = document.createElement('div');
      columna.className = CLASES_COLUMNA[vista];
      columna.append(crearCardInmueble(inmueble, { modo: vista, moneda }));
      contenedor.append(columna);
    }
  }

  function limpiarFiltros() {
    formFiltros.reset();
    paginaActual = 1;
    cargarInmuebles();
  }

  function mostrarMensaje(icono, titulo, detalle, textoBoton, alPulsar) {
    const caja = document.createElement('div');
    caja.className = 'col-12';
    const vacio = document.createElement('div');
    vacio.className = 'ip-vacio';
    const i = document.createElement('i');
    i.className = `bi ${icono}`;
    i.setAttribute('aria-hidden', 'true');
    const h = document.createElement('h3');
    h.textContent = titulo;
    const p = document.createElement('p');
    p.textContent = detalle;
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'btn btn-outline-primary btn-sm';
    boton.textContent = textoBoton;
    boton.addEventListener('click', alPulsar);
    vacio.append(i, h, p, boton);
    caja.append(vacio);
    contenedor.replaceChildren(caja);
  }

  function crearItemPagina(clase, contenido, etiquetaAria, alPulsar) {
    const li = document.createElement('li');
    li.className = `page-item ${clase}`.trim();
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = 'page-link';
    boton.textContent = contenido;
    if (etiquetaAria) boton.setAttribute('aria-label', etiquetaAria);
    if (alPulsar) boton.addEventListener('click', alPulsar);
    li.append(boton);
    return li;
  }

  function irAPagina(numero) {
    paginaActual = numero;
    cargarInmuebles();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderizarPaginacion(total) {
    const navPaginacion = document.getElementById('nav-paginacion');
    const listaPaginacion = document.getElementById('lista-paginacion');

    const totalPaginas = Math.ceil(total / POR_PAGINA);
    listaPaginacion.replaceChildren();
    navPaginacion.hidden = totalPaginas <= 1;
    if (totalPaginas <= 1) return;

    listaPaginacion.append(
      crearItemPagina(paginaActual === 1 ? 'disabled' : '', '‹ Anterior', 'Página anterior', paginaActual > 1 ? () => irAPagina(paginaActual - 1) : null),
    );
    for (let i = 1; i <= totalPaginas; i++) {
      listaPaginacion.append(
        crearItemPagina(i === paginaActual ? 'active' : '', String(i), `Página ${i}`, i !== paginaActual ? () => irAPagina(i) : null),
      );
    }
    listaPaginacion.append(
      crearItemPagina(paginaActual === totalPaginas ? 'disabled' : '', 'Siguiente ›', 'Página siguiente', paginaActual < totalPaginas ? () => irAPagina(paginaActual + 1) : null),
    );
  }
});
