// Página de estimación de precio (predecir.html): solo para usuarios registrados
import { api } from '../api.js';
import { protegerPagina } from '../auth.js';
import { crearCardInmueble } from '../components/card-inmueble.js';
import { iniciarLayout } from '../components/layout.js';
import { explicarPrecio, predecirPrecio } from '../ml/prediccion.js';
import { leerMetricasModelo } from '../ml/metricas.js';
import { etiqueta, formatearPEN, formatearUSD } from '../utils/formato.js';
import { limpiarErrores, pintarErrores } from '../utils/formulario.js';
import { activarSugerenciasUbicacion } from '../utils/ubicacion.js';
import { ETIQUETAS, LIMITES, STORAGE, TIPOS_INMUEBLE, ZONAS } from '/shared/contrato.js';

iniciarLayout();

const PUNTOS_SUPERFICIE = [40, 80, 120, 160, 200, 250, 300, 350, 400];
const DURACION_ANIMACION_MS = 700;
const TEXTO_UBICACION = {
  provincia: 'No hay avisos de ese distrito: la estimación usa el precio típico de la provincia.',
  region: 'No hay avisos de esa provincia: la estimación usa el precio típico de la región.',
  general: 'No conocemos ese lugar: la estimación usa el precio típico del país y es menos confiable.',
};

if (protegerPagina()) iniciar();

function iniciar() {
  const form = document.getElementById('form-prediccion');
  const btnPredecir = document.getElementById('btn-predecir');
  const placeholder = document.getElementById('placeholder-prediccion');
  const contResultado = document.getElementById('resultado-prediccion');
  const txtPrecioUSD = document.getElementById('resultado-precio-usd');
  const txtPrecioPEN = document.getElementById('resultado-precio-pen');
  const txtRango = document.getElementById('resultado-rango');
  const avisoFueraRango = document.getElementById('aviso-fuera-rango');
  const avisoUbicacion = document.getElementById('aviso-ubicacion');
  const contHistorial = document.getElementById('historial-predicciones');

  let ultimaPrediccion = null;

  mostrarInfoDelModelo();
  cargarHistorial();

  form.addEventListener('submit', manejarEstimacion);

  document.getElementById('btn-ir-publicar').addEventListener('click', () => {
    if (!ultimaPrediccion) return;
    sessionStorage.setItem(STORAGE.PREDICCION_PENDIENTE, JSON.stringify(ultimaPrediccion));
    window.location.href = '/publicar.html';
  });

  async function mostrarInfoDelModelo() {
    try {
      const modelo = await leerMetricasModelo();
      document.getElementById('modelo-info').lastChild.textContent =
        ` Modelo v${modelo.version_modelo} · R² ${modelo.metricas_test.r2}`;
      activarSugerenciasUbicacion(form, modelo.ubicaciones);
    } catch {
      // la etiqueta del modelo es informativa: sin ella la página funciona igual
    }
  }

  function validarEntrada(datos) {
    const errores = {};
    for (const campo of ['superficie_m2', 'num_habitaciones', 'num_banos', 'anio_construccion']) {
      const { min, max } = LIMITES[campo];
      if (!Number.isFinite(datos[campo]) || datos[campo] < min || datos[campo] > max) {
        errores[campo] = `Debe estar entre ${min} y ${max}.`;
      }
    }
    if (!ZONAS.includes(datos.zona)) errores.zona = 'Selecciona una zona válida.';
    if (!TIPOS_INMUEBLE.includes(datos.tipo_inmueble)) errores.tipo_inmueble = 'Selecciona un tipo válido.';
    for (const campo of ['region', 'provincia', 'distrito']) {
      if (!datos[campo] || datos[campo].length > LIMITES.ubicacion.max) {
        errores[campo] = `Escribe un valor de hasta ${LIMITES.ubicacion.max} caracteres.`;
      }
    }
    return errores;
  }

  async function manejarEstimacion(e) {
    e.preventDefault();
    limpiarErrores(form);

    const datos = {
      superficie_m2: Number(form.elements.superficie_m2?.value),
      num_habitaciones: Number(form.elements.num_habitaciones?.value),
      num_banos: Number(form.elements.num_banos?.value),
      zona: String(form.elements.zona?.value || '').trim().toLowerCase(),
      tipo_inmueble: String(form.elements.tipo_inmueble?.value || '').trim().toLowerCase(),
      region: String(form.elements.region?.value || '').trim(),
      provincia: String(form.elements.provincia?.value || '').trim(),
      distrito: String(form.elements.distrito?.value || '').trim(),
      anio_construccion: Number(form.elements.anio_construccion?.value),
    };

    const errores = validarEntrada(datos);
    if (Object.keys(errores).length > 0) {
      pintarErrores(form, errores);
      return;
    }

    btnPredecir.disabled = true;
    const nodosOriginales = Array.from(btnPredecir.childNodes).map((n) => n.cloneNode(true));
    btnPredecir.textContent = 'Calculando…';

    try {
      const res = await predecirPrecio(datos);

      placeholder.hidden = true;
      contResultado.hidden = false;
      animarNumero(txtPrecioUSD, res.precio_estimado_usd, formatearUSD);
      txtPrecioPEN.textContent = formatearPEN(res.precio_estimado_usd);
      document.getElementById('rango-min').textContent = formatearUSD(res.rango_min_usd);
      document.getElementById('rango-max').textContent = formatearUSD(res.rango_max_usd);
      txtRango.textContent = `Rango estimado: ${formatearUSD(res.rango_min_usd)} — ${formatearUSD(res.rango_max_usd)} (error medio del modelo: ±${res.error_pct} %)`;
      avisoFueraRango.hidden = !res.fuera_de_rango;
      avisoUbicacion.hidden = res.ubicacion_basada_en === 'distrito';
      avisoUbicacion.textContent = TEXTO_UBICACION[res.ubicacion_basada_en] ?? '';

      ultimaPrediccion = {
        ...datos,
        precio_estimado_usd: res.precio_estimado_usd,
        version_modelo: res.version_modelo,
      };

      await Promise.all([
        renderizarImpacto(datos, res.precio_estimado_usd),
        renderizarGraficoSensibilidad(datos, res.precio_estimado_usd),
        cargarComparables(datos),
      ]);
      guardarEnApi(ultimaPrediccion);
    } catch (err) {
      pintarErrores(form, { superficie_m2: err.message || 'No se pudo calcular el precio.' });
    } finally {
      btnPredecir.disabled = false;
      btnPredecir.replaceChildren(...nodosOriginales);
    }
  }

  // El precio sube hasta su valor: se nota que la respuesta es nueva. Con "reducir movimiento" no hay animación.
  function animarNumero(elemento, destino, formatear) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      elemento.textContent = formatear(destino);
      return;
    }
    const inicio = performance.now();
    const paso = (ahora) => {
      const avance = Math.min(1, (ahora - inicio) / DURACION_ANIMACION_MS);
      const suavizado = 1 - (1 - avance) ** 3;
      elemento.textContent = formatear(Math.round(destino * suavizado));
      if (avance < 1) requestAnimationFrame(paso);
    };
    requestAnimationFrame(paso);
  }

  async function renderizarImpacto(datos, precioBase) {
    const lista = document.getElementById('explicacion-precio');
    lista.replaceChildren();
    const efectos = await explicarPrecio(datos, precioBase);
    const mayor = Math.max(...efectos.map((e) => Math.abs(e.diferencia_usd)), 1);

    for (const { etiqueta: texto, diferencia_usd } of efectos) {
      const sube = diferencia_usd >= 0;
      const fila = document.createElement('li');
      fila.className = 'ip-impacto__fila';

      const nombre = document.createElement('span');
      nombre.className = 'ip-impacto__nombre';
      nombre.textContent = texto;

      const pista = document.createElement('span');
      pista.className = 'ip-impacto__pista';
      const barra = document.createElement('span');
      barra.className = `ip-impacto__barra ${sube ? 'sube' : 'baja'}`;
      barra.style.width = `${Math.max(4, (Math.abs(diferencia_usd) / mayor) * 100)}%`;
      pista.append(barra);

      const valor = document.createElement('span');
      valor.className = `ip-impacto__valor ${sube ? 'sube' : 'baja'}`;
      valor.textContent = `${sube ? '+' : '−'}${formatearUSD(Math.abs(diferencia_usd))}`;

      fila.append(nombre, pista, valor);
      lista.append(fila);
    }
  }

  async function cargarComparables(datos) {
    const caja = document.getElementById('comparables-prediccion');
    const lista = document.getElementById('lista-comparables');
    caja.hidden = true;
    lista.replaceChildren();
    try {
      const { items } = await api(
        `/inmuebles/comparables?zona=${encodeURIComponent(datos.zona)}&superficie_m2=${encodeURIComponent(datos.superficie_m2)}`,
      );
      for (const inmueble of items) {
        const columna = document.createElement('div');
        columna.className = 'col-12 col-md-6';
        columna.append(crearCardInmueble(inmueble));
        lista.append(columna);
      }
      caja.hidden = items.length === 0;
    } catch {
      // los parecidos son un extra: si fallan, la estimación se ve igual
    }
  }

  // Curva de sensibilidad: precio estimado según la superficie, para la zona elegida
  async function renderizarGraficoSensibilidad(datosBase, precioUsuario) {
    const caja = document.getElementById('grafico-sensibilidad');
    caja.replaceChildren();

    const titulo = document.createElement('h3');
    titulo.className = 'ip-titulo-bloque';
    titulo.textContent = `Curva de sensibilidad · zona ${ETIQUETAS[datosBase.zona] ?? datosBase.zona}`;
    const subtitulo = document.createElement('p');
    subtitulo.className = 'ip-nota';
    subtitulo.textContent = `${datosBase.num_habitaciones} hab., ${datosBase.num_banos} baños, año ${datosBase.anio_construccion}: precio según la superficie.`;
    caja.append(titulo, subtitulo);

    const puntos = await Promise.all(
      PUNTOS_SUPERFICIE.map(async (m2) => {
        const r = await predecirPrecio({ ...datosBase, superficie_m2: m2 });
        return { x: m2, y: r.precio_estimado_usd };
      }),
    );

    const ancho = 460;
    const alto = 180;
    const pad = { top: 16, right: 20, bottom: 28, left: 70 };
    const w = ancho - pad.left - pad.right;
    const h = alto - pad.top - pad.bottom;
    const minX = PUNTOS_SUPERFICIE[0];
    const maxX = PUNTOS_SUPERFICIE.at(-1);
    const minY = Math.min(...puntos.map((p) => p.y), precioUsuario) * 0.9;
    const maxY = Math.max(...puntos.map((p) => p.y), precioUsuario) * 1.05;
    const escX = (x) => pad.left + ((Math.min(Math.max(x, minX), maxX) - minX) / (maxX - minX)) * w;
    const escY = (y) => pad.top + h - ((y - minY) / (maxY - minY || 1)) * h;

    const NS = 'http://www.w3.org/2000/svg';
    const nodo = (tipo, atributos, texto) => {
      const el = document.createElementNS(NS, tipo);
      for (const [clave, valor] of Object.entries(atributos)) el.setAttribute(clave, valor);
      if (texto !== undefined) el.textContent = texto;
      return el;
    };

    const svg = nodo('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'ip-svg w-100', role: 'img', 'aria-label': 'Curva del precio estimado según la superficie' });

    for (const fraccion of [0, 0.5, 1]) {
      const valor = minY + (maxY - minY) * fraccion;
      const y = escY(valor);
      svg.append(
        nodo('line', { x1: pad.left, x2: ancho - pad.right, y1: y, y2: y, class: 'ip-svg-guia' }),
        nodo('text', { x: pad.left - 6, y: y + 4, 'text-anchor': 'end', class: 'ip-svg-texto' }, formatearUSD(Math.round(valor))),
      );
    }
    for (const m2 of [40, 120, 200, 300, 400]) {
      svg.append(nodo('text', { x: escX(m2), y: alto - 6, 'text-anchor': 'middle', class: 'ip-svg-texto' }, `${m2} m²`));
    }

    const trazo = puntos.map((p, i) => `${i === 0 ? 'M' : 'L'} ${escX(p.x).toFixed(1)} ${escY(p.y).toFixed(1)}`).join(' ');
    svg.append(nodo('path', { d: trazo, class: 'ip-svg-linea' }));

    const dentro = datosBase.superficie_m2 >= minX && datosBase.superficie_m2 <= maxX;
    if (dentro) {
      svg.append(nodo('circle', { cx: escX(datosBase.superficie_m2), cy: escY(precioUsuario), r: 6, class: 'ip-svg-punto' }));
    }
    caja.append(svg);

    const nota = document.createElement('p');
    nota.className = 'ip-nota mb-0';
    nota.textContent = dentro
      ? `Punto naranja: tu inmueble (${datosBase.superficie_m2} m² → ${formatearUSD(precioUsuario)}).`
      : `Tu inmueble (${datosBase.superficie_m2} m²) supera el rango típico del gráfico (${minX}–${maxX} m²).`;
    caja.append(nota);
  }

  async function guardarEnApi(prediccion) {
    try {
      await api('/predicciones', { metodo: 'POST', datos: prediccion });
      await cargarHistorial();
    } catch {
      // Si falla el guardado remoto no interrumpe la predicción local
    }
  }

  async function cargarHistorial() {
    try {
      const { items } = await api('/predicciones/mias');
      contHistorial.replaceChildren();
      if (items.length === 0) {
        contHistorial.textContent = 'Aún no hay consultas.';
        return;
      }

      const lista = document.createElement('div');
      lista.className = 'list-group list-group-flush';
      for (const p of items.slice(0, 5)) {
        const item = document.createElement('div');
        item.className = 'list-group-item ip-historial__fila';

        const info = document.createElement('div');
        const titulo = document.createElement('strong');
        titulo.className = 'd-block';
        titulo.textContent = `${p.superficie_m2} m² · ${p.num_habitaciones} hab. · ${p.num_banos ?? '—'} baños · ${etiqueta(p.zona)}`;
        const sub = document.createElement('small');
        sub.className = 'text-secondary';
        sub.textContent = [p.distrito, `año ${p.anio_construccion}`].filter(Boolean).join(' · ');
        info.append(titulo, sub);

        const precio = document.createElement('span');
        precio.className = 'ip-pastilla ip-pastilla--precio';
        precio.textContent = formatearUSD(p.precio_estimado_usd);

        item.append(info, precio);
        lista.append(item);
      }
      contHistorial.append(lista);
    } catch {
      contHistorial.textContent = 'No se pudo cargar el historial.';
    }
  }
}
