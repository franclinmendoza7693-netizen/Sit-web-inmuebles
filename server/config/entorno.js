// Variables de entorno que el servidor necesita. Se revisan al arrancar: así una configuración
// incompleta se descubre de inmediato y no cuando alguien intenta iniciar sesión.
const EXPIRA_POR_DEFECTO = '2h';
const LARGO_RECOMENDADO_SECRETO = 16;

export function configuracionJwt() {
  return {
    secreto: process.env.JWT_SECRET,
    expira: process.env.JWT_EXPIRA || EXPIRA_POR_DEFECTO,
  };
}

// Devuelve lo que impide arrancar (errores) y lo que conviene corregir (avisos)
export function revisarEntorno() {
  const errores = [];
  const avisos = [];
  const secreto = process.env.JWT_SECRET?.trim();

  if (!secreto) {
    errores.push('Falta JWT_SECRET: es la clave que firma las sesiones.');
  } else if (secreto.length < LARGO_RECOMENDADO_SECRETO) {
    avisos.push(`JWT_SECRET es corta (menos de ${LARGO_RECOMENDADO_SECRETO} caracteres): usa una clave larga y al azar.`);
  }
  return { errores, avisos };
}
