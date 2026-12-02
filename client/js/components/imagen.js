// Imagen con respaldo: si la foto no carga, se muestra sin-foto.svg (una sola vez, para no repetir el error)
export const SIN_FOTO = '/assets/img/sin-foto.svg';

export function crearImagen(src, alt, clase = '') {
  const img = document.createElement('img');
  if (clase) img.className = clase;
  img.alt = alt;
  img.loading = 'lazy';
  img.addEventListener('error', () => { img.src = SIN_FOTO; }, { once: true });
  img.src = src || SIN_FOTO;
  return img;
}
