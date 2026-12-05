/**
 * iPhone con la app instalada (iOS 26): a veces la página se queda más corta que la
 * pantalla y abajo sale una franja sin mapa (WebKit 301994 y 301108). Como instalada
 * la app ocupa toda la pantalla, se le da al mapa el alto real de la pantalla.
 */
export function ajustarAltoPantalla(): void {
  const instaladaEnIos = (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (!instaladaEnIos) return;
  document.documentElement.classList.add('app-ios');
  const ajustar = () => {
    const vertical = window.matchMedia('(orientation: portrait)').matches;
    const alto = vertical
      ? Math.max(screen.width, screen.height)
      : Math.min(screen.width, screen.height);
    document.documentElement.style.setProperty('--alto-pantalla', `${Math.max(alto, window.innerHeight)}px`);
  };
  ajustar();
  window.addEventListener('resize', ajustar);
  window.addEventListener('orientationchange', ajustar);
}
