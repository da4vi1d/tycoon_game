/**
 * UI-Skalierung: Ein „UI-Pixel“ (--px in style.css) ist immer eine ganze Zahl echter
 * Bildschirmpixel. So bleiben Rahmen und die Pixel-Schrift scharf – auch bei
 * Windows-Skalierung 125 % (devicePixelRatio 1,25).
 */

/** Wie viele Bildschirmpixel ein UI-Pixel hat: Full HD → 1, 4K → 2 (gleiche Regel wie der Weltzoom) */
export function deviceUiPixels(fensterBreite: number, dpr: number): number {
  const echtePixel = fensterBreite * dpr;
  return Math.min(4, Math.max(1, Math.floor((echtePixel + 400) / 1450)));
}

/** Größe eines UI-Pixels in CSS-Pixeln (kann bei 125 % krumm aussehen, ist aber genau ganze Bildschirmpixel) */
export function cssPixelSize(fensterBreite: number, dpr: number): number {
  return deviceUiPixels(fensterBreite, dpr) / dpr;
}

/** Setzt --px am <html> und hält es bei Fenster-/Zoomänderungen aktuell */
export function bindUiScale(root: HTMLElement = document.documentElement): void {
  const apply = () => root.style.setProperty('--px', `${cssPixelSize(window.innerWidth, window.devicePixelRatio || 1)}px`);
  apply();
  addEventListener('resize', apply);
}
