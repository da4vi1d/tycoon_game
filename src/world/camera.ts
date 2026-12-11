/**
 * Kamera: verschieben und zoomen. Reine Mathe, kein PixiJS.
 *
 * Alles wird in ECHTEN BILDSCHIRMPIXELN gerechnet (CSS-Pixel × devicePixelRatio, Styleguide
 * Abschnitt 1): Der Zoom ist eine ganze Zahl (1×, 2×, 3× …) = so viele Bildschirmpixel pro
 * Spritepixel, und die Verschiebung ist immer ganzzahlig. So bleibt jedes Pixel scharf.
 */
import type { Rect } from './layout';

export const MIN_ZOOM = 1;
export const MAX_ZOOM = 6;

/**
 * Startzoom je nach Bildschirmbreite (in Bildschirmpixeln). Richtwert Styleguide:
 * 4K → 2× (30 Kacheln Bildbreite), Full-HD und kleiner → 1×.
 */
export function defaultZoom(viewWidthDevicePx: number): number {
  return clamp(Math.floor(viewWidthDevicePx / 1700), MIN_ZOOM, MAX_ZOOM);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export class Camera {
  /** Bildschirmpixel pro Spritepixel (immer ganzzahlig) */
  zoom = 1;
  /** Weltpunkt (Spritepixel), der in der Bildmitte liegt */
  cx = 0;
  cy = 0;
  /** Größe der Ansicht in Bildschirmpixeln */
  viewW = 1;
  viewH = 1;
  /** Bis wohin man schieben darf (Weltpixel) */
  limits: Rect = { x0: -1000, y0: -1000, x1: 1000, y1: 1000 };

  setView(w: number, h: number): void {
    this.viewW = Math.max(1, Math.round(w));
    this.viewH = Math.max(1, Math.round(h));
    this.clampCenter();
  }

  setLimits(r: Rect): void {
    this.limits = r;
    this.clampCenter();
  }

  /** Ansicht um (dx, dy) Bildschirmpixel verschieben (Ziehen mit der Maus) */
  panScreen(dx: number, dy: number): void {
    this.cx -= dx / this.zoom;
    this.cy -= dy / this.zoom;
    this.clampCenter();
  }

  /** Verschiebung in Weltpixeln (Tastatur) */
  panWorld(dx: number, dy: number): void {
    this.cx += dx;
    this.cy += dy;
    this.clampCenter();
  }

  /** Auf `zoom` zoomen; der Weltpunkt unter (ax, ay) (Bildschirmpixel) bleibt, wo er ist. */
  zoomTo(zoom: number, ax = this.viewW / 2, ay = this.viewH / 2): void {
    const z = clamp(Math.round(zoom), MIN_ZOOM, MAX_ZOOM);
    if (z === this.zoom) return;
    const w = this.screenToWorld(ax, ay);
    this.zoom = z;
    this.cx = w.x - (ax - this.viewW / 2) / z;
    this.cy = w.y - (ay - this.viewH / 2) / z;
    this.clampCenter();
  }

  centerOn(x: number, y: number): void {
    this.cx = x;
    this.cy = y;
    this.clampCenter();
  }

  /** Position des Welt-Containers in Bildschirmpixeln – immer ganzzahlig */
  offset(): { x: number; y: number } {
    return {
      x: Math.round(this.viewW / 2 - this.cx * this.zoom),
      y: Math.round(this.viewH / 2 - this.cy * this.zoom),
    };
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const o = this.offset();
    return { x: (sx - o.x) / this.zoom, y: (sy - o.y) / this.zoom };
  }

  private clampCenter(): void {
    this.cx = clamp(this.cx, this.limits.x0, this.limits.x1);
    this.cy = clamp(this.cy, this.limits.y0, this.limits.y1);
  }
}
