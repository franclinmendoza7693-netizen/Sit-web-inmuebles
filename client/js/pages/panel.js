import { api } from '../api.js';
import { obtenerUsuario, protegerPagina } from '../auth.js';
import { crearCardInmueble } from '../components/card-inmueble.js';
import { iniciarLayout } from '../components/layout.js';
import { mostrarToast } from '../components/toast.js';
import { etiqueta, formatearFecha, formatearPrecio, formatearUSD } from '../utils/formato.js';
import { leerMoneda } from '../utils/preferencias.js';
import { ESTADOS_INMUEBLE } from '/shared/contrato.js';

iniciarLayout();

if (protegerPagina()) {
  document.addEventListener('DOMContentLoaded', iniciar);
}

function crear(etiquetaHtml, clase, texto) {
  const el = document.createElement(etiquetaHtml);
  if (clase) el.className = clase;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function mensajeVacio(icono, titulo, detalle, textoBoton, destino) {
  const caja = crear('div', 'ip-vacio');
  const i = crear('i', `bi ${icono}`);
  i.setAttribute('aria-hidden', 'true');
  caja.append(i, crear('h2', '', titulo), crear('p', '', detalle));
  if (textoBoton) {
    const enlace = crear('a', 'btn btn-ip btn-sm', textoBoton);
    enlace.href = destino;
    caja.append(enlace);
  }
  return caja;
}

function iniciar() {
  const contInmuebles = document.getElementById('contenedor-mis-inmuebles');
  const contConsultas = document.getElementById('contenedor-mis-consultas');
  const moneda = leerMoneda();
  let inmuebles = [];

  const nombre = obtenerUsuario()?.nombres;
  if (nombre) document.getElementById('panel-saludo').textContent = `Hola, ${nombre}. Gestiona tus inmuebles y revisa tus tasaciones recientes.`;

  Promise.all([cargarMisInmuebles(), cargarMisConsultas()]);

  function actualizarResumen() {
    const publicados = inmuebles.filter((i) => i.estado === 'publicado');
    const valor = publicados.reduce((suma, i) => suma + Number(i.precio_venta_usd), 0);
    document.getElementById('stat-publicados').textContent = publicados.length;
    document.getElementById('stat-total').textContent = inmuebles.length;
    document.getElementById('stat-valor').textContent = publicados.length ? formatearPrecio(valor, moneda).principal : '—';
    document.getElementById('contador-inmuebles').textContent = inmuebles.length;
  }

  async function cargarMisInmuebles() {
    try {
      const { items } = await api('/inmuebles/mios');
      inmuebles = items;
      actualizarResumen();

      if (items.length === 0) {
        contInmuebles.replaceChildren(
          mensajeVacio('bi-house-add', 'Aún no has publicado ningún inmueble', 'Tasa tu propiedad con nuestra inteligencia artificial y ponla a la vista de compradores.', 'Publicar mi primer inmueble', '/publicar.html'),
        );
        return;
      }

      const grid = crear('div', 'row g-4');
      grid.id = 'grid-mis-inmuebles';
      for (const inmueble of items) {
        const columna = crear('div', 'col-12 col-md-6 col-xl-4');
        columna.append(crearTarjetaPropia(inmueble));
        grid.append(columna);
      }

      const agregar = crear('div', 'col-12 col-md-6 col-xl-4');
      const enlaceAgregar = crear('a', 'ip-card-agregar');
      enlaceAgregar.href = '/publicar.html';
      const mas = crear('i', 'bi bi-plus-circle');
      mas.setAttribute('aria-hidden', 'true');
      enlaceAgregar.append(mas, crear('strong', '', 'Publicar otro inmueble'), crear('span', '', 'Obtén la tasación con IA y publícalo en minutos'));
      agregar.append(enlaceAgregar);
      grid.append(agregar);

      contInmuebles.replaceChildren(grid);
    } catch {
      contInmuebles.replaceChildren(
        mensajeVacio('bi-exclamation-triangle', 'No se pudieron cargar tus inmuebles', 'Intenta recargar la página.'),
      );
    }
  }

  // La tarjeta del catálogo más los controles del dueño: estado y enlace al aviso público
  function crearTarjetaPropia(inmueble) {
    const card = crearCardInmueble(inmueble, { moneda, enlace: false });
    const cuerpo = card.querySelector('.ip-card__cuerpo');

    const pie = cuerpo.querySelector('.ip-card__pie');
    if (pie) pie.remove();

    const pildora = crear('span', `ip-estado ip-estado--${inmueble.estado}`, etiqueta(inmueble.estado));
    pildora.classList.add('ip-card__estado');
    card.querySelector('.ip-card__foto').append(pildora);

    const acciones = crear('div', 'ip-card__acciones');
    const idSelect = `estado-${inmueble.id_inmueble}`;
    const label = crear('label', 'form-label small fw-semibold mb-1', 'Estado de publicación');
    label.htmlFor = idSelect;

    const select = crear('select', 'form-select form-select-sm');
    select.id = idSelect;
    select.setAttribute('aria-label', `Cambiar estado de ${inmueble.titulo}`);
    for (const estado of ESTADOS_INMUEBLE) {
      const opcion = crear('option', '', etiqueta(estado));
      opcion.value = estado;
      opcion.selected = estado === inmueble.estado;
      select.append(opcion);
    }

    const verAviso = crear('a', 'btn btn-outline-secondary btn-sm w-100 mt-2');
    verAviso.href = `/detalle.html?id=${inmueble.id_inmueble}`;
    const ojo = crear('i', 'bi bi-eye me-1');
    ojo.setAttribute('aria-hidden', 'true');
    verAviso.append(ojo, document.createTextNode('Ver aviso público'));
    // Solo un inmueble publicado tiene aviso público: los demás no aparecen en el catálogo
    verAviso.hidden = inmueble.estado !== 'publicado';

    select.addEventListener('change', async () => {
      const nuevoEstado = select.value;
      select.disabled = true;
      try {
        await api(`/inmuebles/${inmueble.id_inmueble}/estado`, { metodo: 'PATCH', datos: { estado: nuevoEstado } });
        inmueble.estado = nuevoEstado;
        pildora.className = `ip-estado ip-estado--${nuevoEstado} ip-card__estado`;
        pildora.textContent = etiqueta(nuevoEstado);
        verAviso.hidden = nuevoEstado !== 'publicado';
        actualizarResumen();
        mostrarToast(`Estado cambiado a: ${etiqueta(nuevoEstado)}`, 'exito');
      } catch (err) {
        select.value = inmueble.estado;
        mostrarToast(err.mensaje || 'No se pudo actualizar el estado', 'error');
      } finally {
        select.disabled = false;
      }
    });

    acciones.append(label, select, verAviso);
    cuerpo.append(acciones);
    return card;
  }

  async function cargarMisConsultas() {
    try {
      const { items } = await api('/predicciones/mias');
      document.getElementById('stat-consultas').textContent = items.length;

      if (items.length === 0) {
        contConsultas.replaceChildren(
          mensajeVacio('bi-cpu', 'Aún no has realizado ninguna tasación con IA', 'Calcula el precio de venta sugerido ingresando los metros cuadrados, zona y características.', 'Estimar mi primer precio', '/predecir.html'),
        );
        return;
      }

      const envoltura = crear('div', 'table-responsive');
      const tabla = crear('table', 'table ip-tabla align-middle mb-0');
      const cabeza = tabla.createTHead().insertRow();
      for (const [texto, clase] of [['Fecha', ''], ['Superficie', ''], ['Habitaciones y baños', ''], ['Zona', ''], ['Año', ''], ['Precio estimado', 'text-end']]) {
        const th = crear('th', clase, texto);
        th.scope = 'col';
        cabeza.append(th);
      }

      const cuerpo = crear('tbody');
      cuerpo.id = 'tbody-consultas';
      for (const c of items) {
        const tr = crear('tr');
        const badgeZona = crear('span', 'ip-pastilla', etiqueta(c.zona));
        const tdZona = crear('td');
        tdZona.append(badgeZona);
        tr.append(
          crear('td', 'small text-secondary', formatearFecha(c.fecha_prediccion)),
          crear('td', '', `${c.superficie_m2} m²`),
          crear('td', '', `${c.num_habitaciones} hab. · ${c.num_banos} baños`),
          tdZona,
          crear('td', '', c.anio_construccion || '-'),
          crear('td', 'text-end fw-bold ip-valor-precio', formatearUSD(c.precio_estimado_usd)),
        );
        cuerpo.append(tr);
      }
      tabla.append(cuerpo);
      envoltura.append(tabla);
      contConsultas.replaceChildren(envoltura);
    } catch {
      contConsultas.replaceChildren(
        mensajeVacio('bi-exclamation-triangle', 'No se pudo obtener el historial de consultas', 'Intenta recargar la página.'),
      );
    }
  }
}
