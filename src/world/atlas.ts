/**
 * Packt viele kleine Pixelbilder in EINE Textur (weniger Draw-Calls) und liefert PixiJS-Texturen.
 * Einzige Datei neben world.ts, die PixiJS kennt.
 */
import { Rectangle, Texture } from 'pixi.js';
import { PixelGrid } from './pixels';

export interface Frames {
  [name: string]: Texture;
}

/** Einfaches Zeilen-Packen, 1 px Abstand. */
export function packAtlas(items: Record<string, PixelGrid>, maxWidth = 1024): Frames {
  const names = Object.keys(items).sort((a, b) => items[b].h - items[a].h);
  const spots: Record<string, { x: number; y: number }> = {};
  let x = 0;
  let y = 0;
  let rowH = 0;
  let width = 0;
  for (const n of names) {
    const g = items[n];
    if (x + g.w > maxWidth) {
      x = 0;
      y += rowH + 1;
      rowH = 0;
    }
    spots[n] = { x, y };
    x += g.w + 1;
    rowH = Math.max(rowH, g.h);
    width = Math.max(width, x);
  }
  const grid = new PixelGrid(width, y + rowH);
  for (const n of names) grid.blit(items[n], spots[n].x, spots[n].y);
  return framesFromGrid(grid, Object.fromEntries(names.map((n) => [n, new Rectangle(spots[n].x, spots[n].y, items[n].w, items[n].h)])));
}

/** Eine Textur aus einem Raster, in Teilbilder zerlegt */
export function framesFromGrid(grid: PixelGrid, rects: Record<string, Rectangle>): Frames {
  const base = Texture.from(grid.toCanvas());
  base.source.scaleMode = 'nearest';
  const out: Frames = {};
  for (const [name, r] of Object.entries(rects)) out[name] = new Texture({ source: base.source, frame: r });
  return out;
}
