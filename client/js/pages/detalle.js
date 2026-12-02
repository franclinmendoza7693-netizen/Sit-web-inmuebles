import { api } from '../api.js';
import { crearCardInmueble } from '../components/card-inmueble.js';
import { crearImagen, SIN_FOTO } from '../components/imagen.js';
import { iniciarLayout } from '../components/layout.js';
import { mostrarToast } from '../components/toast.js';
import { leerErrorPorcentual } from '../ml/metricas.js';
import {
  codigoAviso,
  diferenciaConTasacion,
  esBuenPrecio,
  esNuevo,
  etiqueta,
  formatearPrecio,
  inicial,
  tiempoRelativo,
} from '../utils/formato.js';
import { leerMoneda } from '../utils/preferencias.js';

iniciarLayout();

// El medidor muestra el precio pedido entre -20 % y +20 % de la tasación
const MEDIDOR_RANGO = 0.2;

document.addEventListener('DOMContentLoaded', async () => {
  const contenedor = document.getElementById('detalle-inmueble');
  const migasTitulo = document.getElementById('migas-titulo');

  const idInmueble = new URLSearchParams(window.location.search).get('id');
  if (!idInmueble) {
    mostrarError('No se indicó el identificador del inmueble.');
    return;
  }

  try {
    const inmueble = await api(`/inmuebles/${idInmueble}`);
    const fotos = (inmueble.fotos ?? []).map((f) => (typeof f === 'string' ? f : f.ruta));
    await renderizarVista(inmueble, fotos.length > 0 ? fotos : [SIN_FOTO], inmueble.contacto ?? {});
    cargarSimilares(inmueble);
  } catch (err) {
    mostrarError(err.mensaje || 'El inmueble solicitado no existe o no se pudo cargar.');
  }

  function ponerTexto(id, texto) {
    document.getElementById(id).textContent = texto;
  }

  function mostrarError(mensaje) {
    contenedor.innerHTML = `
      <div class="ip-vacio">
        <i class="bi bi-building-x" aria-hidden="true"></i>
        <h2 class="h5" id="mensaje-error"></h2>
        <a href="/index.html" class="btn btn-ip mt-2"><i class="bi bi-arrow-left me-1" aria-hidden="true"></i> Volver al catálogo</a>
      </div>
    `;
    ponerTexto('mensaje-error', mensaje);
  }

  async function renderizarVista(item, fotos, contacto) {
    const moneda = leerMoneda();
    migasTitulo.textContent = item.titulo || 'Detalle';
    document.title = `${item.titulo || 'Inmueble'} · InmoPredict`;

    contenedor.innerHTML = `
      <div class="row g-4">
        <div class="col-lg-7">
          <section class="ip-galeria" aria-label="Fotos del inmueble">
            <div class="ip-galeria__principal">
              <button type="button" class="ip-galeria__ampliar" id="galeria-ampliar" aria-label="Ampliar la foto"></button>
              <button type="button" class="ip-galeria__nav ip-galeria__nav--prev" id="galeria-prev" aria-label="Foto anterior"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>
              <button type="button" class="ip-galeria__nav ip-galeria__nav--next" id="galeria-next" aria-label="Foto siguiente"><i class="bi bi-chevron-right" aria-hidden="true"></i></button>
              <span class="ip-galeria__contador" id="galeria-contador" aria-live="polite"></span>
              <div class="ip-card__etiquetas" id="detalle-etiquetas"></div>
            </div>
            <div class="ip-galeria__miniaturas" id="galeria-miniaturas"></div>
          </section>

          <section class="ip-panel mt-4">
            <h2 class="ip-titulo-bloque">Descripción</h2>
            <p id="desc-inmueble" class="mb-0 ip-texto-largo"></p>
          </section>
        </div>

        <div class="col-lg-5">
          <aside class="ip-panel ip-detalle-resumen">
            <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
              <span class="ip-chip ip-chip--tipo ip-chip--estatico" id="tipo-zona-inmueble"></span>
              <span class="ip-estado" id="estado-inmueble"></span>
            </div>
            <p class="ip-detalle-cod" id="codigo-inmueble"></p>
            <h1 class="ip-detalle-titulo" id="titulo-inmueble"></h1>
            <p class="ip-detalle-ubicacion" id="ubicacion-inmueble"></p>

            <div class="ip-detalle-precio">
              <div class="ip-precio-grande" id="precio-usd"></div>
              <div class="ip-precio-secundario" id="precio-pen"></div>
            </div>

            <ul class="ip-hechos">
              <li><i class="bi bi-arrows-angle-expand" aria-hidden="true"></i><span>Superficie</span><strong id="superficie-inmueble"></strong></li>
              <li><i class="bi bi-door-open" aria-hidden="true"></i><span>Habitaciones</span><strong id="habitaciones-inmueble"></strong></li>
              <li><i class="bi bi-droplet" aria-hidden="true"></i><span>Baños</span><strong id="banos-inmueble"></strong></li>
              <li><i class="bi bi-calendar3" aria-hidden="true"></i><span>Construcción</span><strong id="anio-inmueble"></strong></li>
            </ul>

            <div class="ip-tasacion" id="comparativa-ia" hidden>
              <p class="ip-tasacion__titulo"><i class="bi bi-cpu" aria-hidden="true"></i> Tasación de la IA</p>
              <div class="ip-tasacion__cifras">
                <div><span>Estimado por el modelo</span><strong id="precio-estimado"></strong></div>
                <div><span>Precio pedido</span><strong id="precio-pedido"></strong></div>
              </div>
              <div class="ip-medidor" id="medidor" role="img" aria-label="Posición del precio pedido frente a la tasación">
                <div class="ip-medidor__banda" id="medidor-banda"></div>
                <div class="ip-medidor__marca" id="medidor-marca"></div>
              </div>
              <div class="ip-medidor__escala" aria-hidden="true"><span>−20 %</span><span>Tasación</span><span>+20 %</span></div>
              <p class="ip-tasacion__mensaje" id="mensaje-comparativa"></p>
            </div>

            <div class="ip-contacto">
              <div class="d-flex align-items-center gap-3 mb-3">
                <span class="ip-avatar" id="contacto-inicial" aria-hidden="true"></span>
                <div>
                  <div class="small text-secondary">Publicado por</div>
                  <strong id="contacto-nombre"></strong>
                  <div class="small text-secondary" id="publicado-hace"></div>
                </div>
              </div>
              <a id="boton-whatsapp" target="_blank" rel="noopener noreferrer" class="btn btn-ip w-100 py-2" hidden>
                <i class="bi bi-whatsapp me-1" aria-hidden="true"></i> Contactar al propietario
              </a>
              <button class="btn btn-secondary w-100 py-2" id="boton-sin-telefono" disabled hidden>Teléfono no disponible</button>
              <button class="btn btn-outline-secondary w-100 mt-2" id="boton-copiar" type="button">
                <i class="bi bi-link-45deg me-1" aria-hidden="true"></i> Copiar enlace
              </button>
            </div>
          </aside>
        </div>
      </div>

      <section class="mt-5" id="seccion-similares" hidden>
        <h2 class="ip-titulo-seccion mb-3">Inmuebles similares</h2>
        <div class="row g-4" id="lista-similares"></div>
      </section>

      <div class="modal fade" id="modal-galeria" tabindex="-1" aria-label="Fotos ampliadas" aria-hidden="true">
        <div class="modal-dialog modal-xl modal-dialog-centered">
          <div class="modal-content ip-modal-galeria">
            <button type="button" class="btn-close btn-close-white ip-modal-galeria__cerrar" data-bs-dismiss="modal" aria-label="Cerrar"></button>
            <div class="ip-galeria__principal ip-galeria__principal--ampliada">
              <button type="button" class="ip-galeria__nav ip-galeria__nav--prev" id="modal-prev" aria-label="Foto anterior"><i class="bi bi-chevron-left" aria-hidden="true"></i></button>
              <button type="button" class="ip-galeria__nav ip-galeria__nav--next" id="modal-next" aria-label="Foto siguiente"><i class="bi bi-chevron-right" aria-hidden="true"></i></button>
              <span id="modal-foto-caja"></span>
            </div>
          </div>
        </div>
      </div>
    `;

    // Todos los datos entran con textContent: nunca se mezclan con el HTML de la plantilla
    const precio = formatearPrecio(item.precio_venta_usd, moneda);
    ponerTexto('tipo-zona-inmueble', `${etiqueta(item.tipo_inmueble || 'Inmueble')} · ${etiqueta(item.zona || '')}`);
    const estado = document.getElementById('estado-inmueble');
    estado.textContent = etiqueta(item.estado || 'publicado');
    estado.classList.add(`ip-estado--${item.estado || 'publicado'}`);
    ponerTexto('codigo-inmueble', codigoAviso(item.id_inmueble));
    ponerTexto('titulo-inmueble', item.titulo || 'Sin título');
    ponerTexto('desc-inmueble', item.descripcion || 'Sin descripción disponible.');
    ponerTexto('ubicacion-inmueble', `${item.distrito || ''}, ${item.provincia || ''} (${item.region || 'Perú'})`);
    ponerTexto('precio-usd', precio.principal);
    ponerTexto('precio-pen', precio.secundario);
    ponerTexto('superficie-inmueble', `${item.superficie_m2 || 0} m²`);
    ponerTexto('habitaciones-inmueble', item.num_habitaciones || 0);
    ponerTexto('banos-inmueble', item.num_banos || 0);
    ponerTexto('anio-inmueble', item.anio_construccion || '-');
    ponerTexto('contacto-nombre', contacto.nombres || 'Propietario');
    ponerTexto('contacto-inicial', inicial(contacto.nombres || 'P'));
    ponerTexto('publicado-hace', tiempoRelativo(item.fecha_publicacion));

    pintarEtiquetas(item);
    iniciarGaleria(fotos, item.titulo);
    if (item.precio_estimado_usd) await mostrarTasacion(item, moneda);
    mostrarContacto(item, contacto);

    document.getElementById('boton-copiar').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        mostrarToast('Enlace copiado', 'exito');
      } catch {
        mostrarToast('No se pudo copiar el enlace', 'error');
      }
    });
  }

  function pintarEtiquetas(item) {
    const caja = document.getElementById('detalle-etiquetas');
    const agregar = (clase, texto) => {
      const chip = document.createElement('span');
      chip.className = `ip-chip ${clase}`;
      chip.textContent = texto;
      caja.append(chip);
    };
    if (esNuevo(item.fecha_publicacion)) agregar('ip-chip--nuevo', 'Nuevo');
    if (esBuenPrecio(item.precio_venta_usd, item.precio_estimado_usd)) agregar('ip-chip--precio', 'Bajo la tasación');
  }

  function iniciarGaleria(rutas, titulo) {
    let actual = 0;
    const botonAmpliar = document.getElementById('galeria-ampliar');
    const miniaturas = document.getElementById('galeria-miniaturas');
    const cajaModal = document.getElementById('modal-foto-caja');
    const modal = new bootstrap.Modal(document.getElementById('modal-galeria'));
    const alt = (i) => `${titulo || 'Inmueble'}: foto ${i + 1} de ${rutas.length}`;

    const botonesMiniatura = rutas.map((ruta, i) => {
      const boton = document.createElement('button');
      boton.type = 'button';
      boton.className = 'ip-galeria__miniatura';
      boton.setAttribute('aria-label', `Ver la foto ${i + 1}`);
      boton.append(crearImagen(ruta, ''));
      boton.addEventListener('click', () => mostrar(i));
      miniaturas.append(boton);
      return boton;
    });

    function mostrar(indice) {
      actual = (indice + rutas.length) % rutas.length;
      botonAmpliar.replaceChildren(crearImagen(rutas[actual], alt(actual)));
      cajaModal.replaceChildren(crearImagen(rutas[actual], alt(actual), 'ip-modal-galeria__foto'));
      document.getElementById('galeria-contador').textContent = `${actual + 1} / ${rutas.length}`;
      botonesMiniatura.forEach((boton, i) => boton.classList.toggle('activa', i === actual));
    }

    const hayVarias = rutas.length > 1;
    for (const id of ['galeria-prev', 'galeria-next', 'modal-prev', 'modal-next']) {
      const boton = document.getElementById(id);
      boton.hidden = !hayVarias;
      boton.addEventListener('click', () => mostrar(actual + (id.endsWith('next') ? 1 : -1)));
    }
    miniaturas.hidden = !hayVarias;
    document.getElementById('galeria-contador').hidden = !hayVarias;

    botonAmpliar.addEventListener('click', () => modal.show());
    document.addEventListener('keydown', (e) => {
      if (!hayVarias || ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.key === 'ArrowLeft') mostrar(actual - 1);
      if (e.key === 'ArrowRight') mostrar(actual + 1);
    });
    mostrar(0);
  }

  // Ubica el precio pedido sobre una escala centrada en la tasación y marca la zona de error del modelo
  async function mostrarTasacion(item, moneda) {
    const diferencia = diferenciaConTasacion(item.precio_venta_usd, item.precio_estimado_usd);
    const errorPct = await leerErrorPorcentual();
    const posicion = Math.min(1, Math.max(0, (diferencia + MEDIDOR_RANGO) / (2 * MEDIDOR_RANGO)));
    const anchoBanda = (errorPct / 100 / MEDIDOR_RANGO) * 100;

    const banda = document.getElementById('medidor-banda');
    banda.style.width = `${anchoBanda}%`;
    banda.style.left = `${50 - anchoBanda / 2}%`;
    document.getElementById('medidor-marca').style.left = `${posicion * 100}%`;

    const porcentaje = Math.round(Math.abs(diferencia) * 100);
    let mensaje = 'El precio pedido coincide con la tasación.';
    if (diferencia > 0) mensaje = `El precio pedido está ${porcentaje} % por encima de la tasación.`;
    if (diferencia < 0) mensaje = `El precio pedido está ${porcentaje} % por debajo de la tasación.`;

    ponerTexto('precio-estimado', formatearPrecio(item.precio_estimado_usd, moneda).principal);
    ponerTexto('precio-pedido', formatearPrecio(item.precio_venta_usd, moneda).principal);
    ponerTexto('mensaje-comparativa', mensaje);
    document.getElementById('medidor').setAttribute('aria-label', `${mensaje} El error medio del modelo es de ±${errorPct} %.`);
    document.getElementById('comparativa-ia').hidden = false;
  }

  function mostrarContacto(item, contacto) {
    const telLimpio = (contacto.telefono || '').replace(/\D/g, '');
    if (!telLimpio) {
      document.getElementById('boton-sin-telefono').hidden = false;
      return;
    }
    const enlace = document.getElementById('boton-whatsapp');
    enlace.href = `https://wa.me/51${telLimpio}?text=Hola,%20estoy%20interesado%20en%20el%20inmueble:%20${encodeURIComponent(item.titulo || '')}`;
    enlace.hidden = false;
  }

  async function cargarSimilares(item) {
    try {
      const { items } = await api(
        `/inmuebles/comparables?zona=${encodeURIComponent(item.zona)}&superficie_m2=${encodeURIComponent(item.superficie_m2)}&excluir=${item.id_inmueble}`,
      );
      if (items.length === 0) return;
      const lista = document.getElementById('lista-similares');
      for (const similar of items) {
        const columna = document.createElement('div');
        columna.className = 'col-12 col-md-6 col-lg-4';
        columna.append(crearCardInmueble(similar));
        lista.append(columna);
      }
      document.getElementById('seccion-similares').hidden = false;
    } catch {
      // los similares son un extra: si fallan, el detalle se ve igual
    }
  }
});
