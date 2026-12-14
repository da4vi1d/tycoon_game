/**
 * Pixel-Icons für Leiste und Karten. Jedes Icon ist ein 9×9-Raster aus Text:
 * `#` = Pixel an, `.` = leer. Daraus wird ein SVG (eine Pfad-Zeile pro Pixel-Lauf),
 * gefärbt wird per CSS (`fill: currentColor`). Kein DOM, nur Text – damit testbar.
 */
import type { UpgradeId } from '../game/balance';

export const ICON_SIZE = 9;

export type IconId =
  | 'zellen' | 'versorgung' | 'sicherheit' | 'verwaltung' | 'personal'
  | UpgradeId;

const BITMAPS: Partial<Record<IconId, string[]>> = {
  // Gruppen (Leiste)
  zellen: [
    '#########',
    '#.#.#.#.#',
    '#.#.#.#.#',
    '#.#.#.#.#',
    '#.#.#.#.#',
    '#.#.#.#.#',
    '#.#.#.#.#',
    '#.#.#.#.#',
    '#########',
  ],
  versorgung: [
    '.....###.',
    '....###..',
    '...###...',
    '..#####..',
    '.#####...',
    '...###...',
    '..###....',
    '..##.....',
    '.#.......',
  ],
  sicherheit: [
    '.#######.',
    '#########',
    '#########',
    '#########',
    '#########',
    '.#######.',
    '..#####..',
    '...###...',
    '....#....',
  ],
  verwaltung: [
    '..#####..',
    '..#...#..',
    '#########',
    '#########',
    '####.####',
    '#########',
    '#########',
    '#########',
    '.........',
  ],
  personal: [
    '...###...',
    '..#####..',
    '..#####..',
    '...###...',
    '.#######.',
    '#########',
    '#########',
    '.##...##.',
    '.##...##.',
  ],
  // Upgrades (Karten)
  aufnahme: [
    '.#######.',
    '.#.....#.',
    '.#.###.#.',
    '.#.#.#.#.',
    '.#.###.#.',
    '.#.....#.',
    '.#######.',
    '...###...',
    '..#####..',
  ],
  block: [
    '....#....',
    '...###...',
    '..#####..',
    '.#######.',
    '#########',
    '#.##.##.#',
    '#.##.##.#',
    '#########',
    '#########',
  ],
  duschen: [
    '..#####..',
    '.#######.',
    '#########',
    '.........',
    '.#.#.#.#.',
    '.........',
    '#.#.#.#.#',
    '.........',
    '.#.#.#.#.',
  ],
  generator: [
    '.....###.',
    '....###..',
    '...###...',
    '..#####..',
    '.#####...',
    '...###...',
    '..###....',
    '..##.....',
    '.#.......',
  ],
  pumpe: [
    '....#....',
    '...###...',
    '...###...',
    '..#####..',
    '.#######.',
    '.#######.',
    '.#######.',
    '..#####..',
    '...###...',
  ],
  komfort: [
    '#........',
    '#........',
    '#########',
    '#.......#',
    '#.#####.#',
    '#########',
    '#.......#',
    '#.......#',
    '#.......#',
  ],
  regal: [
    '#########',
    '#.#.##.##',
    '#.#.##.##',
    '#########',
    '#.##.#.##',
    '#.##.#.##',
    '#########',
    '#.......#',
    '#.......#',
  ],
  fernseher: [
    '.#.....#.',
    '..#...#..',
    '#########',
    '#.......#',
    '#.......#',
    '#.......#',
    '#.......#',
    '#########',
    '..#####..',
  ],
  ausruestung: [
    '..#####..',
    '.#######.',
    '#########',
    '#########',
    '#.#####.#',
    '#.......#',
    '#########',
    '.........',
    '.........',
  ],
  kantine: [
    '#.#.#.##.',
    '#.#.#.##.',
    '#.#.#.##.',
    '#######.#',
    '..###..##',
    '..###..##',
    '..###..##',
    '..###..##',
    '..###..##',
  ],
  vertrag: [
    '.#######.',
    '.#.....#.',
    '.#.###.#.',
    '.#.....#.',
    '.#.###.#.',
    '.#.....#.',
    '.#.#...#.',
    '.#######.',
    '.........',
  ],
};

// Das Zellen-Upgrade (Hochbett) hat eine andere Grafik als die Zellen-Gruppe in der Leiste.
const ZELLE_KARTE = [
  '.#######.',
  '.#.....#.',
  '.#######.',
  '.#.....#.',
  '.#######.',
  '.#.....#.',
  '.#######.',
  '.#.....#.',
  '.#.....#.',
];

/** Pfaddaten eines Icons: waagerechte Pixel-Läufe als Rechtecke */
export function iconPath(id: IconId, asCard = false): string {
  const rows = asCard && id === 'zellen' ? ZELLE_KARTE : BITMAPS[id] ?? [];
  let d = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      if (row[x] !== '#') {
        x++;
        continue;
      }
      let w = 0;
      while (row[x + w] === '#') w++;
      d += `M${x} ${y}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return d;
}

export function iconSvg(id: IconId, asCard = false): string {
  return `<svg class="ico" viewBox="0 0 ${ICON_SIZE} ${ICON_SIZE}" aria-hidden="true"><path d="${iconPath(id, asCard)}"/></svg>`;
}

export const ALL_ICON_IDS = Object.keys(BITMAPS) as IconId[];
