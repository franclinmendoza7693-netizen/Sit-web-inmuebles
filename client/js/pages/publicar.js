// Publicar inmueble (publicar.html)
import { api } from '../api.js';
import { protegerPagina } from '../auth.js';
import { iniciarLayout } from '../components/layout.js';
import { predecirPrecio } from '../ml/prediccion.js';
import { formatearPEN, formatearUSD } from '../utils/formato.js';
import { leerMetricasModelo } from '../ml/metricas.js';
import { limpiarErrores, pintarErrores } from '../utils/formulario.js';
import { activarSugerenciasUbicacion } from '../utils/ubicacion.js';
import { LIMITES, STORAGE } from '/shared/contrato.js';

iniciarLayout();

const CAMPOS_MODELO = [
  'superficie_m2',
  'num_habitaciones',
  'num_banos',
  'zona',
  'anio_construccion',
  'tipo_inmueble',
  'region',
  'provincia',
  'distrito',
];
const DIFERENCIA_QUE_ALERTA = 0.2; // más de 20 % de distancia con la tasación
const REDONDEO_PRECIO = 500;

if (protegerPagina()) inicializar();

function inicializar() {
  const form = document.getElementById('form-publicar');
  const inputFotos = document.getElementById('input-fotos');
  const dropzone = document.getElementById('dropzone');
  const previewFotos = document.getElementById('preview-fotos');
  const comparativaPrecio = document.getElementById('comparativa-precio');
  const btnPublicar = document.getElementById('btn-publicar');

  let estimacionActual = null;
  let urlsPreview = [];

  cargarSugerenciasUbicacion();
  cargarPrediccionGuardada();

  for (const nombre of CAMPOS_MODELO) {
    form.elements[nombre]?.addEventListener('change', recalcularEstimacion);
  }
  form.elements.precio_venta_usd.addEventListener('input', () => {
    mostrarEquivalenteEnSoles();
    mostrarComparativa();
  });
  inputFotos.addEventListener('change', () => aplicarArchivos(Array.from(inputFotos.files)));
  activarArrastrar();
  form.addEventListener('submit', manejarEnvio);

  async function cargarSugerenciasUbicacion() {
    try {
      activarSugerenciasUbicacion(form, (await leerMetricasModelo()).ubicaciones);
    } catch {
      // las sugerencias son una ayuda: sin ellas se escribe el lugar a mano
    }
  }

  // Precarga datos si el usuario llegó desde predecir.html
  function cargarPrediccionGuardada() {
    const crudo = sessionStorage.getItem(STORAGE.PREDICCION_PENDIENTE);
    if (!crudo) return;

    try {
      const guardada = JSON.parse(crudo);
      for (const campo of CAMPOS_MODELO) {
        if (guardada[campo] != null && form.elements[campo]) form.elements[campo].value = guardada[campo];
      }

      if (Number.isFinite(Number(guardada.precio_estimado_usd))) {
        estimacionActual = {
          precio_estimado_usd: Number(guardada.precio_estimado_usd),
          version_modelo: guardada.version_modelo,
        };
        mostrarComparativa();
      } else {
        recalcularEstimacion();
      }
    } catch {
      sessionStorage.removeItem(STORAGE.PREDICCION_PENDIENTE);
    }
  }

  async function recalcularEstimacion() {
    const datos = {
      superficie_m2: Number(form.elements.superficie_m2?.value),
      num_habitaciones: Number(form.elements.num_habitaciones?.value),
      num_banos: Number(form.elements.num_banos?.value),
      zona: String(form.elements.zona?.value || '').trim().toLowerCase(),
      anio_construccion: Number(form.elements.anio_construccion?.value),
      tipo_inmueble: String(form.elements.tipo_inmueble?.value || '').trim().toLowerCase(),
      region: String(form.elements.region?.value || '').trim(),
      provincia: String(form.elements.provincia?.value || '').trim(),
      distrito: String(form.elements.distrito?.value || '').trim(),
    };
    const completos = CAMPOS_MODELO.every((campo) => datos[campo]);
    if (!completos) return;

    try {
      const res = await predecirPrecio(datos);
      estimacionActual = {
        precio_estimado_usd: res.precio_estimado_usd,
        version_modelo: res.version_modelo,
      };
      mostrarComparativa();
    } catch {
      // Si falla la carga del modelo, el propietario aún puede publicar manualmente
    }
  }

  function mostrarEquivalenteEnSoles() {
    const pedido = Number(form.elements.precio_venta_usd.value);
    document.getElementById('precio-ayuda').textContent = pedido > 0 ? `Equivale a ${formatearPEN(pedido)}` : ' ';
  }

  // Muestra la referencia de la IA y alerta si el precio pedido difiere más del 20 %
  function mostrarComparativa() {
    if (!estimacionActual) return;

    comparativaPrecio.hidden = false;
    comparativaPrecio.replaceChildren();

    const estimado = estimacionActual.precio_estimado_usd;
    const pedido = Number(form.elements.precio_venta_usd.value);
    const caja = document.createElement('div');
    const texto = document.createElement('div');
    caja.append(texto);

    if (!pedido || pedido <= 0) {
      caja.className = 'alert alert-secondary mb-0 small';
      texto.textContent = `Precio estimado por el modelo: ${formatearUSD(estimado)}.`;
      const usar = document.createElement('button');
      usar.type = 'button';
      usar.className = 'btn btn-sm btn-outline-primary mt-2';
      usar.id = 'btn-usar-estimado';
      usar.textContent = 'Usar este precio';
      usar.addEventListener('click', () => {
        form.elements.precio_venta_usd.value = Math.round(estimado / REDONDEO_PRECIO) * REDONDEO_PRECIO;
        mostrarEquivalenteEnSoles();
        mostrarComparativa();
      });
      caja.append(usar);
      comparativaPrecio.append(caja);
      return;
    }

    const diferencia = (pedido - estimado) / estimado;
    const porcentaje = Math.round(Math.abs(diferencia) * 100);

    if (Math.abs(diferencia) > DIFERENCIA_QUE_ALERTA) {
      const sentido = diferencia > 0 ? 'por encima' : 'por debajo';
      caja.className = 'alert alert-warning mb-0 small';
      texto.textContent =
        `Tu precio pedido difiere en ${porcentaje} % (${sentido}) del valor estimado por el modelo ` +
        `(${formatearUSD(estimado)}).`;
    } else {
      caja.className = 'alert alert-success mb-0 small';
      texto.textContent = `Tu precio está dentro del rango recomendado frente a la estimación del modelo (${formatearUSD(estimado)}).`;
    }
    comparativaPrecio.append(caja);
  }

  // ---------- Fotos: elegir, arrastrar, quitar ----------
  function activarArrastrar() {
    for (const evento of ['dragenter', 'dragover']) {
      dropzone.addEventListener(evento, (e) => {
        e.preventDefault();
        dropzone.classList.add('activa');
      });
    }
    for (const evento of ['dragleave', 'drop']) {
      dropzone.addEventListener(evento, (e) => {
        e.preventDefault();
        dropzone.classList.remove('activa');
      });
    }
    dropzone.addEventListener('drop', (e) => {
      const nuevas = Array.from(e.dataTransfer?.files ?? []);
      aplicarArchivos([...Array.from(inputFotos.files), ...nuevas]);
    });
  }

  function validarArchivosFotos(archivos) {
    const { max, mb, tipos } = LIMITES.fotos;
    if (archivos.length > max) return `Puedes subir como máximo ${max} fotos.`;

    const maxBytes = mb * 1024 * 1024;
    for (const archivo of archivos) {
      if (!tipos.includes(archivo.type)) return `Formato no permitido en "${archivo.name}". Usa JPG, PNG o WebP.`;
      if (archivo.size > maxBytes) return `La foto "${archivo.name}" supera el límite de ${mb} MB.`;
    }
    return null;
  }

  // Deja en el input exactamente estos archivos (el input no se puede editar archivo por archivo)
  function reemplazarArchivos(archivos) {
    const transferencia = new DataTransfer();
    archivos.forEach((archivo) => transferencia.items.add(archivo));
    inputFotos.files = transferencia.files;
  }

  function aplicarArchivos(archivos) {
    limpiarErrorFotos();
    const error = validarArchivosFotos(archivos);
    if (error) {
      pintarErrores(form, { fotos: error });
      reemplazarArchivos([]);
      limpiarPreviewFotos();
      return;
    }
    reemplazarArchivos(archivos);
    mostrarMiniaturas(archivos);
  }

  function mostrarMiniaturas(archivos) {
    limpiarPreviewFotos();
    if (archivos.length === 0) return;
    previewFotos.hidden = false;

    archivos.forEach((archivo, indice) => {
      const url = URL.createObjectURL(archivo);
      urlsPreview.push(url);

      const miniatura = document.createElement('figure');
      miniatura.className = 'ip-miniatura';

      const img = document.createElement('img');
      img.src = url;
      img.alt = archivo.name;

      const nombre = document.createElement('figcaption');
      nombre.textContent = indice === 0 ? `${archivo.name} · principal` : archivo.name;

      const quitar = document.createElement('button');
      quitar.type = 'button';
      quitar.className = 'ip-miniatura__quitar';
      quitar.setAttribute('aria-label', `Quitar la foto ${archivo.name}`);
      const cruz = document.createElement('i');
      cruz.className = 'bi bi-x-lg';
      cruz.setAttribute('aria-hidden', 'true');
      quitar.append(cruz);
      quitar.addEventListener('click', () => aplicarArchivos(archivos.filter((_, i) => i !== indice)));

      miniatura.append(img, nombre, quitar);
      previewFotos.append(miniatura);
    });
  }

  function limpiarPreviewFotos() {
    for (const url of urlsPreview) URL.revokeObjectURL(url);
    urlsPreview = [];
    previewFotos.replaceChildren();
    previewFotos.hidden = true;
  }

  function limpiarErrorFotos() {
    inputFotos.classList.remove('is-invalid');
    inputFotos.closest('section').querySelectorAll('.invalid-feedback').forEach((el) => el.remove());
  }

  function validarCamposLocales() {
    const errores = {};
    for (const campo of ['superficie_m2', 'num_habitaciones', 'num_banos', 'anio_construccion', 'precio_venta_usd']) {
      const valor = Number(form.elements[campo]?.value);
      const { min, max } = LIMITES[campo];
      if (!Number.isFinite(valor) || valor < min || valor > max) errores[campo] = `Debe estar entre ${min} y ${max}.`;
    }
    const errorFotos = validarArchivosFotos(Array.from(inputFotos.files));
    if (errorFotos) errores.fotos = errorFotos;
    return errores;
  }

  function mostrarErrorGeneral(mensaje) {
    let alerta = document.getElementById('alerta-publicar');
    if (!alerta) {
      alerta = document.createElement('div');
      alerta.id = 'alerta-publicar';
      alerta.className = 'alert alert-danger mt-3';
      alerta.setAttribute('role', 'alert');
      btnPublicar.insertAdjacentElement('beforebegin', alerta);
    }
    alerta.hidden = false;
    alerta.textContent = mensaje;
  }

  async function manejarEnvio(e) {
    e.preventDefault();
    limpiarErrores(form);
    const alerta = document.getElementById('alerta-publicar');
    if (alerta) alerta.hidden = true;

    const erroresLocales = validarCamposLocales();
    if (Object.keys(erroresLocales).length > 0) {
      pintarErrores(form, erroresLocales);
      form.querySelector('.is-invalid')?.focus();
      return;
    }

    if (!estimacionActual) await recalcularEstimacion();

    const formData = new FormData(form);
    if (estimacionActual) {
      formData.set('precio_estimado_usd', String(estimacionActual.precio_estimado_usd));
      formData.set('version_modelo', String(estimacionActual.version_modelo));
    }

    const textoOriginal = Array.from(btnPublicar.childNodes).map((n) => n.cloneNode(true));
    btnPublicar.disabled = true;
    btnPublicar.textContent = 'Publicando…';

    try {
      await api('/inmuebles', { metodo: 'POST', formData });
      sessionStorage.removeItem(STORAGE.PREDICCION_PENDIENTE);
      window.location.href = '/panel.html';
    } catch (err) {
      if (err.campos && Object.keys(err.campos).length > 0) {
        pintarErrores(form, err.campos);
      } else {
        mostrarErrorGeneral(err.mensaje || err.message || 'No se pudo publicar el inmueble.');
      }
    } finally {
      btnPublicar.disabled = false;
      btnPublicar.replaceChildren(...textoOriginal);
    }
  }
}
