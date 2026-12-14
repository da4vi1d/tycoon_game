/**
 * Platzhalter-Grafik für die Welt: Bodenkacheln, Wände, Möbel als einfache Iso-Blöcke
 * in Palettenfarben (bis die KI-Grafiken fertig sind, Phase 4).
 *
 * Alles pixelgenau mit 2:1-Kanten, Licht von links oben:
 *   Oberseite = hell · linke Seite = mittel · rechte Seite = dunkel (Styleguide Abschnitt 3).
 * Große Flächen nur aus #2e222f–#7f708a, keine Rollenfarben, keine weißen Wände.
 * Reine Pixeldaten – der Test prüft diese Regeln.
 */
import { UNITS, TILE_H, TILE_W } from './iso';
import { C } from './palette';
import { PixelGrid } from './pixels';
import { BUNK_LIFT, type PropKind, type Rect, type RoomType } from './layout';
import { mulberry32 } from './rng';

export interface Material {
  top: string;
  left: string;
  right: string;
  /** Glanzkante vorn an der Oberseite */
  edge: string;
}

export const MAT = {
  beton: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  rahmen: { top: C.b2, left: C.b1, right: C.b0, edge: C.b3 },
  metall: { top: C.b3, left: C.b2, right: C.b1, edge: C.b4 },
  matratze: { top: C.b3, left: C.b2, right: C.b1, edge: C.b4 },
  decke: { top: '#966c6c', left: '#694f62', right: '#45293f', edge: '#ab947a' },
  kissen: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  porzellan: { top: C.b5, left: C.b4, right: C.b3, edge: C.weiss },
  holz: { top: '#ab947a', left: '#966c6c', right: '#694f62', edge: '#c7dcd0' },
  matratzeDick: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  wolldecke: { top: '#cf657f', left: '#a24b6f', right: '#753c54', edge: '#ed8099' },
  buchRot: { top: '#b33831', left: '#b33831', right: '#6e2727', edge: '#ea4f36' },
  buchGruen: { top: '#239063', left: '#239063', right: '#165a4c', edge: '#1ebc73' },
  buchGelb: { top: '#a2a947', left: '#a2a947', right: '#676633', edge: '#d5e04b' },
  bildschirm: { top: '#0eaf9b', left: '#30e1b9', right: '#0b8a8f', edge: '#8ff8e2' },
  fliese: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  // Wasser: helles Blau aus dem Styleguide (nicht das Wachen-Blau)
  wasser: { top: '#8fd3ff', left: '#8fd3ff', right: '#8fd3ff', edge: '#8ff8e2' },
  // Tanks: tiefes Blau (nicht das Wachen-Blau #4d9be6)
  tank: { top: '#8fd3ff', left: '#4d65b4', right: '#484a77', edge: '#c7dcd0' },
  gelb: { top: '#f9c22b', left: '#a2a947', right: '#676633', edge: '#d5e04b' },
  holzDunkel: { top: '#966c6c', left: '#694f62', right: '#45293f', edge: '#ab947a' },
  buchBlau: { top: '#4d65b4', left: '#4d65b4', right: '#484a77', edge: '#8fd3ff' },
  // Außenwelt: Laub, Stein, Stahl, Fahrzeuge (nie Wachen-Blau, nie Häftlings-Orange)
  laub: { top: '#1ebc73', left: '#239063', right: '#165a4c', edge: '#91db69' },
  laubDunkel: { top: '#239063', left: '#165a4c', right: '#374e4a', edge: '#1ebc73' },
  stein: { top: C.b4, left: C.b3, right: C.b1, edge: C.b5 },
  erde: { top: '#966c6c', left: '#694f62', right: '#45293f', edge: '#ab947a' },
  stahl: { top: C.b4, left: C.b3, right: C.b2, edge: C.b5 },
  stahlDunkel: { top: C.b3, left: C.b2, right: C.b0, edge: C.b4 },
  rot: { top: '#e83b3b', left: '#b33831', right: '#6e2727', edge: '#ea4f36' },
  fenster: { top: '#0b8a8f', left: '#0b5e65', right: '#0b5e65', edge: '#0eaf9b' },
  reifen: { top: C.b2, left: C.b1, right: C.b0, edge: C.b2 },
  // Gefangenenbus: dunkles Blaugrau (nicht #4d9be6)
  bus: { top: C.b3, left: '#484a77', right: '#323353', edge: C.b4 },
  streifen: { top: C.b5, left: C.b4, right: C.b3, edge: C.b5 },
  licht: { top: '#fbff86', left: '#d5e04b', right: '#a2a947', edge: '#fbff86' },
  lichtWeiss: { top: C.weiss, left: C.b5, right: C.b4, edge: C.weiss },
} satisfies Record<string, Material>;

export interface Box {
  /** Ecken in Teileinheiten (1 Kachel = 16), z in Pixeln Höhe */
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  mat: Material;
}

export interface Art {
  grid: PixelGrid;
  /** Lage des Bezugspunkts (x0=0, y0=0, z=0 der ersten Ecke) im Raster */
  ox: number;
  oy: number;
}

const sx = (x: number, y: number) => (x - y) * 2;
const sy = (x: number, y: number, z: number) => x + y - z;

/**
 * Muss Quader a VOR b gezeichnet werden? Ja, wenn a auf mindestens einer Achse ganz auf der
 * hinteren Seite liegt (kleineres x, kleineres y oder darunter) und b auf keiner Achse ganz hinter a.
 * Liegen beide je auf einer Achse hinter dem anderen, überdecken sie sich auf dem Bildschirm nicht –
 * dann ist die Reihenfolge egal.
 */
function behind(a: Box, b: Box): boolean {
  const aFirst = a.x1 <= b.x0 || a.y1 <= b.y0 || a.z1 <= b.z0;
  const bFirst = b.x1 <= a.x0 || b.y1 <= a.y0 || b.z1 <= a.z0;
  return aFirst && !bFirst;
}

/**
 * Zeichenreihenfolge: hinten/unten zuerst. Früher nur nach der Mitte der Grundfläche sortiert –
 * das ging schief, sobald ein Möbel gespiegelt wurde (Hochbett der Südzellen: die Matratze
 * landete über der Decke). Jetzt: echte Abhängigkeiten zuerst, bei Gleichstand wie bisher nach der Mitte.
 */
export function sortBoxes(boxes: Box[]): Box[] {
  const key = (b: Box) => b.x0 + b.x1 + b.y0 + b.y1;
  const rest = [...boxes].sort((a, b) => key(a) - key(b) || a.z0 - b.z0);
  const out: Box[] = [];
  while (rest.length) {
    // erster Quader (in der alten Reihenfolge), vor dem kein anderer verbleibender gezeichnet werden muss
    let i = rest.findIndex((b) => !rest.some((o) => o !== b && behind(o, b)));
    if (i < 0) i = 0; // Zyklus (kommt bei unseren Möbeln nicht vor) → alte Reihenfolge
    out.push(rest.splice(i, 1)[0]);
  }
  return out;
}

/** Zeichnet beliebig viele Quader zu einem Sprite (Tiefenreihenfolge: hinten zuerst). Mit Outline. */
export function renderBoxes(boxes: Box[]): Art {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    for (const x of [b.x0, b.x1]) {
      for (const y of [b.y0, b.y1]) {
        for (const z of [b.z0, b.z1]) {
          minX = Math.min(minX, sx(x, y));
          maxX = Math.max(maxX, sx(x, y));
          minY = Math.min(minY, sy(x, y, z));
          maxY = Math.max(maxY, sy(x, y, z));
        }
      }
    }
  }
  const margin = 1;
  const ox = -minX + margin;
  const oy = -minY + margin;
  const g = new PixelGrid(maxX - minX + 2 * margin, maxY - minY + 2 * margin);
  const P = (x: number, y: number, z: number): [number, number] => [ox + sx(x, y), oy + sy(x, y, z)];

  for (const b of sortBoxes(boxes)) {
    // rechte Seite (Fläche bei x1), linke Seite (Fläche bei y1), Oberseite
    g.poly([P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x1, b.y0, b.z0)], b.mat.right);
    g.poly([P(b.x0, b.y1, b.z1), P(b.x1, b.y1, b.z1), P(b.x1, b.y1, b.z0), P(b.x0, b.y1, b.z0)], b.mat.left);
    // Oberseite: erst ganz in Kantenfarbe, dann 1 px höher in Flächenfarbe (zugeschnitten auf die
    // echte Oberseite) → vorn bleibt ein heller Streifen als Glanzkante
    const top = [P(b.x0, b.y0, b.z1), P(b.x1, b.y0, b.z1), P(b.x1, b.y1, b.z1), P(b.x0, b.y1, b.z1)];
    const mask = new PixelGrid(g.w, g.h);
    mask.poly(top, b.mat.edge);
    g.poly(top, b.mat.edge);
    g.poly(
      top.map(([x, y]) => [x, y - 1] as [number, number]),
      b.mat.top,
      mask,
    );
  }
  g.outline();
  return { grid: g, ox, oy };
}

// ---------- Boden ----------

export type FloorKind = 'draussen' | 'gras' | 'strasse' | 'platz' | 'ruine' | RoomType;

interface FloorStyle {
  base: string;
  /** Kante oben (Lichtseite) */
  light: string;
  /** Kante unten (Schattenseite) */
  dark: string;
  speck: string;
  /** Aufhellung beim Überfahren mit der Maus */
  hover: string;
}

const FLOORS: Record<FloorKind, FloorStyle> = {
  draussen: { base: C.b0, light: C.b1, dark: C.b0, speck: C.b1, hover: C.b0 },
  flur: { base: C.b1, light: C.b2, dark: C.b0, speck: C.b2, hover: C.b1 },
  zelle: { base: C.b2, light: C.b3, dark: C.b1, speck: C.b1, hover: C.b3 },
  aufnahme: { base: '#694f62', light: '#966c6c', dark: '#45293f', speck: '#45293f', hover: '#966c6c' },
  verwaltung: { base: '#694f62', light: '#966c6c', dark: '#45293f', speck: '#45293f', hover: '#966c6c' },
  // Kantine: Beton wie die Zellen, aber mit hellen Krümeln (Fliesen-Eindruck) – Farbe ist noch offen (F9)
  kantine: { base: C.b2, light: C.b3, dark: C.b1, speck: C.b3, hover: C.b3 },
  wachraum: { base: '#694f62', light: '#966c6c', dark: '#45293f', speck: '#45293f', hover: '#966c6c' },
  // Duschen: Beton mit dunkel-türkisen Flecken (Nässe)
  duschen: { base: C.b2, light: C.b3, dark: C.b1, speck: '#0b5e65', hover: C.b3 },
  // Stromraum: Beton mit gelblichen Flecken (Öl), Wasserwerk: Beton mit blauen Flecken
  strom: { base: C.b2, light: C.b3, dark: C.b1, speck: '#a2a947', hover: C.b3 },
  wasser: { base: C.b2, light: C.b3, dark: C.b1, speck: '#4d65b4', hover: C.b3 },
  // Außenwelt: Gras gedämpft dunkelgrün (damit Orange/Blau davor dominieren), Halme sparsam heller
  gras: { base: '#165a4c', light: '#165a4c', dark: '#165a4c', speck: '#239063', hover: '#239063' },
  // Straße: dunkler Asphalt ohne sichtbare Kachelfugen
  strasse: { base: C.b1, light: C.b1, dark: C.b1, speck: C.b2, hover: C.b2 },
  // Basketballplatz: Asphalt mit hellen Linien
  platz: { base: C.b1, light: C.b2, dark: C.b0, speck: C.b2, hover: C.b2 },
  // Hof: mittelgrauer Beton
  hof: { base: C.b3, light: C.b4, dark: C.b2, speck: C.b2, hover: C.b4 },
  // Bibliothek: gedämpfter warmer Teppich
  bibliothek: { base: '#753c54', light: '#a24b6f', dark: '#45293f', speck: '#694f62', hover: '#a24b6f' },
  // Schleuse: Beton, an den Rändern gelb-schwarze Warnmarkierung (dezent)
  schleuse: { base: C.b2, light: C.b3, dark: C.b1, speck: C.b1, hover: C.b3 },
  // Ruine: dunkel, rissig
  ruine: { base: C.b1, light: C.b1, dark: C.b0, speck: C.b2, hover: C.b2 },
};

/** Alle Bodensorten (die Welt baut daraus ihre Kacheln – so fehlt keine) */
export const FLOOR_KINDS = Object.keys(FLOORS) as FloorKind[];

export const FLOOR_VARIANTS = 4;

/** Eine Palettenstufe dunkler (für ranzige Zustände); unbekannte Farben bleiben */
const DIM: Record<string, string> = {
  [C.b1]: C.b0,
  [C.b2]: C.b1,
  [C.b3]: C.b2,
  [C.b4]: C.b3,
  [C.b5]: C.b4,
  '#966c6c': '#694f62',
  '#694f62': '#45293f',
  '#a24b6f': '#753c54',
  '#753c54': '#45293f',
  '#239063': '#165a4c',
};
const dim = (c: string) => DIM[c] ?? c;

/** Linie entlang einer Raute-Achse: axis 'y' = bei gx=f von gy=t0..t1, axis 'x' = bei gy=f von gx=t0..t1 */
function diamondLine(g: PixelGrid, axis: 'x' | 'y', f: number, t0: number, t1: number, color: string, inside: (x: number, y: number) => boolean) {
  for (let i = 0; i <= 32; i++) {
    const t = t0 + ((t1 - t0) * i) / 32;
    const gx = axis === 'y' ? f : t;
    const gy = axis === 'y' ? t : f;
    const px = Math.round(32 + (gx - gy) * 32);
    const py = Math.round((gx + gy) * 16);
    if (inside(px, py)) g.set(px, py, color);
  }
}

/** Riss: kurzer Zickzack aus dunklen Pixeln (2:1 – zwei Schritte seitwärts, einer nach unten) */
function crack(g: PixelGrid, rnd: () => number, color: string, inside: (x: number, y: number) => boolean) {
  let x = 14 + Math.floor(rnd() * 36);
  let y = 8 + Math.floor(rnd() * 14);
  const dir = rnd() < 0.5 ? -1 : 1;
  const len = 5 + Math.floor(rnd() * 5);
  for (let i = 0; i < len; i++) {
    if (inside(x, y) && inside(x - 2, y) && inside(x + 2, y) && inside(x, y - 2) && inside(x, y + 2)) g.set(x, y, color);
    x += dir;
    if (i % 2) y += rnd() < 0.7 ? 1 : 0;
  }
}

/**
 * Eine Bodenkachel 64×32: Raute mit Lichtkante oben, Schattenkante unten und ein paar Krümeln.
 * @param zustand 0 = ranzig (dunkler, mehr Flecken/Risse) … 3 = top (sauber, helle Kante). Die Form bleibt gleich.
 */
export function floorTile(kind: FloorKind, variant: number, hover = false, zustand = 3): PixelGrid {
  const st = FLOORS[kind];
  const z = Math.max(0, Math.min(3, Math.round(zustand)));
  const w = TILE_W;
  const h = TILE_H;
  const g = new PixelGrid(w, h);
  const hw = w / 2;
  const hh = h / 2;
  const base = z === 0 ? dim(st.base) : st.base;
  const light = z === 0 ? base : z === 1 ? st.base : st.light;
  const dark = z === 0 ? dim(st.dark) : st.dark;
  g.poly(
    [
      [hw, 0],
      [w, hh],
      [hw, h],
      [0, hh],
    ],
    hover ? st.hover : base,
  );
  // Kanten (nur oben/unten sichtbar, jeweils 1 px)
  const inside = (x: number, y: number) => g.get(x, y) !== 0;
  const edges: [number, number, string][] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!inside(x, y)) continue;
      if (!inside(x, y - 1)) edges.push([x, y, light]);
      else if (!inside(x, y + 1)) edges.push([x, y, dark]);
    }
  }
  if (!hover || st.hover !== base) for (const [x, y, c] of edges) g.set(x, y, c);
  // Krümel (Variante bestimmt die Lage)
  const rnd = mulberry32(variant * 31 + kind.length * 7 + 3);
  const speckAt = (r: () => number, color: string) => {
    const x = 14 + Math.floor(r() * 36);
    const y = 8 + Math.floor(r() * 16);
    // nur im Inneren, nicht auf Kanten
    if (inside(x, y) && inside(x - 2, y) && inside(x + 2, y) && inside(x, y - 2) && inside(x, y + 2)) g.set(x, y, color);
  };
  for (let i = 0; i < 3; i++) speckAt(rnd, st.speck);

  // Muster je Sorte (ändern die Form nicht)
  const lineCol = C.b5;
  if (kind === 'strasse' && variant % 2 === 1) {
    // gestrichelte Mittellinie entlang der gy-Achse (gx = 0.5), pro Kachel ein Strich
    diamondLine(g, 'y', 0.5, 0.25, 0.75, C.b4, inside);
  } else if (kind === 'platz') {
    if (variant === 0) diamondLine(g, 'y', 0.1, 0, 1, lineCol, inside);
    else if (variant === 1) diamondLine(g, 'x', 0.1, 0, 1, lineCol, inside);
    else if (variant === 3) {
      diamondLine(g, 'y', 0.5, 0.35, 0.65, lineCol, inside);
      diamondLine(g, 'x', 0.5, 0.35, 0.65, lineCol, inside);
    }
  } else if (kind === 'schleuse') {
    // Warnstreifen: gelb/schwarz im Wechsel an einer Kante (je nach Variante eine andere)
    const f = variant % 2 === 0 ? 0.06 : 0.94;
    const axis = variant < 2 ? 'x' : 'y';
    for (let i = 0; i <= 28; i++) {
      const t = 0.1 + (0.8 * i) / 28;
      diamondLine(g, axis, f, t, t, Math.floor(i / 3) % 2 ? C.b0 : '#a2a947', inside);
    }
  } else if (kind === 'gras') {
    // Halme: kleine helle Striche (2 px hoch), sparsam – bei schlechtem Zustand kahle Erde
    const r2 = mulberry32(variant * 53 + 11);
    for (let i = 0; i < 2 + z; i++) {
      const x = 14 + Math.floor(r2() * 36);
      const y = 10 + Math.floor(r2() * 14);
      if (inside(x, y) && inside(x, y - 2) && inside(x, y + 1)) {
        g.set(x, y, '#239063');
        g.set(x, y - 1, r2() < 0.5 ? '#1ebc73' : '#239063');
      }
    }
    if (z <= 1) for (let i = 0; i < (z === 0 ? 4 : 2); i++) speckAt(r2, '#4c3e24');
  }
  {
    // Verschleiß: je schlechter der Zustand, desto mehr Krümel und Risse
    const rz = mulberry32(variant * 97 + kind.length * 13 + 5);
    const dirt = kind === 'gras' ? '#4c3e24' : st.speck;
    for (let i = 0; i < (3 - z) * 2 + (kind === 'ruine' ? 6 : 0); i++) speckAt(rz, dirt);
    const crackCol = base === C.b0 ? C.b1 : C.b0;
    const cracks = kind === 'gras' ? 0 : (kind === 'ruine' ? 3 : 0) + (z === 0 ? 3 : z === 1 ? 1 : 0);
    for (let i = 0; i < cracks; i++) crack(g, rz, crackCol, inside);
  }
  return g;
}

// ---------- Wände ----------

/** Wandhöhe in Pixeln: Cutaway, ≈ halbe Figurhöhe (Styleguide Abschnitt 1) */
export const WALL_H = 20;
/** Wanddicke in Teileinheiten: 4 Einheiten = 8 px Breite im Bild */
export const WALL_T = 4;

/** Material einer Wand je Zustand: 0 = ranzig (dunkler) … 3 = top (wie bisher) */
function wallMat(zustand: number): Material {
  if (zustand >= 2) return MAT.beton;
  if (zustand === 1) return { top: C.b3, left: C.b3, right: C.b1, edge: C.b4 };
  return { top: C.b3, left: C.b2, right: C.b1, edge: C.b3 };
}

/** Eine Stufe dunkler innerhalb des Materials (für Risse und Flecken) */
function darker(c: string, m: Material): string {
  if (c === m.left) return m.right;
  if (c === m.right) return C.b0;
  if (c === m.top) return m.left;
  if (c === m.edge) return m.top;
  return c;
}

/** Schäden an ein fertiges Wand-Sprite malen: Risse, Flecken und abgeplatzte Kanten (nur Zustand 0–2) */
function damage(art: Art, m: Material, zustand: number, seed: number): Art {
  const z = Math.max(0, Math.min(3, Math.round(zustand)));
  if (z >= 3) return art;
  const g = art.grid;
  const rnd = mulberry32(seed);
  const isFace = (c: string | null) => c === m.left || c === m.right;
  const pickFace = (): [number, number] | null => {
    for (let t = 0; t < 40; t++) {
      const x = Math.floor(rnd() * g.w);
      const y = Math.floor(rnd() * g.h);
      if (isFace(g.colorAt(x, y))) return [x, y];
    }
    return null;
  };
  const cracks = z === 2 ? 1 : z === 1 ? 3 : 5;
  for (let i = 0; i < cracks; i++) {
    const p = pickFace();
    if (!p) continue;
    let [x, y] = p;
    for (let k = 0; k < 3 + Math.floor(rnd() * 3); k++) {
      const c = g.colorAt(x, y);
      if (!isFace(c)) break;
      g.set(x, y, darker(c!, m));
      y++;
      if (rnd() < 0.4) x += rnd() < 0.5 ? -1 : 1;
    }
  }
  if (z <= 1) {
    // Flecken
    for (let i = 0; i < (z === 0 ? 8 : 3); i++) {
      const p = pickFace();
      if (p) g.set(p[0], p[1], darker(g.colorAt(p[0], p[1])!, m));
    }
    // abgeplatzte Kante: Glanzkante an einigen Stellen dunkler
    let chips = z === 0 ? 5 : 2;
    for (let t = 0; t < 80 && chips > 0; t++) {
      const x = Math.floor(rnd() * g.w);
      const y = Math.floor(rnd() * g.h);
      if (g.colorAt(x, y) === m.edge) {
        g.set(x, y, m.top);
        chips--;
      }
    }
  }
  return art;
}

/**
 * Wandstück entlang der gx-Achse (liegt auf einer y-Linie): 12 lang, zwischen zwei Pfosten.
 * @param zustand 0 = ranzig (dunkler, Risse, abgeplatzt) … 3 = top
 */
export function wallAlongX(zustand = 3): Art {
  const m = wallMat(zustand);
  return damage(renderBoxes([{ x0: 0, y0: 0, z0: 0, x1: UNITS - WALL_T, y1: WALL_T, z1: WALL_H, mat: m }]), m, zustand, 101);
}

/** Wandstück entlang der gy-Achse */
export function wallAlongY(zustand = 3): Art {
  const m = wallMat(zustand);
  return damage(renderBoxes([{ x0: 0, y0: 0, z0: 0, x1: WALL_T, y1: UNITS - WALL_T, z1: WALL_H, mat: m }]), m, zustand, 202);
}

/** Pfosten an jeder Wandecke bzw. neben jeder Tür */
export function post(zustand = 3): Art {
  const m = wallMat(zustand);
  return damage(renderBoxes([{ x0: 0, y0: 0, z0: 0, x1: WALL_T, y1: WALL_T, z1: WALL_H, mat: m }]), m, zustand, 303);
}

// ---------- Zaun ----------

/** Zaunhöhe in Pixeln (Maschendraht, höher als die Wand) */
export const ZAUN_H = 28;

/** Zaunfeld entlang gx: dünne Streben mit Lücken dazwischen, oben und mittig je ein Draht */
function zaunBoxes(alongX: boolean): Box[] {
  const L = UNITS - WALL_T;
  const boxes: Box[] = [];
  // Maße in (Länge, Quer): Quer-Lage 1..2 (schmal, innerhalb der Wanddicke)
  const bx = (l0: number, l1: number, z0: number, z1: number, mat: Material): Box =>
    alongX ? { x0: l0, y0: 1, z0, x1: l1, y1: 2, z1, mat } : { x0: 1, y0: l0, z0, x1: 2, y1: l1, z1, mat };
  // Streben: 1 Einheit breit, alle 4 Einheiten → 4 px Lücke im Bild
  for (const l of [0, 4, 8, 11]) boxes.push(bx(l, l + 1, 1, ZAUN_H - 2, MAT.stahlDunkel));
  boxes.push(bx(0, L, ZAUN_H - 2, ZAUN_H - 1, MAT.stahl)); // oberer Draht
  boxes.push(bx(0, L, 13, 14, MAT.stahlDunkel)); // mittlerer Draht
  // Stacheldraht: kleine Zacken oben
  for (const l of [2, 6, 10]) boxes.push(bx(l, l + 1, ZAUN_H - 1, ZAUN_H + 1, MAT.stahl));
  return boxes;
}

/** Zaunstück entlang der gx-Achse (gleiches Maß wie wallAlongX) */
export function zaunAlongX(): Art {
  return renderBoxes(zaunBoxes(true));
}

/** Zaunstück entlang der gy-Achse */
export function zaunAlongY(): Art {
  return renderBoxes(zaunBoxes(false));
}

/** Zaunpfosten (gleiches Maß wie post) – dünner Mast mit Kappe */
export function zaunPost(): Art {
  return renderBoxes([
    { x0: 1, y0: 1, z0: 0, x1: 3, y1: 3, z1: ZAUN_H, mat: MAT.stahl },
    { x0: 0, y0: 0, z0: ZAUN_H, x1: 4, y1: 4, z1: ZAUN_H + 1, mat: MAT.stahlDunkel },
  ]);
}

// ---------- Gittertüren ----------

/** Höhe der Gittertür (etwas höher als die Wand) */
export const DOOR_H = 22;

function doorBoxes(alongX: boolean, open: boolean): Box[] {
  const bx = (l0: number, l1: number, z0: number, z1: number, mat: Material, thin = false): Box => {
    const q1 = thin ? 2 : 3; // Gitterstäbe sind dünner als der Rahmen, sonst schließen sich die Lücken
    return alongX ? { x0: l0, y0: 1, z0, x1: l1, y1: q1, z1, mat } : { x0: 1, y0: l0, z0, x1: q1, y1: l1, z1, mat };
  };
  const L = UNITS - WALL_T; // 12 – die Türkante wie ein Wandstück
  const boxes: Box[] = [];
  if (!open) {
    boxes.push(bx(0, L, 0, 2, MAT.stahlDunkel)); // Schwelle
    boxes.push(bx(0, L, DOOR_H - 2, DOOR_H, MAT.stahl)); // oberer Rahmen
    boxes.push(bx(0, 1, 2, DOOR_H - 2, MAT.stahl), bx(L - 1, L, 2, DOOR_H - 2, MAT.stahl)); // Rahmenseiten
    for (const l of [4, 8]) boxes.push(bx(l, l + 1, 2, DOOR_H - 2, MAT.stahlDunkel, true)); // Gitterstäbe
    boxes.push(bx(5, 7, 9, 12, MAT.rot)); // Schloss (Rot ist hier erlaubt)
  } else {
    // aufgeschoben: Flügel steht gefaltet am Anfang der Kante, der Durchgang ist frei
    boxes.push(bx(0, 3, 0, 2, MAT.stahlDunkel));
    boxes.push(bx(0, 3, DOOR_H - 2, DOOR_H, MAT.stahl));
    boxes.push(bx(0, 1, 2, DOOR_H - 2, MAT.stahl), bx(2, 3, 2, DOOR_H - 2, MAT.stahlDunkel));
    boxes.push(bx(L - 1, L, 0, DOOR_H, MAT.stahlDunkel)); // schmaler Rahmen am anderen Ende
  }
  return boxes;
}

/** Gittertür in einer gx-Wandkante (füllt wie wallAlongX genau 12 Einheiten) */
export function doorAlongX(open = false): Art {
  return renderBoxes(doorBoxes(true, open));
}

/** Gittertür in einer gy-Wandkante */
export function doorAlongY(open = false): Art {
  return renderBoxes(doorBoxes(false, open));
}

// ---------- Möbel ----------

const u = (tiles: number) => Math.round(tiles * UNITS);

/**
 * Quader eines Möbelstücks (Einheiten relativ zur oberen Ecke seiner Grundfläche).
 * Wände ragen 2 Einheiten in den Raum (halbe Wanddicke) – Möbel halten deshalb mindestens
 * 3 Einheiten Abstand zur Raumkante, sonst "gehen sie durch die Wand" (der Test prüft das).
 */
/**
 * @param flip nur Hochbett: Kopfende (und damit die Leiter) am anderen y-Ende
 */
/**
 * @param variant Ausbaustufe, wo es eine gibt: Hochbett 0 = blankes Metall, 1 = dicke Matratze, 2 = + Wolldecke;
 *   Regal 0 = mit Büchern, 1 = + Fernseher obendrauf
 */
export function propBoxes(kind: PropKind, rect: Rect, flip = false, variant = 0): Box[] {
  const w = u(rect.x1 - rect.x0);
  const d = u(rect.y1 - rect.y0);
  const m = WALL_T / 2 + 1; // Abstand zur Raumkante
  switch (kind) {
    case 'hochbett': {
      // Kopfende bei kleinem y, Leiter an der Ostseite am Fußende (großes y). `flip` spiegelt das.
      const L = BUNK_LIFT;
      // Ausbau: dickere Matratze (Stufe 1), dazu Wolldecke in warmem Rot (Stufe 2)
      const mt = variant >= 1 ? 2 : 0; // Matratze so viel dicker
      const decke = variant >= 2 ? MAT.wolldecke : MAT.decke;
      const matratze = variant >= 1 ? MAT.matratzeDick : MAT.matratze;
      const x1 = w - m;
      const ly = d - m - 7; // Mitte der Leiter
      const boxes: Box[] = [
        // vier Pfosten
        { x0: m, y0: m, z0: 0, x1: m + 2, y1: m + 2, z1: L + 8, mat: MAT.metall },
        { x0: x1 - 2, y0: m, z0: 0, x1, y1: m + 2, z1: L + 8, mat: MAT.metall },
        { x0: m, y0: d - m - 2, z0: 0, x1: m + 2, y1: d - m, z1: L + 8, mat: MAT.metall },
        { x0: x1 - 2, y0: d - m - 2, z0: 0, x1, y1: d - m, z1: L + 8, mat: MAT.metall },
        // Kopfwand
        { x0: m, y0: m, z0: 3, x1, y1: m + 2, z1: L + 6, mat: MAT.metall },
        // untere Liege
        { x0: m, y0: m, z0: 3, x1, y1: d - m, z1: 5, mat: MAT.metall },
        { x0: m + 1, y0: m + 2, z0: 5, x1: x1 - 1, y1: d - m - 1, z1: 8 + mt, mat: matratze },
        { x0: m + 1, y0: m + 11, z0: 8 + mt, x1: x1 - 1, y1: d - m - 1, z1: 9 + mt, mat: decke },
        { x0: m + 2, y0: m + 3, z0: 8 + mt, x1: x1 - 2, y1: m + 9, z1: 10 + mt, mat: MAT.kissen },
        // obere Liege (hier steht der zweite Häftling, Füße auf BUNK_LIFT)
        { x0: m, y0: m, z0: L - 5, x1, y1: d - m, z1: L - 3, mat: MAT.metall },
        { x0: m + 1, y0: m + 2, z0: L - 3, x1: x1 - 1, y1: d - m - 1, z1: L, mat: matratze },
        { x0: m + 1, y0: m + 11, z0: L, x1: x1 - 1, y1: d - m - 1, z1: L + 1, mat: decke },
        { x0: m + 2, y0: m + 3, z0: L, x1: x1 - 2, y1: m + 9, z1: L + 2, mat: MAT.kissen },
        // Leiter an der Ostseite: zwei Holme und Sprossen
        { x0: x1, y0: ly - 5, z0: 0, x1: x1 + 1, y1: ly - 4, z1: L - 1, mat: MAT.holzDunkel },
        { x0: x1, y0: ly + 4, z0: 0, x1: x1 + 1, y1: ly + 5, z1: L - 1, mat: MAT.holzDunkel },
      ];
      for (const z of [4, 9, 14, 19]) boxes.push({ x0: x1, y0: ly - 4, z0: z, x1: x1 + 1, y1: ly + 4, z1: z + 1, mat: MAT.holz });
      return flip ? boxes.map((b) => ({ ...b, y0: d - b.y1, y1: d - b.y0 })) : boxes;
    }
    case 'klo':
      return [
        { x0: m + 1, y0: m, z0: 0, x1: w - m - 1, y1: m + 4, z1: 12, mat: MAT.porzellan },
        { x0: m + 1, y0: m + 4, z0: 0, x1: w - m - 1, y1: m + 10, z1: 7, mat: MAT.porzellan },
      ];
    case 'tisch':
      return [
        { x0: 1, y0: 1, z0: 0, x1: w - 1, y1: d - 1, z1: 8, mat: MAT.holzDunkel },
        { x0: 0, y0: 0, z0: 8, x1: w, y1: d, z1: 10, mat: MAT.holz },
      ];
    case 'schrank':
      return [{ x0: 0, y0: 0, z0: 0, x1: w, y1: d, z1: 26, mat: MAT.holz }];
    case 'ausgabe':
      // Essensausgabe (ein Stück): Beton-Tresen mit Metallplatte und einem Wärmebehälter
      return [
        { x0: 0, y0: 0, z0: 0, x1: w, y1: d, z1: 12, mat: MAT.beton },
        { x0: 0, y0: 0, z0: 12, x1: w, y1: d, z1: 14, mat: MAT.metall },
        { x0: w / 2 - 6, y0: 2, z0: 14, x1: w / 2 + 6, y1: d - 2, z1: 17, mat: MAT.metall },
      ];
    case 'dusche': {
      // Duschwanne mit Pfütze, Stange an der Rückseite (kleines y), Brausekopf obendrauf
      const cx = w / 2;
      return [
        { x0: m, y0: m, z0: 0, x1: w - m, y1: d - m, z1: 2, mat: MAT.fliese },
        { x0: m + 3, y0: m + 4, z0: 2, x1: w - m - 3, y1: d - m - 2, z1: 3, mat: MAT.wasser },
        { x0: cx - 1, y0: m, z0: 2, x1: cx + 1, y1: m + 2, z1: 36, mat: MAT.metall },
        { x0: cx - 3, y0: m, z0: 34, x1: cx + 3, y1: m + 6, z1: 36, mat: MAT.metall },
      ];
    }
    case 'regal': {
      // Wandregal mit Büchern (Wand bei kleinem y, Bücher vorn), Stufe 1: kleiner Fernseher obendrauf.
      // Es ist höher als die Cutaway-Wand (20 px), damit es auch vor einer vorderen Wand zu sehen ist.
      const boxes: Box[] = [
        { x0: 1, y0: m, z0: 0, x1: w - 1, y1: d, z1: 24, mat: MAT.holzDunkel },
        { x0: 3, y0: d - 1, z0: 14, x1: 7, y1: d, z1: 21, mat: MAT.buchRot },
        { x0: 8, y0: d - 1, z0: 14, x1: 11, y1: d, z1: 20, mat: MAT.buchGruen },
        { x0: 12, y0: d - 1, z0: 5, x1: 15, y1: d, z1: 11, mat: MAT.buchGelb },
      ];
      if (variant >= 1) {
        boxes.push(
          { x0: 3, y0: m, z0: 24, x1: w - 3, y1: d - 1, z1: 34, mat: MAT.rahmen },
          { x0: 4, y0: d - 1, z0: 25, x1: w - 4, y1: d, z1: 33, mat: MAT.bildschirm },
        );
      }
      return flip ? boxes.map((b) => ({ ...b, y0: d - b.y1, y1: d - b.y0 })) : boxes;
    }
    case 'generator': {
      // Stromaggregat: Metallsockel, Gehäuse, Auspuff obendrauf, gelbe Warnkante
      const cx = w / 2;
      return [
        { x0: m, y0: m, z0: 0, x1: w - m, y1: d - m, z1: 3, mat: MAT.rahmen },
        { x0: m + 1, y0: m + 1, z0: 3, x1: w - m - 1, y1: d - m - 1, z1: 20, mat: MAT.metall },
        { x0: m + 1, y0: d - m - 4, z0: 3, x1: w - m - 1, y1: d - m - 1, z1: 6, mat: MAT.gelb },
        { x0: cx - 2, y0: m + 3, z0: 20, x1: cx + 2, y1: m + 7, z1: 28, mat: MAT.rahmen },
      ];
    }
    case 'tank':
      // Wassertank: Standfuß, blauer Körper mit Metallband, Rohr zur Wand
      return [
        { x0: m, y0: m, z0: 0, x1: w - m, y1: d - m, z1: 3, mat: MAT.rahmen },
        { x0: m + 1, y0: m + 1, z0: 3, x1: w - m - 1, y1: d - m - 1, z1: 24, mat: MAT.tank },
        { x0: m, y0: m, z0: 12, x1: w - m, y1: d - m, z1: 14, mat: MAT.metall },
        { x0: w / 2 - 1, y0: 0, z0: 18, x1: w / 2 + 1, y1: m + 1, z1: 21, mat: MAT.metall },
      ];
    case 'tresen':
      return [
        { x0: 0, y0: 0, z0: 0, x1: w, y1: d, z1: 12, mat: MAT.beton },
        { x0: 0, y0: 0, z0: 12, x1: w, y1: d, z1: 14, mat: MAT.rahmen },
      ];
    case 'hantelbank': {
      // Flachbank mit Langhantel auf zwei Ständern (Stange quer zur Bank, Scheiben außen)
      return [
        { x0: 6, y0: 6, z0: 0, x1: 8, y1: 10, z1: 6, mat: MAT.stahlDunkel },
        { x0: w - 8, y0: 6, z0: 0, x1: w - 6, y1: 10, z1: 6, mat: MAT.stahlDunkel },
        { x0: 6, y0: 6, z0: 6, x1: w - 6, y1: 10, z1: 9, mat: MAT.stahl },
        { x0: 14, y0: m, z0: 0, x1: 16, y1: m + 2, z1: 16, mat: MAT.stahlDunkel },
        { x0: 14, y0: d - m - 2, z0: 0, x1: 16, y1: d - m, z1: 16, mat: MAT.stahlDunkel },
        { x0: 14, y0: m, z0: 16, x1: 16, y1: d - m, z1: 17, mat: MAT.stahl },
        { x0: 12, y0: m, z0: 13, x1: 18, y1: m + 1, z1: 20, mat: MAT.rahmen },
        { x0: 12, y0: d - m - 1, z0: 13, x1: 18, y1: d - m, z1: 20, mat: MAT.rahmen },
      ];
    }
    case 'klimmzug':
      // Zwei Pfosten und eine hohe Querstange
      return [
        { x0: 5, y0: 7, z0: 0, x1: 7, y1: 9, z1: 34, mat: MAT.stahlDunkel },
        { x0: w - 7, y0: 7, z0: 0, x1: w - 5, y1: 9, z1: 34, mat: MAT.stahlDunkel },
        { x0: 5, y0: 7, z0: 32, x1: w - 5, y1: 9, z1: 34, mat: MAT.stahl },
      ];
    case 'korb':
      // Pfosten, Brett und roter Ring
      return [
        { x0: 7, y0: m, z0: 0, x1: 9, y1: m + 2, z1: 30, mat: MAT.stahlDunkel },
        { x0: 3, y0: m + 2, z0: 22, x1: 13, y1: m + 3, z1: 34, mat: MAT.stein },
        { x0: 6, y0: m + 3, z0: 23, x1: 10, y1: m + 4, z1: 24, mat: MAT.rot },
        { x0: 6, y0: m + 6, z0: 23, x1: 10, y1: m + 7, z1: 24, mat: MAT.rot },
        { x0: 6, y0: m + 4, z0: 23, x1: 7, y1: m + 6, z1: 24, mat: MAT.rot },
        { x0: 9, y0: m + 4, z0: 23, x1: 10, y1: m + 6, z1: 24, mat: MAT.rot },
      ];
    case 'bank':
      // Sitzbank aus Holz mit Metallbeinen und niedriger Lehne
      return [
        { x0: 5, y0: 5, z0: 0, x1: 7, y1: d - 4, z1: 6, mat: MAT.stahlDunkel },
        { x0: w - 7, y0: 5, z0: 0, x1: w - 5, y1: d - 4, z1: 6, mat: MAT.stahlDunkel },
        { x0: 4, y0: 5, z0: 6, x1: w - 4, y1: d - 4, z1: 8, mat: MAT.holz },
        { x0: 4, y0: 5, z0: 8, x1: w - 4, y1: 6, z1: 14, mat: MAT.holzDunkel },
      ];
    case 'buecherregal': {
      // Hohes Regal mit drei Reihen bunter Bücher
      const books = [MAT.buchRot, MAT.buchGruen, MAT.buchGelb, MAT.buchBlau];
      const boxes: Box[] = [{ x0: 3, y0: 3, z0: 0, x1: w - 3, y1: 9, z1: 26, mat: MAT.holzDunkel }];
      let i = 0;
      for (const z0 of [2, 10, 18]) {
        for (let x = 5; x + 2 <= w - 5; x += 3) {
          const hgt = 5 + ((i * 5) % 3);
          boxes.push({ x0: x, y0: 9, z0, x1: x + 2, y1: 10, z1: z0 + hgt, mat: books[i % books.length] });
          i++;
        }
      }
      return boxes;
    }
    case 'schutt':
      // Kleiner unordentlicher Haufen: Brocken in Grau und Braun
      return [
        { x0: 3, y0: 4, z0: 0, x1: 11, y1: 10, z1: 4, mat: MAT.stein },
        { x0: 8, y0: 8, z0: 0, x1: 13, y1: 13, z1: 3, mat: MAT.erde },
        { x0: 4, y0: 9, z0: 0, x1: 8, y1: 13, z1: 2, mat: MAT.stahlDunkel },
        { x0: 5, y0: 5, z0: 4, x1: 9, y1: 8, z1: 7, mat: MAT.stahlDunkel },
        { x0: 9, y0: 6, z0: 3, x1: 12, y1: 9, z1: 5, mat: MAT.stein },
        { x0: 6, y0: 10, z0: 2, x1: 9, y1: 12, z1: 4, mat: MAT.erde },
      ];
    case 'wachturm':
      // Vier Stützen, Plattform, kleines Häuschen mit Fenstern und Dach (höher als die Wände)
      return [
        { x0: 4, y0: 4, z0: 0, x1: 7, y1: 7, z1: 40, mat: MAT.stahlDunkel },
        { x0: w - 7, y0: 4, z0: 0, x1: w - 4, y1: 7, z1: 40, mat: MAT.stahlDunkel },
        { x0: 4, y0: d - 7, z0: 0, x1: 7, y1: d - 4, z1: 40, mat: MAT.stahlDunkel },
        { x0: w - 7, y0: d - 7, z0: 0, x1: w - 4, y1: d - 4, z1: 40, mat: MAT.stahlDunkel },
        { x0: 4, y0: 4, z0: 18, x1: w - 4, y1: 6, z1: 20, mat: MAT.stahl },
        { x0: 3, y0: 3, z0: 38, x1: w - 3, y1: d - 3, z1: 41, mat: MAT.rahmen },
        { x0: 7, y0: 7, z0: 41, x1: w - 7, y1: d - 7, z1: 56, mat: MAT.beton },
        { x0: 10, y0: d - 7, z0: 46, x1: w - 10, y1: d - 6, z1: 52, mat: MAT.fenster },
        { x0: w - 7, y0: 10, z0: 46, x1: w - 6, y1: d - 10, z1: 52, mat: MAT.fenster },
        { x0: 5, y0: 5, z0: 56, x1: w - 5, y1: d - 5, z1: 59, mat: MAT.rahmen },
      ];
    case 'baum': {
      // Stamm und gestapelte Laubquader; Variante 1 ist ein schmaler Nadelbaum
      const trunk: Box = { x0: 6, y0: 6, z0: 0, x1: 10, y1: 10, z1: 10, mat: MAT.holzDunkel };
      if (variant % 2 === 1) {
        return [
          trunk,
          { x0: 2, y0: 2, z0: 8, x1: 14, y1: 14, z1: 16, mat: MAT.laubDunkel },
          { x0: 4, y0: 4, z0: 16, x1: 12, y1: 12, z1: 23, mat: MAT.laubDunkel },
          { x0: 6, y0: 6, z0: 23, x1: 10, y1: 10, z1: 29, mat: MAT.laub },
        ];
      }
      return [
        trunk,
        { x0: 2, y0: 2, z0: 10, x1: 14, y1: 14, z1: 18, mat: MAT.laubDunkel },
        { x0: 3, y0: 3, z0: 18, x1: 13, y1: 13, z1: 25, mat: MAT.laub },
        { x0: 5, y0: 5, z0: 25, x1: 11, y1: 11, z1: 29, mat: MAT.laub },
      ];
    }
    case 'bus': {
      // Gefangenenbus (2×4 Kacheln, fährt Richtung +y): Blaugrau, vergitterte Fenster, dunkle Räder
      const L = 62;
      const boxes: Box[] = [
        { x0: 2, y0: 2, z0: 4, x1: w - 2, y1: L, z1: 20, mat: MAT.bus },
        { x0: 3, y0: 3, z0: 20, x1: w - 3, y1: L - 1, z1: 22, mat: MAT.rahmen },
        { x0: w - 2, y0: 3, z0: 6, x1: w - 1, y1: L - 1, z1: 8, mat: MAT.streifen },
      ];
      for (const y of [8, 16, 44, 52]) {
        boxes.push({ x0: 0, y0: y, z0: 0, x1: 5, y1: y + 8, z1: 7, mat: MAT.reifen });
        boxes.push({ x0: w - 5, y0: y, z0: 0, x1: w, y1: y + 8, z1: 7, mat: MAT.reifen });
      }
      // Seitenfenster (rechte Seite) mit Gitterstäben, Frontscheibe
      for (const y of [6, 17, 28, 39, 50]) {
        boxes.push({ x0: w - 2, y0: y, z0: 11, x1: w - 1, y1: y + 8, z1: 18, mat: MAT.fenster });
        for (const gy of [y + 2, y + 5]) boxes.push({ x0: w - 1, y0: gy, z0: 11, x1: w, y1: gy + 1, z1: 18, mat: MAT.rahmen });
      }
      boxes.push({ x0: 6, y0: L, z0: 11, x1: w - 6, y1: L + 1, z1: 18, mat: MAT.fenster });
      for (const x of [10, 15, 20]) boxes.push({ x0: x, y0: L + 1, z0: 11, x1: x + 1, y1: L + 2, z1: 18, mat: MAT.rahmen });
      boxes.push({ x0: 4, y0: L, z0: 5, x1: 8, y1: L + 1, z1: 8, mat: MAT.licht }, { x0: w - 8, y0: L, z0: 5, x1: w - 4, y1: L + 1, z1: 8, mat: MAT.licht });
      return boxes;
    }
    case 'polizeiauto': {
      // Streifenwagen (2×3 Kacheln, fährt Richtung +y): dunkel mit hellem Streifen, Lichtbalken rot/weiß
      const L = 46;
      const boxes: Box[] = [
        { x0: 2, y0: 3, z0: 3, x1: w - 2, y1: L, z1: 11, mat: MAT.rahmen },
        { x0: w - 2, y0: 3, z0: 6, x1: w - 1, y1: L, z1: 8, mat: MAT.streifen },
        { x0: 5, y0: 14, z0: 11, x1: w - 5, y1: 35, z1: 19, mat: MAT.rahmen },
        { x0: w - 5, y0: 16, z0: 13, x1: w - 4, y1: 33, z1: 18, mat: MAT.fenster },
        { x0: 7, y0: 35, z0: 13, x1: w - 7, y1: 36, z1: 18, mat: MAT.fenster },
        { x0: 10, y0: 20, z0: 19, x1: 16, y1: 27, z1: 22, mat: MAT.rot },
        { x0: 16, y0: 20, z0: 19, x1: 22, y1: 27, z1: 22, mat: MAT.lichtWeiss },
        { x0: 4, y0: L, z0: 5, x1: 8, y1: L + 1, z1: 8, mat: MAT.licht },
        { x0: w - 8, y0: L, z0: 5, x1: w - 4, y1: L + 1, z1: 8, mat: MAT.licht },
      ];
      for (const y of [8, 34]) {
        boxes.push({ x0: 0, y0: y, z0: 0, x1: 5, y1: y + 8, z1: 7, mat: MAT.reifen });
        boxes.push({ x0: w - 5, y0: y, z0: 0, x1: w, y1: y + 8, z1: 7, mat: MAT.reifen });
      }
      return boxes;
    }
  }
}

/** Möbelstück passend zu seiner Grundfläche (Kacheln). Bezugspunkt = obere Ecke der Grundfläche. */
export function prop(kind: PropKind, rect: Rect, flip = false, variant = 0): Art {
  return renderBoxes(propBoxes(kind, rect, flip, variant));
}
