/**
 * Männchen-Generator (Styleguide Abschnitt 5).
 *
 * Eine Figur ist ein Stapel austauschbarer Teile: Hautton · Frisur + Haarfarbe ·
 * Oberteil · Hose · Kopfbedeckung. Die Rolle (Häftling, Wache, Koch) bestimmt
 * Kleidung und Mütze. Jede der 4 Blickrichtungen wird einzeln gezeichnet (nicht
 * gespiegelt), damit das Licht immer von links oben kommt.
 *
 * Reine Pixeldaten (PixelGrid) – kein DOM, keine Grafikbibliothek.
 *
 * Maße (Weltpixel): Sprite 24 × 56, Figur selbst ca. 20 × 40 (die Kochmütze ragt darüber hinaus).
 * Kopf 16 hoch, Körper 24 hoch (≈ 2,5 Kopfhöhen), Standpunkt = FIG_ANCHOR.
 */
import type { Dir } from './iso';
import { C } from './palette';
import { PixelGrid } from './pixels';
import { mulberry32, pick } from './rng';

export const FIG_W = 24;
export const FIG_H = 56;
/** Standpunkt der Figur im Sprite: Mitte, direkt unter den Füßen */
export const FIG_ANCHOR = { x: 12, y: 54 };

export type Role = 'haeftling' | 'wache' | 'koch';
export type HairStyle = 'kahl' | 'kurz' | 'lang' | 'stacheln';
export const HAIR_STYLES: readonly HairStyle[] = ['kahl', 'kurz', 'lang', 'stacheln'];

export interface Appearance {
  role: Role;
  /** Index in SKINS */
  skin: number;
  hairStyle: HairStyle;
  /** Index in HAIRS */
  hair: number;
  /** Schutzausrüstung (nur Wachen): 1 = Weste, 2 = + Helm, 3 = + Schild */
  gear?: number;
}

export type Anim = 'stand' | 'walk';
/** Frames pro Animation (Styleguide: Stehen 2, Laufen 4) */
export const FRAME_COUNT: Record<Anim, number> = { stand: 2, walk: 4 };

// ---------- Farben ----------

interface Ramp {
  hi: string;
  mid: string;
  lo: string;
}

/** Hauttöne aus dem Styleguide, jeweils mit einem dunkleren Schattenton + Mundfarbe */
const SKINS = [
  { mid: '#fdcbb0', lo: '#fca790', mouth: '#cd683d' },
  { mid: '#fca790', lo: '#f68181', mouth: '#9e4539' },
  { mid: '#cd683d', lo: '#9e4539', mouth: '#6e2727' },
  { mid: '#9e4539', lo: '#7a3045', mouth: '#45293f' },
  { mid: '#6e2727', lo: '#45293f', mouth: '#2e222f' },
] as const;
export const SKIN_COUNT = SKINS.length;

/** Haarfarben aus dem Styleguide */
const HAIRS: readonly Ramp[] = [
  { hi: '#625565', mid: '#2e222f', lo: '#2e222f' }, // schwarz
  { hi: '#966c6c', mid: '#4c3e24', lo: '#2e222f' }, // braun
  { hi: '#cd683d', mid: '#9e4539', lo: '#7a3045' }, // rot
  { hi: '#fbff86', mid: '#f9c22b', lo: '#e6904e' }, // blond
  { hi: '#ffffff', mid: '#c7dcd0', lo: '#9babb2' }, // grau
];
export const HAIR_COUNT = HAIRS.length;

/** Rollenkleidung: Oberteil, Hose, Mützenfarben */
const OUTFITS: Record<Role, { top: Ramp; pants: Ramp; hat: Ramp; belt: string; sleeve: number }> = {
  // Häftling: ganzer Overall in der exklusiven Rollenfarbe, kurze Ärmel
  haeftling: {
    top: { hi: '#f79617', mid: '#fb6b1d', lo: '#ea4f36' },
    pants: { hi: '#f79617', mid: '#fb6b1d', lo: '#ea4f36' },
    hat: { hi: '#fb6b1d', mid: '#fb6b1d', lo: '#ea4f36' }, // ungenutzt (keine Mütze)
    belt: '#b33831',
    sleeve: 5,
  },
  // Wache: blaue Uniform, lange Ärmel, Schirmmütze
  wache: {
    top: { hi: '#8fd3ff', mid: '#4d9be6', lo: '#4d65b4' },
    pants: { hi: '#4d65b4', mid: '#484a77', lo: '#323353' },
    hat: { hi: '#4d9be6', mid: '#4d65b4', lo: '#484a77' },
    belt: '#323353',
    sleeve: 8,
  },
  // Koch: weiße Jacke, hohe Kochmütze (Weiß ist nicht exklusiv, die Silhouette trägt die Rolle)
  koch: {
    top: { hi: '#ffffff', mid: '#ffffff', lo: '#c7dcd0' },
    pants: { hi: '#625565', mid: '#3e3546', lo: '#2e222f' },
    hat: { hi: '#ffffff', mid: '#ffffff', lo: '#c7dcd0' },
    belt: '#c7dcd0',
    sleeve: 5,
  },
};

const SHOE: Ramp = { hi: C.b2, mid: C.b1, lo: C.b0 };

// ---------- Maße (Zeilen/Spalten im 24×56-Sprite) ----------

const HEAD_Y = 14; // oberste Kopfzeile
const HEAD_ROWS = 16;
const TORSO_Y = 30;
const TORSO_H = 13;
const LEG_Y = 42; // erste Beinzeile liegt unter dem Rumpf (verdeckt die Lücke beim Auf-und-ab)
const LEG_BOTTOM = 53; // letzte Fußzeile
const ARM_Y = 31;
const ARM_ROWS = 10;

/** Kopfform: Spanne [x0, x1] je Kopfzeile (abgerundete Ecken, 14 breit) */
function headSpan(r: number): [number, number] {
  if (r === 0 || r === 15) return [7, 16];
  if (r === 1 || r === 14) return [6, 17];
  return [5, 18];
}

/** Rechteck mit Licht von links: linke Spalte hell, rechtes Viertel dunkel, Rest mittel */
function shadeRect(g: PixelGrid, x: number, y: number, w: number, h: number, ramp: Ramp): void {
  const darkCols = Math.max(1, Math.round(w / 4));
  for (let i = 0; i < w; i++) {
    const col = i === 0 && w >= 3 ? ramp.hi : i >= w - darkCols ? ramp.lo : ramp.mid;
    g.rect(x + i, y, 1, h, col);
  }
}

// ---------- Pose ----------

interface Pose {
  /** Beine: Anheben (px) und seitlicher Versatz in Blickrichtung, links/rechts */
  legLiftL: number;
  legLiftR: number;
  legDxL: number;
  legDxR: number;
  /** Arme: senkrechter Versatz */
  armDyL: number;
  armDyR: number;
  /** Oberkörper hoch/runter (Gehen: wippt auf den "Passier"-Frames) */
  bob: number;
  /** Nur der Kopf rutscht runter (Atmen im Stehen) */
  headDy: number;
}

// Gehzyklus: linkes Bein vor · rechtes Bein schwingt durch · rechtes Bein vor · linkes schwingt durch
const WALK: Pose[] = [
  { legLiftL: 0, legLiftR: 2, legDxL: 1, legDxR: -1, armDyL: -1, armDyR: 1, bob: 0, headDy: 0 },
  { legLiftL: 0, legLiftR: 1, legDxL: 0, legDxR: 0, armDyL: 0, armDyR: 0, bob: -1, headDy: 0 },
  { legLiftL: 2, legLiftR: 0, legDxL: -1, legDxR: 1, armDyL: 1, armDyR: -1, bob: 0, headDy: 0 },
  { legLiftL: 1, legLiftR: 0, legDxL: 0, legDxR: 0, armDyL: 0, armDyR: 0, bob: -1, headDy: 0 },
];
const STAND: Pose[] = [
  { legLiftL: 0, legLiftR: 0, legDxL: 0, legDxR: 0, armDyL: 0, armDyR: 0, bob: 0, headDy: 0 },
  { legLiftL: 0, legLiftR: 0, legDxL: 0, legDxR: 0, armDyL: 0, armDyR: 0, bob: 0, headDy: 1 },
];

// ---------- Teile zeichnen ----------

function drawLegs(g: PixelGrid, a: Appearance, pose: Pose, s: number): void {
  const pants = OUTFITS[a.role].pants;
  const legs: [number, number, number][] = [
    [7, pose.legLiftL, pose.legDxL * s],
    [13, pose.legLiftR, pose.legDxR * s],
  ];
  for (const [x0, lift, dx] of legs) {
    const bottom = LEG_BOTTOM - lift;
    const h = bottom - LEG_Y + 1;
    shadeRect(g, x0 + dx, LEG_Y, 4, h, pants);
    shadeRect(g, x0 + dx, bottom - 1, 4, 2, SHOE); // Schuhe
  }
}

function drawArms(g: PixelGrid, a: Appearance, pose: Pose): void {
  const outfit = OUTFITS[a.role];
  const skin = SKINS[a.skin];
  const arms: [number, number, number][] = [
    [4, pose.armDyL, 0], // links: hell + mittel
    [18, pose.armDyR, 1], // rechts: mittel + dunkel
  ];
  for (const [x0, dy, right] of arms) {
    const y0 = ARM_Y + pose.bob + dy;
    for (let i = 0; i < 2; i++) {
      const isRight = right === 1;
      const sleeveCol = isRight ? (i === 1 ? outfit.top.lo : outfit.top.mid) : i === 0 ? outfit.top.hi : outfit.top.mid;
      const skinCol = isRight && i === 1 ? skin.lo : skin.mid;
      g.rect(x0 + i, y0, 1, outfit.sleeve, sleeveCol);
      g.rect(x0 + i, y0 + outfit.sleeve, 1, ARM_ROWS - outfit.sleeve, skinCol);
    }
  }
}

function drawTorso(g: PixelGrid, a: Appearance, pose: Pose, front: boolean, s: number): void {
  const o = OUTFITS[a.role];
  const y = TORSO_Y + pose.bob;
  shadeRect(g, 6, y, 12, TORSO_H, o.top);
  // Gürtel / Saum
  g.hline(6, 17, y + TORSO_H - 3, o.belt);
  if (!front) return;
  const fx = s; // Details wandern leicht zur Blickrichtung
  if (a.role === 'haeftling') {
    // Brusttasche + Knopfleiste des Overalls
    g.rect(8 + fx, y + 3, 3, 3, o.top.lo);
    g.rect(8 + fx, y + 3, 3, 1, o.top.mid);
    g.rect(11 + fx, y + 1, 1, TORSO_H - 5, o.top.lo);
  } else if (a.role === 'wache') {
    g.rect(8 + fx, y + 3, 2, 2, C.gold); // Dienstabzeichen
    g.rect(11 + fx, y + TORSO_H - 3, 2, 1, C.gold); // Gürtelschnalle
  } else {
    g.rect(10 + fx, y + 2, 1, 1, C.b4); // Knöpfe der Kochjacke
    g.rect(10 + fx, y + 5, 1, 1, C.b4);
    g.rect(10 + fx, y + 8, 1, 1, C.b4);
  }
}

function drawHair(g: PixelGrid, a: Appearance, y0: number, front: boolean): void {
  if (a.hairStyle === 'kahl') return;
  const h = HAIRS[a.hair];
  const put = (x: number, y: number) => g.set(x, y, x >= 17 ? h.lo : y === y0 + 1 && x >= 8 && x <= 10 ? h.hi : h.mid);
  const spanRow = (r: number, from: number, to: number) => {
    for (let x = from; x <= to; x++) put(x, y0 + r);
  };
  const long = a.hairStyle === 'lang';
  const hat = a.role !== 'haeftling';
  const spiky = a.hairStyle === 'stacheln' && !hat;
  if (front) {
    const topRows = hat ? 0 : spiky ? 3 : 4;
    for (let r = 0; r < topRows; r++) {
      const [x0, x1] = headSpan(r);
      spanRow(r, x0, x1);
    }
    // Pony mit Scheitel
    if (!spiky && !hat) {
      const [x0, x1] = headSpan(4);
      spanRow(4, x0, x1);
      g.rect(11, y0 + 4, 2, 1, null);
      g.set(11, y0 + 4, SKINS[a.skin].mid);
      g.set(12, y0 + 4, SKINS[a.skin].mid);
    }
    const sideTo = long ? 15 : spiky ? 6 : 8;
    for (let r = 5; r <= sideTo; r++) {
      const wide = long && r >= 11 ? 1 : 0; // lange Haare fallen über die Schultern
      for (let x = 5 - wide; x <= 6; x++) put(x, y0 + r);
      for (let x = 17; x <= 18 + wide; x++) put(x, y0 + r);
    }
    if (spiky) {
      for (const x of [7, 10, 13, 16]) {
        g.rect(x, y0 - 2, 2, 2, h.mid);
        g.set(x, y0 - 2, h.hi);
      }
      g.rect(7, y0 - 1, 11, 1, h.mid);
    }
  } else {
    const rows = long ? 16 : spiky ? 12 : 13;
    for (let r = 0; r < rows; r++) {
      const [x0, x1] = r < HEAD_ROWS ? headSpan(r) : [5, 18];
      spanRow(r, x0, x1);
    }
    // Glanzlicht auf dem Hinterkopf (sonst ist schwarzes Haar nur ein Klotz)
    g.rect(7, y0 + 6, 2, 3, h.hi);
    if (spiky) {
      for (const x of [7, 10, 13, 16]) {
        g.rect(x, y0 - 2, 2, 2, h.mid);
        g.set(x, y0 - 2, h.hi);
      }
      g.rect(7, y0 - 1, 11, 1, h.mid);
    }
  }
}

function drawFace(g: PixelGrid, a: Appearance, y0: number, s: number): void {
  const skin = SKINS[a.skin];
  const fx = s * 2; // Gesicht schaut deutlich zur Seite
  // Augenbrauen (Haarfarbe, bei Glatze braun) – sichtbar beim Reinzoomen
  const brow = a.hairStyle === 'kahl' ? '#4c3e24' : HAIRS[a.hair].lo;
  g.rect(8 + fx, y0 + 6, 2, 1, brow);
  g.rect(14 + fx, y0 + 6, 2, 1, brow);
  // Augen
  g.rect(8 + fx, y0 + 8, 2, 2, C.b0);
  g.rect(14 + fx, y0 + 8, 2, 2, C.b0);
  // Nase auf der Seite, in die er schaut
  g.rect(s > 0 ? 16 : 7, y0 + 10, 1, 2, skin.lo);
  // Mund
  g.rect(11 + fx, y0 + 13, 2, 1, skin.mouth);
}

/** Schutzausrüstung der Wachen: Stufe 1 Weste (hier), Stufe 3 Schild vor dem linken Arm. Der Helm (Stufe 2) steht in drawHat. */
const GEAR_VEST: Ramp = { hi: C.b3, mid: C.b2, lo: C.b1 };
const GEAR_SHIELD: Ramp = { hi: C.b5, mid: C.b4, lo: C.b3 };
function drawGear(g: PixelGrid, a: Appearance, pose: Pose, front: boolean): void {
  const gear = a.role === 'wache' ? a.gear ?? 0 : 0;
  if (gear < 1) return;
  const y = TORSO_Y + pose.bob;
  shadeRect(g, 7, y + 1, 10, TORSO_H - 4, GEAR_VEST); // Weste über der Uniform
  g.hline(7, 16, y + 4, C.b1); // Gurt
  if (front) g.rect(9, y + 2, 2, 1, C.b4); // Funkgerät
  if (gear >= 3) {
    // Schild: hohes Rechteck vor dem Arm links, mit Sichtfenster
    const sy = ARM_Y + pose.bob + 1;
    shadeRect(g, 0, sy, 5, 13, GEAR_SHIELD);
    g.rect(1, sy + 2, 3, 3, C.b1);
    g.hline(0, 4, sy + 13, C.b2);
  }
}

function drawHat(g: PixelGrid, a: Appearance, y0: number, front: boolean, s: number): void {
  const o = OUTFITS[a.role];
  if (a.role === 'wache' && (a.gear ?? 0) >= 2) {
    // Einsatzhelm: dunkle Kuppel, die Stirn bleibt frei, Visier nach unten geklappt
    const rows: [number, number][] = [
      [7, 16],
      [6, 17],
      [4, 19],
      [4, 19],
      [4, 19],
      [4, 19],
    ];
    rows.forEach(([x0, x1], i) => {
      for (let x = x0; x <= x1; x++) g.set(x, y0 - 2 + i, x === x0 ? C.b3 : x >= x1 - 1 ? C.b0 : C.b1);
    });
    g.hline(5, 18, y0 + 4, C.b0);
    if (front) {
      g.hline(6 + s, 17 + s, y0 + 5, C.b2); // Visier
      g.hline(7 + s, 9 + s, y0 + 5, C.b4); // Glanz
    }
  } else if (a.role === 'wache') {
    // Schirmmütze: Kappe leicht breiter als der Kopf, Band, Schirm nach vorn
    const rows: [number, number][] = [
      [7, 16],
      [6, 17],
      [4, 19],
      [4, 19],
      [4, 19],
    ];
    rows.forEach(([x0, x1], i) => {
      for (let x = x0; x <= x1; x++) g.set(x, y0 - 2 + i, x === x0 ? o.hat.hi : x >= x1 - 1 ? o.hat.lo : o.hat.mid);
    });
    g.hline(4, 19, y0 + 3, o.hat.lo); // Band
    if (front) {
      g.hline(5 + s, 18 + s, y0 + 4, '#484a77'); // Schirm
      g.hline(6 + s, 17 + s, y0 + 5, '#323353');
      g.hline(7 + s, 9 + s, y0 + 4, '#4d65b4'); // Glanz auf dem Schirm
      g.rect(11 + s, y0, 2, 2, C.gold); // Mützenabzeichen
    }
  } else if (a.role === 'koch') {
    // Hohe Kochmütze: Band + aufgeblähter Kopf, überragt die Silhouette deutlich (Rollenmerkmal)
    for (let r = -12; r <= -2; r++) {
      const [x0, x1] = r === -12 ? [8, 15] : r === -11 ? [6, 17] : r === -10 ? [5, 18] : [4, 19];
      for (let x = x0; x <= x1; x++) g.set(x, y0 + r, x === x0 ? o.hat.hi : x >= x1 - 2 ? o.hat.lo : o.hat.mid);
    }
    for (const x of [9, 14]) g.rect(x, y0 - 8, 1, 5, C.b5); // Falten
    for (let r = -1; r <= 1; r++) {
      for (let x = 5; x <= 18; x++) g.set(x, y0 + r, r === 1 ? o.hat.lo : x >= 16 ? o.hat.lo : o.hat.mid);
    }
  }
}

// ---------- Zusammenbau ----------

/** Ein Frame einer Figur: 24 × 56, mit Outline. */
export function drawFigure(a: Appearance, dir: Dir, anim: Anim, frame: number): PixelGrid {
  const g = new PixelGrid(FIG_W, FIG_H);
  const pose = (anim === 'walk' ? WALK : STAND)[frame % FRAME_COUNT[anim]];
  const front = dir === 'SE' || dir === 'SW';
  const s = dir === 'SE' || dir === 'NE' ? 1 : -1; // blickt nach rechts / links

  const skin = SKINS[a.skin];
  const y0 = HEAD_Y + pose.bob + pose.headDy;

  drawLegs(g, a, pose, s);
  drawArms(g, a, pose);
  drawTorso(g, a, pose, front, s);
  drawGear(g, a, pose, front);

  // Kopf
  for (let r = 0; r < HEAD_ROWS; r++) {
    const [x0, x1] = headSpan(r);
    for (let x = x0; x <= x1; x++) g.set(x, y0 + r, x >= 17 ? skin.lo : skin.mid);
  }
  drawHair(g, a, y0, front);
  if (front) drawFace(g, a, y0, s);
  drawHat(g, a, y0, front, s);

  g.outline();
  return g;
}

/** Spalten des Sheets: Stehen 0–1, Laufen 0–3 */
export const SHEET_COLS = FRAME_COUNT.stand + FRAME_COUNT.walk;

/** Alle Frames einer Figur in einem Bogen: Zeilen = Richtungen (Styleguide-Reihenfolge), Spalten = Frames. */
export function drawSheet(a: Appearance): PixelGrid {
  const dirs: Dir[] = ['SE', 'SW', 'NE', 'NW'];
  const sheet = new PixelGrid(SHEET_COLS * FIG_W, dirs.length * FIG_H);
  dirs.forEach((d, row) => {
    for (let f = 0; f < FRAME_COUNT.stand; f++) sheet.blit(drawFigure(a, d, 'stand', f), f * FIG_W, row * FIG_H);
    for (let f = 0; f < FRAME_COUNT.walk; f++) {
      sheet.blit(drawFigure(a, d, 'walk', f), (FRAME_COUNT.stand + f) * FIG_W, row * FIG_H);
    }
  });
  return sheet;
}

/** Zufällige, aber reproduzierbare Erscheinung: gleiche `seed` → gleicher Mensch. */
export function randomAppearance(seed: number, role: Role): Appearance {
  const rnd = mulberry32(seed * 7919 + 13);
  return {
    role,
    skin: Math.floor(rnd() * SKIN_COUNT),
    hairStyle: pick(rnd, HAIR_STYLES),
    hair: Math.floor(rnd() * HAIR_COUNT),
  };
}

export function appearanceKey(a: Appearance): string {
  return `${a.role}-${a.skin}-${a.hairStyle}-${a.hair}-${a.gear ?? 0}`;
}

/** Schlagschatten der Figuren: flache Ellipse (die einzige erlaubte Halbtransparenz: Sprite-Alpha 40 %) */
export const SHADOW = { w: 20, h: 8, alpha: 0.4 };
export function drawShadow(): PixelGrid {
  const g = new PixelGrid(SHADOW.w, SHADOW.h);
  g.ellipse(SHADOW.w / 2, SHADOW.h / 2, SHADOW.w / 2, SHADOW.h / 2, C.b0);
  return g;
}

/**
 * Stimmungssymbol „Hunger“ (Styleguide 5: kleine Sprechblase über dem Kopf, nur bei Problemen).
 * 12 × 14 px: helle Blase mit dunklerer Kante, darin eine dampfende Schüssel.
 */
export const BUBBLE = { w: 12, h: 14 };
function bubble(): PixelGrid {
  const g = new PixelGrid(BUBBLE.w, BUBBLE.h);
  // Blase: abgerundetes Rechteck 12 × 11 mit Kante, Spitze nach unten
  g.rect(1, 0, 10, 11, C.b2);
  g.rect(0, 1, 12, 9, C.b2);
  g.rect(1, 1, 10, 9, C.b5);
  g.rect(5, 11, 3, 1, C.b2);
  g.set(6, 11, C.b5);
  g.rect(6, 12, 1, 1, C.b2);
  return g;
}

/** Stimmungssymbol „dreckig“: Schmutzfleck mit zwei Fliegen */
export function drawDirtBubble(): PixelGrid {
  const g = bubble();
  g.hline(3, 7, 7, '#676633');
  g.hline(2, 8, 8, '#4c3e24');
  g.hline(4, 6, 6, '#676633');
  g.set(3, 3, C.b0);
  g.set(8, 2, C.b0);
  g.set(9, 4, C.b0);
  return g;
}

/** Stimmungssymbol „wütend“ (Styleguide: Wut in Rot #e83b3b): rote Blase mit Ärger-Zeichen */
export function drawAngryBubble(): PixelGrid {
  const g = new PixelGrid(BUBBLE.w, BUBBLE.h);
  g.rect(1, 0, 10, 11, '#ae2334');
  g.rect(0, 1, 12, 9, '#ae2334');
  g.rect(1, 1, 10, 9, '#e83b3b');
  g.rect(5, 11, 3, 1, '#ae2334');
  g.set(6, 11, '#e83b3b');
  g.set(6, 12, '#ae2334');
  // Ärger-Zeichen: vier kleine Haken um eine Mitte
  for (const [x, y] of [[3, 3], [4, 3], [3, 4], [8, 3], [7, 3], [8, 4], [3, 7], [3, 6], [4, 7], [8, 7], [8, 6], [7, 7]]) g.set(x, y, C.weiss);
  return g;
}

export function drawHungerBubble(): PixelGrid {
  const g = bubble();
  // Dampf
  g.set(5, 2, C.b3);
  g.set(6, 3, C.b3);
  g.set(7, 2, C.b3);
  // Schüssel: Rand hell, Bauch dunkler
  g.hline(2, 9, 5, '#cd683d');
  g.hline(3, 8, 6, '#9e4539');
  g.hline(4, 7, 7, '#9e4539');
  g.hline(5, 6, 8, '#6e2727');
  return g;
}
