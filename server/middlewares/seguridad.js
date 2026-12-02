// Cabeceras de seguridad (helmet) con su Content-Security-Policy:
// el navegador solo carga lo que sirve este mismo servidor. Las librerías de terceros viven en
// client/assets/vendor, así que no hace falta permitir ninguna CDN.
import helmet from 'helmet';

// TensorFlow.js y tfjs-vis generan código al vuelo y sin 'unsafe-eval' no funcionan:
// el permiso se concede solo a las páginas que los cargan.
const PAGINAS_CON_MODELO = ['/predecir.html', '/publicar.html', '/modelo.html', '/admin/entrenamiento.html'];

const crearCabeceras = (scriptSrc) =>
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc,
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
      },
    },
  });

const estrictas = crearCabeceras(["'self'"]);
const conModelo = crearCabeceras(["'self'", "'unsafe-eval'"]);

export function cabecerasSeguridad(req, res, next) {
  const aplicar = PAGINAS_CON_MODELO.includes(req.path) ? conModelo : estrictas;
  return aplicar(req, res, next);
}
