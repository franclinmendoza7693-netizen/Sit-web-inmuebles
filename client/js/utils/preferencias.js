// Preferencias de presentación (moneda, vista y tema). Se guardan en localStorage, que puede estar
// bloqueado (ventana privada): si falla, la página funciona igual con los valores por defecto.
import { MONEDAS, STORAGE, TEMAS, VISTAS } from '/shared/contrato.js';

function leer(clave, validos, defecto) {
  try {
    const valor = localStorage.getItem(clave);
    return validos.includes(valor) ? valor : defecto;
  } catch {
    return defecto;
  }
}

function guardar(clave, valor) {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // sin almacenamiento, la preferencia dura solo mientras la página está abierta
  }
}

export const leerMoneda = () => leer(STORAGE.MONEDA, MONEDAS, 'USD');
export const guardarMoneda = (moneda) => guardar(STORAGE.MONEDA, moneda);

export const leerVista = () => leer(STORAGE.VISTA, VISTAS, 'cuadricula');
export const guardarVista = (vista) => guardar(STORAGE.VISTA, vista);

export function leerTema() {
  const guardado = leer(STORAGE.TEMA, TEMAS, null);
  if (guardado) return guardado;
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'oscuro' : 'claro';
}

export function aplicarTema(tema) {
  document.documentElement.dataset.bsTheme = tema === 'oscuro' ? 'dark' : 'light';
}

export function guardarTema(tema) {
  guardar(STORAGE.TEMA, tema);
  aplicarTema(tema);
}
