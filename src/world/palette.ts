/**
 * Die Farbpalette (Resurrect 64) – einzige Quelle: assets/palette/resurrect-64.hex.
 * Alle Grafik im Spiel nimmt Farben nur über diese Datei, nie freie Hex-Werte.
 */
import raw from '../../assets/palette/resurrect-64.hex?raw';

/** Alle 64 Farben als '#rrggbb' (klein geschrieben), in Dateireihenfolge. */
export const PALETTE: readonly string[] = raw
  .split(/\s+/)
  .filter(Boolean)
  .map((h) => '#' + h.toLowerCase());

const INDEX = new Map(PALETTE.map((c, i) => [c, i]));

/** Palettenindex einer Farbe; wirft bei Farben außerhalb der Palette. */
export function paletteIndex(hex: string): number {
  const i = INDEX.get(hex.toLowerCase());
  if (i === undefined) throw new Error(`Farbe ${hex} ist nicht in resurrect-64.hex`);
  return i;
}

export type RGB = [number, number, number];

export function toRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** '#rrggbb' → 0xrrggbb (für PixiJS) */
export function toNumber(hex: string): number {
  return parseInt(hex.slice(1), 16);
}

const PALETTE_RGB = PALETTE.map(toRgb);

/** Mischt a nach b (t = 0 → a, t = 1 → b). */
export function mixRgb(a: RGB, b: RGB, t: number): RGB {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Nächste Palettenfarbe (Index) zu einem beliebigen RGB-Wert. */
export function nearestIndex(rgb: RGB): number {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < PALETTE_RGB.length; i++) {
    const p = PALETTE_RGB[i];
    const d = (p[0] - rgb[0]) ** 2 + (p[1] - rgb[1]) ** 2 + (p[2] - rgb[2]) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return best;
}

/** Rollenfarben sind exklusiv (Styleguide Abschnitt 2) – nur Figuren dürfen sie als Fläche nutzen. */
export const ROLE_COLORS = ['#fb6b1d', '#4d9be6'] as const;

/** Häufig gebrauchte Farben, benannt – damit der Code lesbar bleibt. */
export const C = {
  // Beton-Rampe, dunkel → hell
  b0: '#2e222f',
  b1: '#3e3546',
  b2: '#625565',
  b3: '#7f708a',
  b4: '#9babb2',
  b5: '#c7dcd0',
  weiss: '#ffffff',
  // Rollenfarben
  haeftling: '#fb6b1d',
  wache: '#4d9be6',
  gold: '#f9c22b',
} as const;
