// Barra de navegación y pie de página: lo que comparten todas las pantallas
import { renderFooter } from './footer.js';
import { renderNavbar } from './navbar.js';

export function iniciarLayout() {
  renderNavbar();
  renderFooter();
}
