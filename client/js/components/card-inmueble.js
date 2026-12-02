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
import { crearImagen } from './imagen.js';

function crearElemento(etiquetaHtml, clase, texto) {
  const elemento = document.createElement(etiquetaHtml);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

function crearDato(icono, texto) {
  const li = crearElemento('li');
  const i = crearElemento('i', `bi ${icono}`);
  i.setAttribute('aria-hidden', 'true');
  li.append(i, document.createTextNode(` ${texto}`));
  return li;
}

function crearEtiquetas(inmueble) {
  const contenedor = crearElemento('div', 'ip-card__etiquetas');
  if (esNuevo(inmueble.fecha_publicacion)) {
    contenedor.append(crearElemento('span', 'ip-chip ip-chip--nuevo', 'Nuevo'));
  }
  if (esBuenPrecio(inmueble.precio_venta_usd, inmueble.precio_estimado_usd)) {
    const diferencia = diferenciaConTasacion(inmueble.precio_venta_usd, inmueble.precio_estimado_usd);
    const chip = crearElemento('span', 'ip-chip ip-chip--precio', `Bajo la tasación ${Math.round(Math.abs(diferencia) * 100)} %`);
    chip.title = 'Piden menos de lo que estima el modelo de IA';
    contenedor.append(chip);
  }
  return contenedor;
}

// modo: 'cuadricula' (vertical) o 'lista' (horizontal). Todos los datos entran con textContent.
// enlace: false deja la tarjeta sin el vínculo al detalle (el panel pone sus propios controles).
export function crearCardInmueble(inmueble, { modo = 'cuadricula', moneda = leerMoneda(), enlace = true } = {}) {
  const card = crearElemento('article', `ip-card${modo === 'lista' ? ' ip-card--lista' : ''}`);

  const foto = crearElemento('div', 'ip-card__foto');
  foto.append(crearImagen(inmueble.foto_principal, inmueble.titulo || 'Propiedad'));
  const tipo = [etiqueta(inmueble.tipo_inmueble), etiqueta(inmueble.zona)].filter(Boolean).join(' · ');
  foto.append(
    crearElemento('span', 'ip-chip ip-chip--tipo', tipo || 'Inmueble'),
    crearElemento('span', 'ip-card__cod', codigoAviso(inmueble.id_inmueble)),
    crearEtiquetas(inmueble),
  );

  const cuerpo = crearElemento('div', 'ip-card__cuerpo');
  const precio = formatearPrecio(inmueble.precio_venta_usd, moneda);
  const ubicacion = [inmueble.distrito, inmueble.provincia].filter(Boolean).join(', ');

  const datos = crearElemento('ul', 'ip-card__datos');
  datos.append(
    crearDato('bi-arrows-angle-expand', `${inmueble.superficie_m2 || 0} m²`),
    crearDato('bi-door-open', `${inmueble.num_habitaciones || 0} hab.`),
    crearDato('bi-droplet', `${inmueble.num_banos || 0} baños`),
    crearDato('bi-calendar3', `${inmueble.anio_construccion || '-'}`),
  );

  const pie = crearElemento('div', 'ip-card__pie');
  const avatar = crearElemento('span', 'ip-avatar ip-avatar--sm', inicial(inmueble.contacto_nombres));
  avatar.setAttribute('aria-hidden', 'true');
  const autor = [inmueble.contacto_nombres, tiempoRelativo(inmueble.fecha_publicacion)].filter(Boolean).join(' · ');
  pie.append(avatar, crearElemento('span', 'ip-card__autor', autor));

  const ubicacionTexto = crearElemento('p', 'ip-card__ubicacion');
  const iconoUbicacion = crearElemento('i', 'bi bi-geo-alt-fill');
  iconoUbicacion.setAttribute('aria-hidden', 'true');
  ubicacionTexto.append(iconoUbicacion, document.createTextNode(` ${ubicacion || 'Sin ubicación'}`));

  cuerpo.append(
    crearElemento('div', 'ip-card__precio', precio.principal),
    crearElemento('div', 'ip-card__precio-alt', precio.secundario),
    crearElemento('h2', 'ip-card__titulo', inmueble.titulo || 'Sin título'),
    ubicacionTexto,
    datos,
    pie,
  );

  if (enlace) {
    const vinculo = crearElemento('a', 'stretched-link');
    vinculo.href = `/detalle.html?id=${inmueble.id_inmueble}`;
    vinculo.setAttribute('aria-label', `Ver detalles de ${inmueble.titulo || 'propiedad'}`);
    cuerpo.append(vinculo);
  }

  card.append(foto, cuerpo);
  return card;
}
