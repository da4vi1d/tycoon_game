/**
 * Isometrie-Mathe. Kachel 64×32 px (Styleguide Abschnitt 1), Linien 2:1.
 *
 * Gitterkoordinaten (gx, gy):
 *   +gx → auf dem Bildschirm nach rechts unten  (Richtung SE)
 *   +gy → auf dem Bildschirm nach links unten   (Richtung SW)
 * Weltpixel sind die "unskalierten" Spritepixel; die Kamera skaliert ganzzahlig.
 */

export const TILE_W = 64;
export const TILE_H = 32;
/** Teileinheiten pro Kachel für Wände & Möbel: 1 Einheit = (2 px seitlich, 1 px hoch) */
export const UNITS = 16;

/** Gitter → Weltpixel (Position der oberen Spitze der Kachel (gx, gy)); auch für Bruchteile. */
export function gridToWorld(gx: number, gy: number): { x: number; y: number } {
  return { x: (gx - gy) * (TILE_W / 2), y: (gx + gy) * (TILE_H / 2) };
}

/** Weltpixel → Gitter (Bruchteile erlaubt; mit Math.floor wird es eine Kachel). */
export function worldToGrid(x: number, y: number): { gx: number; gy: number } {
  const a = x / (TILE_W / 2);
  const b = y / (TILE_H / 2);
  return { gx: (a + b) / 2, gy: (b - a) / 2 };
}

/** Blickrichtungen der Figuren – Reihenfolge wie im Styleguide */
export const DIRS = ['SE', 'SW', 'NE', 'NW'] as const;
export type Dir = (typeof DIRS)[number];

/** Richtung aus einer Bewegung im Gitter (dgx, dgy). Beide Achsen ≠ 0 → die größere gewinnt. */
export function dirFromGrid(dgx: number, dgy: number): Dir {
  if (Math.abs(dgx) >= Math.abs(dgy)) return dgx >= 0 ? 'SE' : 'NW';
  return dgy >= 0 ? 'SW' : 'NE';
}
