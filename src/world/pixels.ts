/**
 * Ein kleines Pixel-Raster zum Zeichnen von Sprites im Code.
 * - speichert nur Palettenindizes (0 = durchsichtig) → es kann gar keine Farbe
 *   außerhalb von resurrect-64 entstehen
 * - zeichnet ohne Glättung (Polygone nach Pixelmitte)
 * - kann die selektive Outline (Styleguide Abschnitt 4) automatisch setzen
 * Reine Daten, kein DOM – deshalb im Test prüfbar. `toCanvas()` ist der einzige DOM-Teil.
 */
import { C, PALETTE, mixRgb, nearestIndex, paletteIndex, toRgb } from './palette';

const DARK = toRgb(C.b0);
const outlineCache = new Map<number, number>();

/** Outline-Farbe (Palettenindex + 1) für eine Flächenfarbe; `lit` = Lichtseite → heller. Gemerkt, weil sie nur davon abhängt. */
function outlineColor(src: number, lit: boolean): number {
  const k = src * 2 + (lit ? 1 : 0);
  let v = outlineCache.get(k);
  if (v === undefined) {
    v = nearestIndex(mixRgb(toRgb(PALETTE[src - 1]), DARK, lit ? 0.45 : 0.7)) + 1;
    outlineCache.set(k, v);
  }
  return v;
}

export class PixelGrid {
  readonly data: Uint8Array;

  constructor(
    readonly w: number,
    readonly h: number,
  ) {
    this.data = new Uint8Array(w * h);
  }

  /** Palettenindex + 1 (0 = durchsichtig) */
  get(x: number, y: number): number {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return 0;
    return this.data[y * this.w + x];
  }

  /** Farbe als '#rrggbb' oder null */
  colorAt(x: number, y: number): string | null {
    const v = this.get(x, y);
    return v === 0 ? null : PALETTE[v - 1];
  }

  set(x: number, y: number, color: string | null): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.data[y * this.w + x] = color === null ? 0 : paletteIndex(color) + 1;
  }

  rect(x: number, y: number, w: number, h: number, color: string | null): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, color);
  }

  /** Waagerechte Linie von x0 bis x1 (einschließlich) */
  hline(x0: number, x1: number, y: number, color: string | null): void {
    for (let x = x0; x <= x1; x++) this.set(x, y, color);
  }

  /**
   * Füllt ein Polygon. Ein Pixel gehört dazu, wenn seine Mitte drin liegt –
   * bei 2:1-Kanten und ganzzahligen Ecken ist das immer eindeutig (keine Lücken, keine Doppelungen).
   * Mit `clip` werden nur Pixel gesetzt, die dort nicht durchsichtig sind.
   */
  poly(pts: [number, number][], color: string, clip?: PixelGrid): void {
    const idx = paletteIndex(color) + 1;
    for (let y = 0; y < this.h; y++) {
      const cy = y + 0.5;
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        if ((y0 <= cy && y1 > cy) || (y1 <= cy && y0 > cy)) {
          xs.push(x0 + ((cy - y0) / (y1 - y0)) * (x1 - x0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        const from = Math.ceil(xs[k] - 0.5);
        const to = Math.ceil(xs[k + 1] - 0.5) - 1;
        for (let x = from; x <= to; x++) {
          if (x >= 0 && x < this.w && (!clip || clip.get(x, y) !== 0)) this.data[y * this.w + x] = idx;
        }
      }
    }
  }

  /** Gefüllte Ellipse (Mittelpunkt cx, cy; Halbachsen rx, ry) */
  ellipse(cx: number, cy: number, rx: number, ry: number, color: string): void {
    const idx = paletteIndex(color) + 1;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const dx = (x + 0.5 - cx) / rx;
        const dy = (y + 0.5 - cy) / ry;
        if (dx * dx + dy * dy <= 1) this.data[y * this.w + x] = idx;
      }
    }
  }

  /** Legt `other` an Position (dx, dy) darüber. Durchsichtige Pixel bleiben unberührt. */
  blit(other: PixelGrid, dx: number, dy: number): void {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const v = other.data[y * other.w + x];
        if (v === 0) continue;
        const tx = x + dx;
        const ty = y + dy;
        if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) continue;
        this.data[ty * this.w + tx] = v;
      }
    }
  }

  /**
   * Selektive Outline: Jeder durchsichtige Pixel neben einer Fläche bekommt eine
   * dunklere Variante von deren Farbe. Auf der Lichtseite (links/oben) fällt sie
   * heller aus als auf der Schattenseite (rechts/unten). Kein reines Schwarz –
   * Zielfarbe ist immer das dunkelste Violett der Palette.
   * Wirkt nur im Raster; wer Rand braucht, lässt 1 px Platz.
   */
  outline(): void {
    const todo: [number, number, number][] = [];
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (this.get(x, y) !== 0) continue;
        // Nachbarn, die Fläche sind: unten/rechts → wir liegen auf der Lichtseite der Fläche
        const lit = this.get(x, y + 1) || this.get(x + 1, y);
        const shade = this.get(x, y - 1) || this.get(x - 1, y);
        const src = lit || shade;
        if (!src) continue;
        todo.push([x, y, outlineColor(src, !!lit)]);
      }
    }
    for (const [x, y, v] of todo) this.data[y * this.w + x] = v;
  }

  /** Alle benutzten Palettenfarben */
  usedColors(): Set<string> {
    const s = new Set<string>();
    for (const v of this.data) if (v !== 0) s.add(PALETTE[v - 1]);
    return s;
  }

  toCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.w;
    c.height = this.h;
    const ctx = c.getContext('2d')!;
    const img = ctx.createImageData(this.w, this.h);
    const rgb = PALETTE.map(toRgb);
    for (let i = 0; i < this.data.length; i++) {
      const v = this.data[i];
      if (v === 0) continue;
      const [r, g, b] = rgb[v - 1];
      img.data[i * 4] = r;
      img.data[i * 4 + 1] = g;
      img.data[i * 4 + 2] = b;
      img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c;
  }
}
