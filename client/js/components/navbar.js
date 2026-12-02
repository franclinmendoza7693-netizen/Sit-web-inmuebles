/**
 * InmoPredict — Barra de navegación según rol y sesión, con selector de tema
 */
import { ROL_ADMIN } from '/shared/contrato.js';
import { estaAutenticado, obtenerUsuario, cerrarSesion } from '../auth.js';
import { guardarTema, leerTema } from '../utils/preferencias.js';

const LOGO = `
  <svg class="ip-logo" viewBox="0 0 32 32" width="34" height="34" aria-hidden="true" focusable="false">
    <rect width="32" height="32" rx="9" fill="var(--ip-color-acento)"/>
    <path d="M16 6.5 6.5 14.2V25h6.2v-6.4h6.6V25h6.2V14.2z" fill="#fff"/>
    <circle cx="23.6" cy="8.4" r="2.2" fill="#fff" opacity=".9"/>
  </svg>`;

function enlace(href, texto, activo) {
  return `<li class="nav-item"><a class="nav-link${activo ? ' active' : ''}" href="${href}"${activo ? ' aria-current="page"' : ''}>${texto}</a></li>`;
}

export function renderNavbar() {
  const contenedor = document.getElementById('navbar');
  if (!contenedor) return;

  const autenticado = estaAutenticado();
  const usuario = autenticado ? obtenerUsuario() : null;
  const esAdmin = usuario?.rol === ROL_ADMIN;
  const ruta = window.location.pathname;
  const en = (...paginas) => paginas.some((p) => ruta === p);

  const nav = document.createElement('nav');
  nav.className = 'navbar navbar-expand-lg ip-navbar sticky-top';
  nav.setAttribute('aria-label', 'Navegación principal');

  nav.innerHTML = `
    <div class="container">
      <a class="navbar-brand ip-marca" href="/index.html">${LOGO}<span>InmoPredict</span></a>
      <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#menu-nav"
        aria-controls="menu-nav" aria-expanded="false" aria-label="Abrir navegación">
        <i class="bi bi-list" aria-hidden="true"></i>
      </button>

      <div class="collapse navbar-collapse" id="menu-nav">
        <ul class="navbar-nav me-auto mb-2 mb-lg-0">
          ${enlace('/index.html', 'Catálogo', en('/', '/index.html', '/detalle.html'))}
          ${autenticado ? enlace('/predecir.html', 'Estimar precio', en('/predecir.html')) : ''}
          ${autenticado ? enlace('/publicar.html', 'Publicar', en('/publicar.html')) : ''}
          ${autenticado ? enlace('/panel.html', 'Mi panel', en('/panel.html')) : ''}
          ${enlace('/modelo.html', 'El modelo', en('/modelo.html'))}
          ${esAdmin ? enlace('/admin/entrenamiento.html', 'Entrenar modelo', en('/admin/entrenamiento.html')) : ''}
        </ul>

        <div class="d-flex align-items-center gap-2 pt-2 pt-lg-0">
          <button class="btn ip-btn-tema" type="button" id="btn-tema" aria-label="Cambiar a tema oscuro">
            <i class="bi bi-moon-stars" aria-hidden="true"></i>
          </button>
          ${
            autenticado
              ? `
            <div class="dropdown">
              <button class="btn ip-btn-usuario dropdown-toggle d-flex align-items-center gap-2"
                type="button" id="menu-user" data-bs-toggle="dropdown" aria-expanded="false">
                <span class="ip-avatar ip-avatar--sm" id="nav-user-inicial" aria-hidden="true"></span>
                <span id="nav-user-name"></span>
              </button>
              <ul class="dropdown-menu dropdown-menu-end shadow" aria-labelledby="menu-user">
                <li><span class="dropdown-item-text text-secondary small" id="nav-user-rol"></span></li>
                <li><hr class="dropdown-divider"></li>
                <li><a class="dropdown-item" href="/panel.html"><i class="bi bi-grid me-2" aria-hidden="true"></i>Mis inmuebles</a></li>
                <li><a class="dropdown-item" href="/predecir.html"><i class="bi bi-cpu me-2" aria-hidden="true"></i>Estimar precio</a></li>
                <li>
                  <button class="dropdown-item text-danger" type="button" id="btn-logout">
                    <i class="bi bi-box-arrow-right me-2" aria-hidden="true"></i>Salir
                  </button>
                </li>
              </ul>
            </div>`
              : `
            <a href="/login.html" class="btn btn-outline-light btn-sm px-3">Ingresar</a>
            <a href="/registro.html" class="btn btn-light btn-sm px-3 fw-semibold">Registrarme</a>`
          }
        </div>
      </div>
    </div>
  `;

  contenedor.replaceWith(nav);

  // Los datos del usuario se insertan con textContent, nunca con innerHTML
  if (autenticado && usuario) {
    const nombre = usuario.nombres || 'Usuario';
    document.getElementById('nav-user-name').textContent = nombre;
    document.getElementById('nav-user-inicial').textContent = nombre.charAt(0).toUpperCase();
    document.getElementById('nav-user-rol').textContent = `Rol: ${usuario.rol || 'propietario'}`;
    document.getElementById('btn-logout').addEventListener('click', () => cerrarSesion());
  }

  activarSelectorDeTema();
}

function activarSelectorDeTema() {
  const boton = document.getElementById('btn-tema');
  const icono = boton.querySelector('i');

  const pintar = () => {
    const oscuro = leerTema() === 'oscuro';
    icono.className = oscuro ? 'bi bi-sun' : 'bi bi-moon-stars';
    boton.setAttribute('aria-label', oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro');
  };

  boton.addEventListener('click', () => {
    guardarTema(leerTema() === 'oscuro' ? 'claro' : 'oscuro');
    pintar();
  });
  pintar();
}
