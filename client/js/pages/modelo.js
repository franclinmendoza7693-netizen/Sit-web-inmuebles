// Página pública que explica el modelo y lo prueba en vivo con los casos del enunciado
import { iniciarLayout } from '../components/layout.js';
import { CASOS_ENUNCIADO, TOLERANCIA_ACEPTACION } from '../ml/casos-enunciado.js';
import { leerMetricasModelo } from '../ml/metricas.js';
import { predecirPrecio } from '../ml/prediccion.js';
import { etiqueta, formatearUSD } from '../utils/formato.js';

iniciarLayout();

const CAPAS = [
  { nombre: 'Entradas', nodos: 6 },
  { nombre: 'Capa 1 · ReLU', nodos: 16 },
  { nombre: 'Capa 2 · ReLU', nodos: 8 },
  { nombre: 'Salida', nodos: 1 },
];
const RUTA_CSV = '/assets/data/inmuebles.csv';

document.addEventListener('DOMContentLoaded', () => {
  dibujarRed(document.getElementById('diagrama-red'));
  mostrarMetricas();
  probarCasos();
});

async function mostrarMetricas() {
  try {
    const modelo = await leerMetricasModelo();
    const m = modelo.metricas_test;
    document.getElementById('modelo-version').lastChild.textContent = ` Versión ${modelo.version_modelo}`;
    document.getElementById('m-r2').textContent = String(m.r2).replace('.', ',');
    document.getElementById('m-mae').textContent = formatearUSD(m.mae_usd);
    if (m.error_pct) document.getElementById('m-error-pct').textContent = `${String(m.error_pct).replace('.', ',')} % del precio medio`;
    document.getElementById('l-superficie').textContent = `${modelo.min.superficie_m2} a ${modelo.max.superficie_m2}`;
  } catch {
    // las cifras son informativas: sin ellas la página sigue mostrando la prueba en vivo
  }

  try {
    const csv = await (await fetch(RUTA_CSV)).text();
    const filas = csv.trim().split(/\r?\n/).length - 1;
    document.getElementById('m-filas').textContent = new Intl.NumberFormat('es-PE').format(filas);
  } catch {
    document.getElementById('m-filas').textContent = '2 000';
  }
}

async function probarCasos() {
  const cuerpo = document.getElementById('cuerpo-casos');
  for (const caso of CASOS_ENUNCIADO) {
    const { precio_estimado_usd } = await predecirPrecio(caso);
    const esperado = caso.precio_miles_usd * 1000;
    const diferencia = (precio_estimado_usd - esperado) / esperado;
    const cumple = Math.abs(diferencia) <= TOLERANCIA_ACEPTACION;

    const fila = cuerpo.insertRow();
    const celda = (texto, clase = '') => {
      const td = fila.insertCell();
      td.textContent = texto;
      if (clase) td.className = clase;
      return td;
    };
    celda(`${caso.superficie_m2} m²`);
    celda(caso.num_habitaciones);
    celda(etiqueta(caso.zona));
    celda(caso.anio_construccion);
    celda(formatearUSD(esperado), 'text-end');
    celda(formatearUSD(precio_estimado_usd), 'text-end fw-semibold');
    celda(`${diferencia > 0 ? '+' : ''}${(diferencia * 100).toFixed(1).replace('.', ',')} %`, 'text-end');
    const resultado = celda(cumple ? '✔ Cumple' : '✖ Fuera de ±10 %');
    resultado.classList.add(cumple ? 'ip-ok' : 'ip-mal');
  }
}

// Dibuja la red: cada círculo es una neurona y cada línea, una conexión entre capas
function dibujarRed(contenedor) {
  const NS = 'http://www.w3.org/2000/svg';
  const ancho = 560;
  const alto = 360;
  const margenX = 70;
  const separacionX = (ancho - margenX * 2) / (CAPAS.length - 1);
  const posiciones = CAPAS.map((capa, c) => {
    const paso = (alto - 90) / Math.max(capa.nodos, 1);
    const inicio = 55 + ((alto - 90) - paso * (capa.nodos - 1)) / 2;
    return Array.from({ length: capa.nodos }, (_, n) => ({ x: margenX + c * separacionX, y: inicio + n * paso }));
  });

  const nodo = (tipo, atributos, texto) => {
    const el = document.createElementNS(NS, tipo);
    for (const [clave, valor] of Object.entries(atributos)) el.setAttribute(clave, valor);
    if (texto !== undefined) el.textContent = texto;
    return el;
  };

  const svg = nodo('svg', { viewBox: `0 0 ${ancho} ${alto}`, class: 'ip-svg w-100', role: 'img', 'aria-label': 'Red neuronal de 6 entradas, dos capas ocultas de 16 y 8 neuronas y una salida' });

  for (let c = 0; c < CAPAS.length - 1; c++) {
    for (const origen of posiciones[c]) {
      for (const destino of posiciones[c + 1]) {
        svg.append(nodo('line', { x1: origen.x, y1: origen.y, x2: destino.x, y2: destino.y, class: 'ip-red-enlace' }));
      }
    }
  }
  posiciones.forEach((capa, c) => {
    capa.forEach(({ x, y }) => svg.append(nodo('circle', { cx: x, cy: y, r: c === 1 ? 6 : 8, class: `ip-red-nodo ip-red-nodo--${c}` })));
    svg.append(nodo('text', { x: margenX + c * separacionX, y: 24, 'text-anchor': 'middle', class: 'ip-svg-texto ip-red-etiqueta' }, CAPAS[c].nombre));
    svg.append(nodo('text', { x: margenX + c * separacionX, y: alto - 12, 'text-anchor': 'middle', class: 'ip-svg-texto' }, `${CAPAS[c].nodos} ${CAPAS[c].nodos === 1 ? 'neurona' : 'neuronas'}`));
  });
  contenedor.append(svg);
}
