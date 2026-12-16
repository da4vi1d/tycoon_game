/**
 * Baut aus dem bestehenden Grundriss (layout.ts) die 3D-Szene eines Zellenblocks.
 * Der Grundriss bleibt unverändert – hier wird nur anders gezeichnet.
 */
import * as THREE from 'three';
import { buildLayout, AUSGABE_Y, BIBLIOTHEK, CELL_X0, PLATZ, MAX_SCHALTER, SCHALTER_PITCH, SCHALTER_STAND_Y, SCHALTER_X0, TOR_W, TOR_Y, FAHRZEUGHOF, GATE_X, STRASSE, STRASSE_SPUR_X, CELL_D, CELL_W, WING_LEN, WING_PITCH, edgeKey, nextBlockRect, type Layout, type Prop, type Rect, type RoomType } from '../world/layout';
import { COL, Sammler } from './model';
import { zeichneProp, zeichneZaun } from './props';
import type { Vorlagen } from './agent';

export interface Ausschnitt { x0: number; y0: number; x1: number; y1: number }

export interface BauSlot {
  id: string;
  kind: 'zelle' | 'zelle-bau' | 'block' | 'hof' | 'bibliothek';
  label: string;
  rect: Rect;
}

const T = 0.16; // Wanddicke
const H_HOCH = 1.45;
const H_NIEDRIG = 0.52;
const H_TRENN = 1.15;

const inside = (a: Ausschnitt, x: number, y: number) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;
const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

/** Unbebaute Zellenbucht eines gebauten Zellenblocks (zwischen Gang und Außenhülle) */
export function istRohbauZelle(layout: Layout, gx: number, gy: number): boolean {
  if (layout.roomAt(gx, gy)) return false;
  if (gx < CELL_X0 || gx >= CELL_X0 + WING_LEN) return false;
  for (let w = 0; w < layout.wings; w++) {
    const wy = w * WING_PITCH;
    if ((gy >= wy - CELL_D && gy < wy) || (gy >= wy + 2 && gy < wy + 2 + CELL_D)) return true;
  }
  return false;
}

/** Unbebaute Zellenbuchten in exakt der Reihenfolge, in der `buildLayout` neue Zellen anlegt */
export function freieZellenBuchten(layout: Layout, max = 16): Rect[] {
  const buchten: Rect[] = [];
  for (let w = 0; w < layout.wings && buchten.length < max; w++) {
    const wy = w * WING_PITCH;
    for (let gx = CELL_X0; gx + CELL_W <= CELL_X0 + WING_LEN && buchten.length < max; gx += CELL_W) {
      for (const y0 of [wy - CELL_D, wy + 2]) {
        if (istRohbauZelle(layout, gx, y0) && istRohbauZelle(layout, gx + CELL_W - 1, y0)) {
          buchten.push({ x0: gx, y0, x1: gx + CELL_W, y1: y0 + CELL_D });
          if (buchten.length >= max) break;
        }
      }
    }
  }
  return buchten;
}

/** Sichtbare Bauslots auf der Karte (laufende Baustellen, nächste freie Zelle, neuer Zellenblock, Ruinen-Ausbau) */
export function bauSlotsFuer(layout: Layout, buildingCells = 0): BauSlot[] {
  const slots: BauSlot[] = [];
  const buchten = freieZellenBuchten(layout, buildingCells + 1);
  for (let k = 0; k < buildingCells && k < buchten.length; k++) {
    slots.push({ id: `slot-zelle-bau-${k}`, kind: 'zelle-bau', label: 'BAUT ZELLE', rect: buchten[k] });
  }
  if (buchten[buildingCells]) {
    slots.push({ id: 'slot-zelle', kind: 'zelle', label: 'ZELLE', rect: buchten[buildingCells] });
  }
  slots.push({ id: 'slot-block', kind: 'block', label: 'NEUER BLOCK', rect: nextBlockRect(layout.wings) });
  if (!layout.props.some((p) => p.room === 'hof' && p.kind === 'bank')) {
    slots.push({ id: 'slot-hof', kind: 'hof', label: 'HOF', rect: { ...PLATZ } });
  }
  if (!layout.props.some((p) => p.kind === 'buecherregal')) {
    slots.push({ id: 'slot-bibliothek', kind: 'bibliothek', label: 'BIBLIOTHEK', rect: { ...BIBLIOTHEK } });
  }
  return slots;
}

/** Zustand aus der Simulation, der die Ausstattung sichtbar verändert */
export interface ZellenblockOptionen {
  /** Zustand je Raumtyp: -1 Ruine, 0 ranzig … 3 top */
  condition?: Record<string, number>;
  /** false = Stromausfall (Fernseher dunkel) */
  power?: boolean;
  /** Anzahl aktuell im Bau befindlicher Zellen */
  buildingCells?: number;
  /** true, wenn ein neuer Zellenblock gerade gebaut wird */
  buildingBlock?: boolean;
}

/** Ganze Welt (alle Räume, Hof, Mauer, Straße) oder nur der Zellenblock */
export function baueZellenblock(ausschnitt: Ausschnitt, ganz = false, vorlagen?: Vorlagen, layoutIn?: Layout, mitFahrzeugen = true, opts: ZellenblockOptionen = {}) {
  const layout: Layout = layoutIn ?? (ganz
    ? buildLayout(12, 4, { furnish: { bed: 1, shelf: true, tv: true }, showers: 4, generators: 2, tanks: 2, hof: { sitz: true, basket: true, gym: true }, bibliothek: 2 })
    : buildLayout(12, 1, { furnish: { bed: 1, shelf: true, tv: true }, showers: 4 }));
  const s = new Sammler();
  const A = ausschnitt;
  const stromAn = opts.power !== false;
  const buildingCells = opts.buildingCells ?? 0;
  const buildingBlock = opts.buildingBlock === true;
  const zustand = (t: RoomType) => opts.condition?.[t] ?? 1;

  // --- Boden: Schachbrett je Raumtyp -------------------------------------------------------
  const roomTypeAt = (gx: number, gy: number): RoomType | undefined => layout.roomAt(gx, gy)?.type;
  const hofRuine = !layout.props.some((p) => p.room === 'hof' && p.kind === 'bank');
  const bibRuine = !layout.props.some((p) => p.kind === 'buecherregal');
  const BODEN: Partial<Record<RoomType, [string, string]>> = {
    zelle: [COL.bodenZelle, COL.bodenZelle2], duschen: [COL.bodenDusche, COL.bodenDusche2],
    aufnahme: ['#8c8a82', '#837f77'], verwaltung: ['#8a8478', '#80796c'], kantine: ['#a39478', '#998a6e'],
    wachraum: ['#6b7480', '#626b77'], strom: ['#585b60', '#4f5256'], wasser: ['#4f6670', '#475d67'],
    hof: hofRuine ? ['#3c3e40', '#36383a'] : ['#4d5054', '#464a4e'], kueche: ['#a5aeae', '#99a3a3'],
    bibliothek: bibRuine ? ['#5e5548', '#564d41'] : ['#8a7a62', '#7f7059'], schleuse: ['#6b6b70', '#626268'],
    schalterbuero: ['#8a8478', '#80796c'], umkleide: ['#7e8a8c', '#758183'], krankenstation: ['#aeb8b6', '#a3adab'],
    rueckgabe: ['#8c8a82', '#837f77'], lager: ['#6f6b60', '#67635a'], waescherei: ['#7d8a96', '#74808c'],
  };
  const M = layout.mauer;
  const imHof = (gx: number, gy: number) => gx >= M.x0 && gx < M.x1 && gy >= M.y0 && gy < M.y1;
  const rohbau = (gx: number, gy: number) => ganz && istRohbauZelle(layout, gx, gy);
  for (let gx = A.x0; gx < A.x1; gx++) {
    for (let gy = A.y0; gy < A.y1; gy++) {
      const t = roomTypeAt(gx, gy);
      const k = (gx + gy) & 1;
      if (!t) {
        // Unbebaute Zellenbucht: dunkler Rohbeton; Gelände innerhalb der Mauer: Kies; sonst Rasen
        if (rohbau(gx, gy)) s.kachel(gx + 0.5, gy + 0.5, 1, 1, k ? '#3d4045' : '#373a3f', 0);
        else if (ganz && imHof(gx, gy)) s.kachel(gx + 0.5, gy + 0.5, 1, 1, k ? '#7b786d' : '#777469', 0);
        continue;
      }
      const f = BODEN[t] ?? [COL.bodenFlur, COL.bodenFlur2];
      s.kachel(gx + 0.5, gy + 0.5, 1, 1, k ? f[0] : f[1], 0);
    }
  }
  if (ganz) {
    // Basketballfeld-Linien, Straße mit Mittelstrich
    if (layout.props.some((p) => p.kind === 'korb')) {
      const px = (PLATZ.x0 + PLATZ.x1) / 2, pz = (PLATZ.y0 + PLATZ.y1) / 2, pw = PLATZ.x1 - PLATZ.x0, pd = PLATZ.y1 - PLATZ.y0;
      s.kachel(px, pz, pw, pd, '#39474f', 0.004); // Spielfeld, etwas heller als der Asphalt
      const lin = '#cfcabd';
      for (const dz of [-1, 1]) s.box(px, 0.008, pz + dz * (pd / 2 - 0.03), pw, 0.01, 0.06, lin, 0, 0.001);
      for (const dx of [-1, 1]) s.box(px + dx * (pw / 2 - 0.03), 0.008, pz, 0.06, 0.01, pd, lin, 0, 0.001);
      s.box(px, 0.008, pz, 0.06, 0.01, pd, lin, 0, 0.001); // Mittellinie
      s.cyl(px, 0.004, pz, 0.9, 0.9, 0.01, lin, 18);
      s.cyl(px, 0.006, pz, 0.84, 0.84, 0.012, '#39474f', 18);
      for (const dx of [-1, 1]) s.box(px + dx * (pw / 2 - 0.8), 0.008, pz, 0.05, 0.01, 1.9, lin, 0, 0.001); // Zone unter dem Korb
    }
    if (layout.props.some((p) => p.kind === 'hantelbank')) {
      s.kachel(28, -13, 13.6, 7.2, '#31343a', 0.005); // Gummi-Trainingsfläche im Südost-Hof
    }
    const sx = (STRASSE.x0 + STRASSE.x1) / 2, sl = STRASSE.y1 - STRASSE.y0;
    s.kachel(sx, (STRASSE.y0 + STRASSE.y1) / 2, STRASSE.x1 - STRASSE.x0, sl, '#2c2f33', -0.05);
    for (let y = STRASSE.y0 + 2; y < STRASSE.y1; y += 3) s.box(sx, -0.04, y, 0.1, 0.02, 1.4, '#c9a02c', 0, 0.002);
    // Fahrzeughof: Asphalt mit Fahrspuren, Parkbuchten und Zaun-Begrenzung
    const F = FAHRZEUGHOF;
    s.kachel((F.x0 + F.x1) / 2, (F.y0 + F.y1) / 2, F.x1 - F.x0, F.y1 - F.y0, '#3a3d42', 0.008);
    s.box(-13.2, 0.015, 3.0, 0.1, 0.01, 13.0, '#d8d4c8', 0, 0.002); // Haltelinie / Bordstein vor der Aufnahme
    for (let x = F.x0 + 1; x < -14.5; x += 2.5) s.box(x, 0.015, 1.0, 1.2, 0.01, 0.08, '#d8d4c8', 0, 0.002);
    // Parkbuchten im südlichen Fahrzeughof (westlich des Ausgangswegs -12.4..-10)
    s.box(-20.5, 0.015, 9.4, 9.0, 0.01, 0.08, '#d8d4c8', 0, 0.002);
    for (const px of [-25, -19, -16]) s.box(px, 0.015, 11.0, 0.08, 0.01, 3.2, '#d8d4c8', 0, 0.002);
    for (let gx = F.x0; gx < F.x1; gx++) {
      if (gx < -20 || gx >= -18) hofZaun(s, vorlagen, { gx, gy: F.y0, axis: 'y' }, gx + 0.5, F.y0);
      if (gx < -12 || gx >= -10) hofZaun(s, vorlagen, { gx, gy: F.y1, axis: 'y' }, gx + 0.5, F.y1);
    }
    for (let gy = F.y0; gy < -1; gy++) {
      hofZaun(s, vorlagen, { gx: F.x1, gy, axis: 'x' }, F.x1, gy + 0.5);
    }
    // Gepflasterte Außenwege zwischen den Komplexen
    const gehweg = (x0: number, y0: number, x1: number, y1: number) => {
      s.kachel((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0, y1 - y0, '#66686b', 0.007);
      for (let x = x0; x <= x1; x += 2) s.box(x, 0.01, (y0 + y1) / 2, 0.04, 0.008, y1 - y0, '#525458', 0, 0.001);
      for (let y = y0; y <= y1; y += 2) s.box((x0 + x1) / 2, 0.01, y, x1 - x0, 0.008, 0.04, '#525458', 0, 0.001);
    };
    gehweg(-20, -11, -18, -5);
    gehweg(-12, 13, -10, 17);
    gehweg(-10, 11, -2, 13);
    gehweg(-5, -8, -3, -4);
    gehweg(8, -8, 10, -4);
    // Vergitterte Essensausgabe direkt über dem Tresen + kompaktes Tablettgeländer davor
    const gZ = AUSGABE_Y + 0.04;
    s.box(8.0, 1.44, gZ, 8.08, 0.05, 0.06, '#2a2d30', 0, 0.01);
    s.box(8.0, 0.78, gZ, 8.08, 0.04, 0.05, '#2a2d30', 0, 0.01);
    for (const px of [4.0, 6.67, 9.33, 12.0]) s.box(px, 1.11, gZ, 0.06, 0.68, 0.06, '#2a2d30', 0, 0.01);
    for (let x = 4.18; x <= 11.86; x += 0.16) {
      const slot = Math.abs(x - 5.33) < 0.36 || Math.abs(x - 8.0) < 0.36 || Math.abs(x - 10.67) < 0.36;
      s.box(x, slot ? 1.26 : 1.11, gZ, 0.025, slot ? 0.34 : 0.64, 0.025, '#4a4f55', 0, 0.006);
    }
    s.box(8.0, 0.62, AUSGABE_Y + 0.62, 8.0, 0.04, 0.05, '#8a929a', 0, 0.008);
    for (const bx of [4.3, 6.67, 9.33, 11.7]) s.box(bx, 0.61, AUSGABE_Y + 0.50, 0.04, 0.03, 0.24, '#5a6068', 0, 0.005);
  }
  // gelbe Leitlinie in allen Zellengängen und im Hauptflur
  for (let w = 0; w < layout.wings; w++) {
    const gz = w * WING_PITCH + 1.0;
    if (gz < A.y0 || gz > A.y1) continue;
    for (let gx = Math.max(A.x0, 0); gx < Math.min(A.x1, CELL_X0 + WING_LEN); gx++) {
      s.box(gx + 0.5, 0.005, gz, 0.98, 0.012, 0.05, COL.gelb, 0, 0.002);
    }
  }
  if (ganz && A.x0 <= -1 && A.x1 >= -1) {
    const yEnd = Math.max(25, (layout.wings - 1) * WING_PITCH + 2);
    for (let gy = Math.max(A.y0, -23); gy < Math.min(A.y1, yEnd); gy++) {
      if (roomTypeAt(-1, gy) === 'flur') s.box(-1.0, 0.005, gy + 0.5, 0.05, 0.012, 0.98, COL.gelb, 0, 0.002);
    }
  }

  // --- Wände -----------------------------------------------------------------------------
  const postH = new Map<string, number>();
  const post = (x: number, y: number, h: number) => {
    const k = `${x},${y}`;
    postH.set(k, Math.max(postH.get(k) ?? 0, h));
  };
  const wand = (cx: number, cz: number, laenge: number, quer: boolean, h: number, gitter: boolean) => {
    // quer = Wand läuft entlang x (Kante axis 'y'); sonst entlang z
    const w = quer ? laenge : T;
    const d = quer ? T : laenge;
    if (gitter) {
      // niedriger Sockel + Gitterstäbe + Handlauf
      s.box(cx, 0.17, cz, w, 0.34, d, COL.wand);
      s.box(cx, 0.03, cz, w + 0.02, 0.06, d + 0.02, COL.wandSockel);
      s.box(cx, h - 0.03, cz, quer ? w : T + 0.04, 0.06, quer ? T + 0.04 : d, COL.gitter);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const o = -laenge / 2 + (laenge / n) * (i + 0.5);
        s.box(quer ? cx + o : cx, (0.34 + h) / 2, quer ? cz : cz + o, 0.035, h - 0.34, 0.035, COL.gitter, 0, 0.01);
      }
    } else {
      const fleck = rnd(cx * 13 + cz * 7);
      const ton = fleck < 0.25 ? '#7b7d79' : fleck > 0.8 ? '#969893' : COL.wand;
      s.box(cx, h / 2, cz, w, h, d, ton);
      if (fleck > 0.45 && fleck < 0.7) s.box(cx + (quer ? 0.2 : 0), h * 0.62, cz + (quer ? 0 : 0.2), quer ? 0.1 : T + 0.012, h * 0.7, quer ? T + 0.012 : 0.1, '#5f625f', 0, 0.002); // Wasserfleck
      s.box(cx, 0.11, cz, w + 0.025, 0.22, d + 0.025, COL.wandSockel);
      s.box(cx, h + 0.02, cz, w + 0.03, 0.05, d + 0.03, COL.wandKappe);
    }
  };
  const typ = (t?: RoomType) => t;
  const bekannteKanten = new Set<string>();
  for (const e of layout.wallEdges) {
    bekannteKanten.add(edgeKey(e.gx, e.gy, e.axis));
    const mx = e.axis === 'x' ? e.gx : e.gx + 0.5;
    const my = e.axis === 'x' ? e.gy + 0.5 : e.gy;
    if (!inside(A, mx, my)) continue;
    const ax = e.axis === 'x' ? e.gx - 1 : e.gx;
    const ay = e.axis === 'x' ? e.gy : e.gy - 1;
    const aTyp = typ(e.a);
    const bTyp = typ(e.b);
    const rohA = !aTyp && rohbau(ax, ay);
    const rohB = !bTyp && rohbau(e.gx, e.gy);
    // Hof zum Gelände hin: nur Maschendraht, keine Wand
    if ((aTyp === 'hof' && !bTyp && !rohB) || (bTyp === 'hof' && !aTyp && !rohA)) {
      hofZaun(s, vorlagen, e, mx, my);
      continue;
    }
    // Außenliegende Korridor-Verbindungen: niedriger Sockel + Maschendrahtzaun (freie Sichtachse)
    if ((aTyp === 'flur' && !bTyp && !rohB) || (bTyp === 'flur' && !aTyp && !rohA)) {
      const quer = e.axis === 'y';
      s.box(mx, 0.12, my, quer ? 1 : T, 0.24, quer ? T : 1, COL.wandSockel, 0, 0.01);
      hofZaun(s, vorlagen, e, mx, my, 1.35);
      continue;
    }
    const ext = !aTyp && !rohA ? 'hinten' : !bTyp && !rohB ? 'vorn' : null;
    const zelleFlur = e.axis === 'y' && ((aTyp === 'zelle' && bTyp === 'flur') || (aTyp === 'flur' && bTyp === 'zelle'));
    const zelleTrenn =
      (aTyp === 'zelle' && (bTyp === 'zelle' || bTyp === 'flur' || rohB)) ||
      (bTyp === 'zelle' && (aTyp === 'zelle' || aTyp === 'flur' || rohA));
    let h = H_NIEDRIG;
    let gitter = false;
    if (ext === 'hinten') h = H_HOCH;
    else if (ext === 'vorn') h = H_NIEDRIG;
    else if (zelleFlur) { h = 1.2; gitter = true; }
    else if (zelleTrenn) h = H_TRENN;
    else if (aTyp === 'hof' || bTyp === 'hof') h = aTyp === 'hof' ? (bTyp === 'duschen' ? 1.35 : 1.25) : 1.05; // Küchen-/Kantinen-/Duschwand zum Hof
    else h = 1.05;
    wand(mx, my, 1, e.axis === 'y', h, gitter);
    const [p1, p2] = e.axis === 'x' ? [[e.gx, e.gy], [e.gx, e.gy + 1]] : [[e.gx, e.gy], [e.gx + 1, e.gy]];
    post(p1[0], p1[1], h);
    post(p2[0], p2[1], h);
  }
  // Außenhülle und Fundamentrippen für noch unbebaute Zellenbuchten
  if (ganz) {
    for (const d of layout.doors) bekannteKanten.add(edgeKey(d.gx, d.gy, d.axis));
    for (let w = 0; w < layout.wings; w++) {
      const wy = w * WING_PITCH;
      const yNord = wy - CELL_D;
      const ySued = wy + 2 + CELL_D;
      for (let gx = CELL_X0; gx < CELL_X0 + WING_LEN; gx++) {
        if (rohbau(gx, yNord) && !rohbau(gx, yNord - 1) && !roomTypeAt(gx, yNord - 1) && !bekannteKanten.has(edgeKey(gx, yNord, 'y'))) {
          bekannteKanten.add(edgeKey(gx, yNord, 'y'));
          wand(gx + 0.5, yNord, 1, true, H_HOCH, false);
          post(gx, yNord, H_HOCH);
          post(gx + 1, yNord, H_HOCH);
        }
        if (rohbau(gx, ySued - 1) && !rohbau(gx, ySued) && !roomTypeAt(gx, ySued) && !bekannteKanten.has(edgeKey(gx, ySued, 'y'))) {
          bekannteKanten.add(edgeKey(gx, ySued, 'y'));
          wand(gx + 0.5, ySued, 1, true, H_NIEDRIG, false);
          post(gx, ySued, H_NIEDRIG);
          post(gx + 1, ySued, H_NIEDRIG);
        }
      }
      for (let gx = CELL_X0 + CELL_W; gx < CELL_X0 + WING_LEN; gx += CELL_W) {
        for (const [y0, y1] of [[wy - CELL_D, wy], [wy + 2, wy + 2 + CELL_D]]) {
          for (let gy = y0; gy < y1; gy++) {
            if (rohbau(gx, gy) && rohbau(gx - 1, gy)) {
              s.box(gx, 0.15, gy + 0.5, T * 0.85, 0.3, 1, '#585c62', 0, 0.004);
            }
          }
        }
      }
    }
  }
  const tuerVorhanden = (gx: number, gy: number, kind: string) =>
    layout.doors.some((x) => x.axis === 'x' && x.gx === gx && x.gy === gy && x.kind === kind);
  // Türen sind beweglich (World3D baut sie aus `baueTuer`); hier stehen Pfosten und Türstürze
  for (const d of layout.doors) {
    if (!inside(A, d.cx, d.cy) || d.kind === 'tor') continue;
    // kein Mittelpfosten: das Schleusentor ist ein durchgehendes Gitter (Pfosten nur an den beiden Enden)
    const tor = d.gate ? layout.gates.find((g) => g.id === d.gate) : undefined;
    if (tor) {
      post(d.gx, d.gy === tor.y0 ? tor.y0 : tor.y1, SCHLEUSE_H);
      if (d.gy === tor.y0) {
        s.box(tor.gx, SCHLEUSE_H + 0.06, (tor.y0 + tor.y1) / 2, T + 0.04, 0.12, tor.y1 - tor.y0 + 0.06, COL.wandKappe, 0, 0.008);
      }
      continue;
    }
    const hh = tuerHoehe(d.kind);
    if (d.axis === 'x' && (d.kind === 'duschen' || d.kind === 'eingang')) {
      const oben = tuerVorhanden(d.gx, d.gy - 1, d.kind);
      const unten = tuerVorhanden(d.gx, d.gy + 1, d.kind);
      if (!oben) post(d.gx, d.gy, hh);
      if (!unten) post(d.gx, d.gy + 1, hh);
      if (!oben && unten) s.box(d.gx, hh + 0.04, d.gy + 1, T + 0.04, 0.08, 2.04, COL.wandKappe, 0, 0.006);
      continue;
    }
    if (d.axis === 'x') {
      post(d.gx, d.gy, hh);
      post(d.gx, d.gy + 1, hh);
    } else {
      post(d.gx, d.gy, hh);
      post(d.gx + 1, d.gy, hh);
    }
  }
  for (const [k, h] of postH) {
    const [x, y] = k.split(',').map(Number);
    s.box(x, h / 2, y, T + 0.03, h, T + 0.03, COL.wand);
    s.box(x, h + 0.02, y, T + 0.06, 0.05, T + 0.06, COL.wandKappe);
  }

  // --- Möbel -------------------------------------------------------------------------------
  for (const p of layout.props) {
    const r = p.rect;
    if (!inside(A, (r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2)) continue;
    if (p.kind === 'hochbett') hochbett(s, p, stromAn);
    else if (p.kind === 'klo') klo(s, p);
    else if (p.kind === 'waschbecken') waschbecken(s, p);
    else if (p.kind === 'fernseher') fernseher(s, p, stromAn);
    else if (p.kind === 'regal') regal(s, p);
    else if (p.kind === 'dusche') dusche(s, p);
    else zeichneProp(s, p, vorlagen);
  }

  // --- Wandkritzeleien in den Zellen (Strichlisten, Poster) -----------------------------
  for (const c of layout.cells) {
    if (!inside(A, c.rect.x0 + 1, c.rect.y0 + 1)) continue;
    const nord = c.side === 'n';
    if (!nord) continue; // Rückwand der Südzellen ist niedrig und zeigt weg von der Kamera
    const z = nord ? c.rect.y0 + T / 2 + 0.006 : c.rect.y1 - T / 2 - 0.006;
    const x0 = c.rect.x0 + 1.75 + rnd(c.index * 5) * 0.2;
    const n = 3 + Math.floor(rnd(c.index * 3) * 9);
    for (let i = 0; i < n; i++) {
      const gx = x0 + (i % 5) * 0.055 + Math.floor(i / 5) * 0.35;
      if (gx > c.rect.x1 - 0.2) break;
      s.box(gx, 1.0, z, 0.014, 0.17, 0.01, '#d8d4c6', 0, 0.001);
    }
    if (c.index % 3 === 0) s.box(c.rect.x0 + 1.4, 1.0, z, 0.3, 0.42, 0.012, c.index % 2 ? '#8a3b2e' : '#3e5568', 0, 0.002); // Poster
    // Lampe (Käfiglampe) an der Rückwand
    s.box(c.rect.x0 + 1.5, 1.45, z + (nord ? 0.06 : -0.06), 0.16, 0.07, 0.1, '#2a2d30', 0, 0.01);
    s.box(c.rect.x0 + 1.5, 1.405, z + (nord ? 0.06 : -0.06), 0.12, 0.02, 0.07, '#ffd9a0', 0, 0.002);
  }
  const sauber = new Set<RoomType>(['krankenstation', 'verwaltung', 'schalterbuero']);
  // Rostflecken, Risse und dunkle Flecken am Boden (in sauberen Räumen weglassen; Blut nur bei schlechtem Zustand)
  for (let n = 0; n < 46; n++) {
    const gx = A.x0 + rnd(n * 11 + 1) * (A.x1 - A.x0);
    const gy = A.y0 + rnd(n * 17 + 2) * (A.y1 - A.y0);
    const t = roomTypeAt(Math.floor(gx), Math.floor(gy));
    if (!t || sauber.has(t) || zustand(t) >= 2) continue;
    const art = rnd(n * 3 + 5);
    if (art < 0.55) s.cyl(gx, 0.006, gy, 0.18 + rnd(n) * 0.4, 0.2 + rnd(n * 2) * 0.4, 0.008, art < 0.1 && zustand(t) <= 0 ? COL.blut : COL.schmutz, 9);
    else s.box(gx, 0.007, gy, 0.5 + rnd(n) * 0.9, 0.006, 0.02, '#2a2927', rnd(n * 7) * 3, 0.001); // Riss
  }

  // --- Dreck & Kleinkram (macht den Raum lebendig) ----------------------------------------
  let i = 0;
  for (let gx = A.x0; gx < A.x1; gx++) {
    for (let gy = A.y0; gy < A.y1; gy++) {
      const t = roomTypeAt(gx, gy);
      if (!t || sauber.has(t) || zustand(t) >= 2) continue;
      const q = rnd(gx * 31 + gy * 17 + 3);
      if (q > 0.22) continue;
      const cols = ['#b9b5a6', '#7a3a30', '#5d6872', '#8a7b4a', '#4d4034'];
      const c = cols[Math.floor(rnd(++i) * cols.length)];
      s.box(gx + 0.15 + rnd(i * 3) * 0.7, 0.012, gy + 0.15 + rnd(i * 7) * 0.7, 0.07 + rnd(i) * 0.08, 0.02, 0.05 + rnd(i * 5) * 0.07, c, rnd(i * 9) * 3, 0.004);
    }
  }

  // Putzeimer, Mülltonne (am Rand des vorderen Gangs, außerhalb der Wachen-Spur)
  s.cyl(CELL_X0 + 3.4, 0.18, 0.26, 0.15, 0.12, 0.36, '#8a7a2a', 8);
  s.cyl(CELL_X0 + 3.4, 0.38, 0.26, 0.15, 0.15, 0.03, '#44484c', 8);
  s.cyl(CELL_X0 + 2.6, 0.26, 1.76, 0.2, 0.17, 0.52, '#3c4247', 8);
  s.cyl(CELL_X0 + 2.6, 0.53, 1.76, 0.21, 0.21, 0.04, '#2b2f33', 8);

  if (ganz && mitFahrzeugen) {
    const gelb = (c: THREE.Color) => (c.r > 0.55 && c.g > 0.3 && c.b < 0.12 ? new THREE.Color('#cfd3d4') : c); // gelber Schulbus -> grauer Gefangenentransport
    if (vorlagen?.['yellow-school-bus']) s.modell(vorlagen['yellow-school-bus'].scene.clone(), -21.0, 11.0, Math.PI, 0.62, gelb);
    else zeichneProp(s, { kind: 'bus', rect: { x0: -23.2, y0: 10.1, x1: -18.8, y1: 11.9 }, room: 'aussen' });
    if (vorlagen?.['city-taxi']) s.modell(vorlagen['city-taxi'].scene.clone(), -31.6, -14, Math.PI, 0.62);
    if (vorlagen?.['garbage-truck']) s.modell(vorlagen['garbage-truck'].scene.clone(), -31.6, 26, 0, 0.62);
  }
  if (ganz) baueAnkunft(s, vorlagen, layout);
  if (ganz) {
    if (vorlagen?.['perimeter-security-fence-run']) baueAussenzaun(s, vorlagen['perimeter-security-fence-run'].scene, layout);
    else zeichneZaun(s, layout.fenceEdges, layout.fencePosts, (x, y) => inside(A, x, y), 2.4, true);
  }

  // --- Bauslots, Diorama-Rahmen & Sockel ---------------------------------------------------
  const bx0 = A.x0, bx1 = A.x1, by0 = A.y0, by1 = A.y1;
  if (ganz) {
    baueBauSlots(s, layout, buildingCells, buildingBlock);
    const fx0 = Math.min(STRASSE.x0, M.x0) - 1.5;
    const fx1 = M.x1 + 2.5;
    const fz0 = M.y0 - 2.0;
    const fz1 = M.y1 + 2.0;
    const fcz = (fz0 + fz1) / 2;
    const rahmen = (cx: number, cz: number, w: number, d: number) => s.box(cx, -0.14, cz, w, 0.34, d, '#34373b', 0, 0.02);
    // Nord/Süd-Rahmen mit Aussparung an der Landstraße (STRASSE)
    if (STRASSE.x0 > fx0) {
      rahmen((fx0 + STRASSE.x0) / 2, fz0, STRASSE.x0 - fx0, 0.65);
      rahmen((fx0 + STRASSE.x0) / 2, fz1, STRASSE.x0 - fx0, 0.65);
    }
    rahmen((STRASSE.x1 + fx1) / 2, fz0, fx1 - STRASSE.x1, 0.65);
    rahmen((STRASSE.x1 + fx1) / 2, fz1, fx1 - STRASSE.x1, 0.65);
    rahmen(fx0, fcz, 0.65, fz1 - fz0 + 0.65);
    rahmen(fx1, fcz, 0.65, fz1 - fz0 + 0.65);
  } else {
    s.box((bx0 + bx1) / 2, -0.32, (by0 + by1) / 2, bx1 - bx0 + 0.2, 0.5, by1 - by0 + 0.2, COL.sockel, 0, 0.03);
  }

  const lampen: { x: number; y: number; z: number }[] = [];
  for (const c of layout.cells) if (c.side === 'n' && inside(A, c.rect.x0 + 1, c.rect.y0 + 1) && c.index % 4 === 0) lampen.push({ x: c.rect.x0 + 1.5, y: 1.3, z: c.rect.y0 + 0.5 });
  return { layout, mesh: s.mesh(), dreiecke: s.dreiecke, lampen };
}

function hochbett(s: Sammler, p: Prop, stromAn = true) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.y0 + r.y1) / 2;
  const L = r.y1 - r.y0 - 0.08;
  const B = r.x1 - r.x0 - 0.14;
  const kopfN = !p.flip; // Kopfende nach Norden (kleineres y)
  const kopfZ = kopfN ? -1 : 1;
  const stufe = Math.max(0, Math.min(5, p.variant ?? 0));
  const stahl = stufe === 0 ? '#3a3735' : stufe >= 5 ? COL.chrom : stufe >= 4 ? '#3d434a' : '#2f3338';
  const holz = stufe >= 5 ? '#784f2c' : stufe >= 4 ? '#8f6840' : COL.holz;
  const POSTEN = 1.45;

  // vier Pfosten (Stahl- oder Chromrohr)
  for (const px of [-1, 1]) {
    for (const pz of [-1, 1]) {
      s.box(cx + px * (B / 2 + 0.02), POSTEN / 2, cz + pz * (L / 2), 0.07, POSTEN, 0.07, stahl, 0, 0.01);
    }
  }

  // Bettdeckenfarbe je Komfortstufe
  const decke = stufe === 2 ? COL.decke2 : stufe === 3 ? '#2f4e6d' : stufe === 4 ? '#8f4238' : '#2e6b56';
  // zwei Liegeflächen: Stahlrahmen + je nach Stufe Pritsche bis Luxus-Duvet
  for (const y of [0.3, 0.98]) {
    s.box(cx, y - 0.08, cz, B + 0.06, 0.05, L + 0.04, stufe >= 4 ? holz : stahl, 0, 0.01);
    if (stufe === 0) {
      s.box(cx, y - 0.055, cz, B, 0.035, L - 0.04, '#55585c', 0, 0.015);
    } else {
      const matD = stufe >= 4 ? 0.1 : 0.08;
      s.box(cx, y - 0.04, cz, B, matD, L - 0.02, stufe >= 5 ? '#f4f6f7' : COL.matratze, 0, 0.03);
      s.box(cx, y + 0.035, cz + kopfZ * (L / 2 - 0.16), B * 0.78, 0.07, 0.24, COL.kissen, 0, 0.03);
      if (stufe >= 5) {
        s.box(cx, y + 0.08, cz + kopfZ * (L / 2 - 0.17), B * 0.68, 0.055, 0.2, '#e6ecee', 0, 0.025);
      }
      if (stufe >= 2) {
        s.box(cx, y - 0.002, cz - kopfZ * 0.14, B - 0.04, 0.035, L * 0.58, decke, 0, 0.015);
        s.box(cx, y + 0.018, cz + kopfZ * (L * 0.12), B - 0.05, 0.02, 0.11, '#eef2f4', 0, 0.008); // Laken-Umschlag
      }
    }
    // ab Stufe 3: Holz-Kopfteil & Fußteil-Füllung
    if (stufe >= 3) {
      s.box(cx, y + 0.05, cz + kopfZ * (L / 2 - 0.01), B - 0.02, 0.2, 0.04, holz, 0, 0.008);
      s.box(cx, y + 0.02, cz - kopfZ * (L / 2 - 0.01), B - 0.02, 0.14, 0.035, holz, 0, 0.008);
    }
    // ab Stufe 4: stromabhängige Leselampe am Kopfende
    if (stufe >= 4) {
      const lX = cx - B / 2 + 0.06;
      const lZ = cz + kopfZ * (L / 2 - 0.15);
      s.box(lX, y + 0.26, lZ, 0.04, 0.03, 0.08, '#2b2e33', 0, 0.004);
      s.box(lX + 0.04, y + 0.27, lZ, 0.08, 0.055, 0.06, '#383d44', 0, 0.008);
      s.box(lX + 0.06, y + 0.24, lZ, 0.05, 0.02, 0.045, stromAn ? '#ffdf78' : '#25282c', 0, 0.004);
    }
  }

  // ab Stufe 3: Unterbett-Staukiste bzw. ab Stufe 4 doppelte Rollladen-Schubladen
  if (stufe === 3) {
    s.box(cx - 0.04, 0.09, cz - kopfZ * 0.22, B * 0.72, 0.16, 0.56, COL.holzHell, 0, 0.012);
    s.box(cx - 0.04, 0.16, cz - kopfZ * 0.22, B * 0.75, 0.03, 0.58, holz, 0, 0.006);
  } else if (stufe >= 4) {
    const griff = stufe >= 5 ? '#d4aa4c' : COL.chrom;
    for (const sz of [-0.32, 0.32]) {
      s.box(cx + 0.02, 0.09, cz + sz, B * 0.78, 0.16, 0.52, holz, 0, 0.01);
      s.box(cx + B * 0.42, 0.1, cz + sz, 0.02, 0.03, 0.14, griff, 0, 0.004);
    }
  }

  // ab Stufe 5: Ablagebrett am Kopfpfosten mit gefaltetem Handtuch & Buch
  if (stufe >= 5) {
    const sx = r.x1 - 0.16;
    const sz = cz + kopfZ * (L / 2 - 0.18);
    s.box(sx, 0.48, sz, 0.2, 0.025, 0.26, holz, 0, 0.005);
    s.box(sx, 0.515, sz - 0.04, 0.14, 0.04, 0.12, '#2e6b56', 0, 0.008);
    s.box(sx, 0.51, sz + 0.08, 0.13, 0.03, 0.09, '#b84b39', 0.1, 0.004);
  }

  // Absturzgitter an der Gangseite (Ost) der oberen Liege
  const rx = r.x1 - 0.02;
  const gitter = stufe >= 4 ? stahl : '#2f3338';
  s.box(rx, 1.25, cz + kopfZ * 0.15, 0.03, 0.03, L * 0.62, gitter, 0, 0.005);
  s.box(rx, 1.12, cz + kopfZ * 0.15, 0.03, 0.03, L * 0.62, gitter, 0, 0.005);
  for (const o of [-0.25, 0, 0.25]) s.box(rx, 1.12, cz + kopfZ * (0.15 + o * 1.0), 0.03, 0.26, 0.03, gitter, 0, 0.005);

  // Leiter an der Ostseite am Fußende
  const lx = r.x1 + 0.03;
  const fussPfosten = cz - kopfZ * (L / 2);
  const hol = [fussPfosten + kopfZ * 0.08, fussPfosten + kopfZ * 0.56];
  const leiterHolz = stufe >= 4 ? holz : COL.holzHell;
  for (const z of hol) s.box(lx, 0.6, z, 0.04, 1.2, 0.04, leiterHolz, 0, 0.01);
  for (let i = 0; i < 5; i++) s.box(lx, 0.17 + i * 0.2, (hol[0] + hol[1]) / 2, 0.035, 0.035, Math.abs(hol[0] - hol[1]), leiterHolz, 0, 0.01);
  for (const z of hol) s.box(r.x1 + 0.01, 1.0, z, 0.06, 0.04, 0.04, gitter, 0, 0.01);
}

/** Fernseher: hängt hoch an der Wand, Bildschirm zeigt in den Raum. Rect ist der Wandstreifen; flip = Wand am größeren y/x */
function fernseher(s: Sammler, p: Prop, stromAn = true) {
  const r = p.rect;
  const waagrecht = r.x1 - r.x0 >= r.y1 - r.y0; // Wand läuft in x-Richtung
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.y0 + r.y1) / 2;
  const rich = p.flip ? -1 : 1; // Blickrichtung weg von der Wand
  const hoch = 1.05;
  const bild = stromAn ? COL.tvGlas : '#15181c';
  if (waagrecht) {
    const wz = p.flip ? r.y1 : r.y0;
    s.box(cx, hoch + 0.18, wz + rich * 0.05, 0.12, 0.05, 0.1, '#2f3338', 0, 0.01); // Halter
    s.box(cx, hoch, wz + rich * 0.16, 0.5, 0.3, 0.2, COL.tv, 0, 0.02);
    s.box(cx, hoch, wz + rich * 0.265, 0.44, 0.24, 0.012, bild, 0, 0.004);
  } else {
    const wx = p.flip ? r.x1 : r.x0;
    s.box(wx + rich * 0.05, hoch + 0.18, cz, 0.1, 0.05, 0.12, '#2f3338', 0, 0.01);
    s.box(wx + rich * 0.16, hoch, cz, 0.2, 0.3, 0.5, COL.tv, 0, 0.02);
    s.box(wx + rich * 0.265, hoch, cz, 0.012, 0.24, 0.44, bild, 0, 0.004);
  }
}

/** Keramikfarbe je Ausbaustufe (1–5): 1 vergilbt, 2 Standard, 3–5 weiß bis hochglanzweiß */
const KERAMIK = ['#b9b49c', '#b9b49c', COL.porzellan, '#f2f5f5', '#f7f9fa', '#ffffff'];

function klo(s: Sammler, p: Prop) {
  const r = p.rect;
  const cz = (r.y0 + r.y1) / 2;
  const imBad = p.room.startsWith('duschen');
  const stufe = Math.max(1, Math.min(5, p.variant ?? 2));
  const c = KERAMIK[stufe];
  const wx = r.x1;

  // Abflussanschluss / Wandkonsole
  s.cyl(wx - 0.06, 0.11, cz, 0.045, 0.045, 0.16, stufe <= 1 ? '#7d7762' : COL.chrom, 10);
  // Geformter Keramikfuß + Schüssel + Öffnung + Sitzring
  s.cyl(wx - 0.24, 0.12, cz, 0.12, 0.095, 0.24, c, 12);
  s.cyl(wx - 0.26, 0.285, cz, 0.165, 0.125, 0.1, c, 12);
  s.cyl(wx - 0.265, 0.335, cz, 0.105, 0.085, 0.012, '#3a4850', 12);
  s.cyl(wx - 0.26, 0.346, cz, 0.16, 0.16, 0.024, stufe <= 1 ? '#b2ad96' : '#f2f5f5', 12);

  // Spülkasten an der Rückwand + stufenabhängige Armaturen
  s.box(wx - 0.09, 0.5, cz, 0.13, 0.32, 0.34, c, 0, 0.03);
  s.box(wx - 0.09, 0.67, cz, 0.145, 0.028, 0.36, c, 0, 0.012);
  if (stufe <= 1) {
    s.cyl(wx - 0.09, 0.42, cz + 0.19, 0.015, 0.015, 0.22, '#7c8286', 8);
  } else if (stufe === 2) {
    s.box(wx - 0.09, 0.6, cz + 0.185, 0.03, 0.02, 0.06, COL.chrom, 0, 0.004);
  } else {
    s.box(wx - 0.09, 0.695, cz, 0.05, 0.024, 0.095, COL.chrom, 0, 0.008); // Dual-Spülknopf
    // Toilettenpapierhalter seitlich
    s.box(wx - 0.14, 0.42, cz + 0.25, 0.025, 0.04, 0.09, COL.chrom, 0, 0.004);
    s.cyl(wx - 0.14, 0.42, cz + 0.28, 0.045, 0.045, 0.09, '#f2f2ee', 10);
  }
  if (stufe >= 4) {
    s.box(wx - 0.13, 0.22, cz, 0.18, 0.24, 0.28, c, 0, 0.02); // Verkleideter Ablauf
  }
  if (stufe >= 5) {
    s.box(wx - 0.02, 0.44, cz, 0.03, 0.84, 0.46, '#3b4248', 0, 0.008); // Design-Vorwand
    s.box(wx - 0.16, 0.51, cz, 0.03, 0.28, 0.32, '#f8fafa', 0, 0.015); // Hochgeklappter Deckel
  }

  // Kabinen-Trennwände ausschließlich im Dusch-/WC-Bereich ab Stufe 3
  if (imBad && stufe >= 3) {
    const hw = Math.min(0.46, (r.y1 - r.y0) / 2 - 0.03);
    const len = stufe === 3 ? 0.66 : 0.76;
    const h = stufe === 3 ? 1.04 : stufe === 4 ? 1.24 : 1.32; // stets unter H_HOCH (1.45)
    const wandFarbe = stufe === 3 ? '#cfd5d6' : stufe === 4 ? '#5c6570' : '#3b4248';
    const px = wx - len / 2 - 0.02;
    for (const side of [-1, 1]) {
      const pz = cz + side * hw;
      s.box(px, h / 2 + 0.08, pz, len, h - 0.08, 0.035, wandFarbe, 0, 0.006);
      s.box(wx - len - 0.02, (h + 0.08) / 2, pz, 0.04, h + 0.08, 0.045, stufe >= 5 ? '#8a623c' : COL.chrom, 0, 0.006);
      if (stufe >= 4) {
        s.box(px, h + 0.02, pz, len, 0.03, 0.045, COL.chrom, 0, 0.004);
      }
    }
    if (stufe >= 5) {
      // Teilgeöffneter Kabinenflügel lässt das Innere von oben sichtbar
      s.box(wx - len - 0.03, h / 2 + 0.06, cz + hw - 0.15, 0.03, h - 0.12, 0.26, '#8a623c', 0.35, 0.006);
      s.box(wx - len - 0.04, 0.72, cz + hw - 0.26, 0.04, 0.05, 0.03, COL.chrom, 0, 0.004);
    }
  }
}

/** Waschbecken an der Südwand (niedrige Cutaway-Wand): passt komplett unter/an H_NIEDRIG ohne schwebenden Spiegel */
function waschbecken(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const w = r.y1 - 0.2;
  const stufe = Math.max(1, Math.min(5, p.variant ?? 1));
  const c = KERAMIK[stufe];

  if (stufe <= 1) {
    s.box(cx, 0.27, w + 0.02, 0.09, 0.54, 0.09, '#7c8286', 0, 0.01);
    s.box(cx, 0.54, w, 0.52, 0.11, 0.36, c, 0, 0.025);
    s.box(cx, 0.65, w + 0.09, 0.035, 0.1, 0.04, '#888e92', 0, 0.008);
  } else if (stufe === 2) {
    s.cyl(cx, 0.26, w + 0.02, 0.08, 0.06, 0.52, c, 10);
    s.box(cx, 0.54, w, 0.56, 0.12, 0.38, c, 0, 0.03);
    s.cyl(cx, 0.585, w - 0.02, 0.13, 0.11, 0.03, '#dce4e6', 12);
    s.box(cx, 0.66, w + 0.09, 0.04, 0.12, 0.05, COL.chrom, 0, 0.01);
  } else if (stufe === 3) {
    s.cyl(cx, 0.26, w + 0.02, 0.085, 0.065, 0.52, c, 10);
    s.box(cx, 0.54, w, 0.58, 0.12, 0.4, c, 0, 0.03);
    s.box(cx, 0.58, w + 0.16, 0.56, 0.1, 0.03, '#dfe6e8', 0, 0.006); // bündige Spritzschutzkante auf der Cutaway-Wand
    s.box(cx, 0.68, w + 0.09, 0.035, 0.14, 0.05, COL.chrom, 0, 0.008);
    s.cyl(cx + 0.2, 0.635, w + 0.08, 0.028, 0.03, 0.08, '#3a7a88', 10); // Seifenspender
  } else if (stufe === 4) {
    // Unterschrank + rechteckiger Aufsatzwaschtisch
    s.box(cx, 0.25, w + 0.01, 0.64, 0.48, 0.38, '#4a535c', 0, 0.012);
    s.box(cx, 0.26, w - 0.18, 0.18, 0.025, 0.02, COL.chrom, 0, 0.004);
    s.box(cx, 0.53, w, 0.66, 0.09, 0.42, c, 0, 0.025);
    s.box(cx, 0.575, w - 0.02, 0.44, 0.02, 0.26, '#e2e9eb', 0, 0.01);
    s.box(cx, 0.67, w + 0.09, 0.04, 0.15, 0.06, COL.chrom, 0, 0.008);
    s.box(cx - 0.22, 0.59, w + 0.05, 0.12, 0.035, 0.16, '#e5ebed', 0, 0.008); // Handtuch
    s.cyl(cx + 0.22, 0.62, w + 0.08, 0.03, 0.03, 0.09, '#3a7a88', 10);
  } else {
    // Luxus-Waschtisch: Walnuss-Unterschrank, Terrazzo-Platte, runde Aufsatzschale & Accessoires
    s.box(cx, 0.25, w + 0.01, 0.68, 0.48, 0.4, '#785432', 0, 0.015);
    for (const dx of [-0.15, 0.15]) s.box(cx + dx, 0.3, w - 0.19, 0.025, 0.14, 0.02, '#d4aa4c', 0, 0.004);
    s.box(cx, 0.51, w, 0.72, 0.045, 0.44, '#e6e2d8', 0, 0.012);
    s.cyl(cx, 0.585, w - 0.02, 0.17, 0.14, 0.11, c, 14);
    s.cyl(cx, 0.635, w - 0.02, 0.13, 0.11, 0.02, '#e8eef0', 14);
    s.box(cx, 0.69, w + 0.11, 0.035, 0.17, 0.06, COL.chrom, 0, 0.008);
    s.box(cx - 0.24, 0.555, w + 0.04, 0.13, 0.04, 0.18, '#2e6b56', 0, 0.008);
    s.cyl(cx + 0.24, 0.585, w + 0.08, 0.03, 0.03, 0.1, '#d8b468', 10);
  }
}

function regal(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const sued = !!p.flip;
  const z = sued ? r.y1 - 0.2 : r.y0 + 0.2;
  const front = sued ? -1 : 1;
  const h = sued ? 0.5 : 0.56;
  s.box(cx, h - 0.01, z, 0.9, 0.06, 0.3, COL.holz, 0, 0.012);
  s.box(cx, h / 2, z, 0.9, h, 0.3, COL.holzHell, 0, 0.02);
  s.box(cx, h / 2, z + front * 0.01, 0.82, h - 0.1, 0.3, '#7b5530', 0, 0.01);
  for (let i = 0; i < 4; i++) {
    s.box(cx - 0.3 + i * 0.12, h * 0.66, z + front * 0.08, 0.07, 0.18 + (i % 2) * 0.04, 0.16, ['#c9503a', '#4f8fc0', '#d8c15a', '#5d9b5a'][i], 0, 0.008);
  }
}

function dusche(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const sued = !!p.flip; // Reihe an der Südwand: Kopf zeigt nach Norden (zur Kamera hin sichtbar)
  const w = sued ? r.y1 - 0.08 : r.y0 + 0.08;
  const rich = sued ? -1 : 1; // Blick/Strahl in den Raum
  const stufe = Math.max(1, Math.min(5, p.variant ?? 1));

  const fliese = stufe === 1 ? '#aeb3ab' : stufe <= 2 ? '#c9d4d4' : stufe === 3 ? '#d6e0e0' : stufe === 4 ? '#dfe5e6' : '#ebe6dc';
  const leiste = stufe === 1 ? '#7c8286' : stufe <= 3 ? '#4f7f8a' : stufe === 4 ? '#3b474f' : '#2a2f34';
  const rohr = stufe === 1 ? '#7c8286' : COL.chrom;
  const wandH = sued ? 0.5 : 1.3;
  const pipeTop = sued ? 0.96 : 1.2;

  // Rückwand-Fliesenfeld (Süd-Cutaway 0,50 m hoch, Nordwand 1,30 m)
  s.box(cx, wandH / 2, w - rich * 0.02, 0.94, wandH, 0.05, fliese, 0, 0.01);
  s.box(cx, wandH, w - rich * 0.02, 0.96, 0.045, 0.07, leiste, 0, 0.01);
  if (stufe >= 4 && !sued) {
    s.box(cx, 0.68, w + rich * 0.008, 0.24, 1.12, 0.015, leiste, 0, 0.004);
  }

  // Steigrohr, Mischer & Duschkopf je Stufe
  s.box(cx, pipeTop / 2, w + rich * 0.05, 0.04, pipeTop, 0.04, rohr, 0, 0.01);
  s.box(cx, pipeTop, w + rich * 0.13, 0.04, 0.04, 0.22, rohr, 0, 0.01);
  const armW = stufe >= 4 ? 0.24 : stufe >= 2 ? 0.16 : 0.1;
  s.cyl(cx, pipeTop - 0.04, w + rich * 0.25, armW / 2, armW / 2 + 0.02, 0.04, rohr, 12);
  s.box(cx, sued ? 0.68 : 0.92, w + rich * 0.06, stufe >= 3 ? 0.22 : 0.1, 0.08, 0.05, rohr, 0, 0.01);

  if (stufe >= 3) {
    // Handbrause + Seifenablage
    s.box(cx - 0.18, sued ? 0.76 : 0.94, w + rich * 0.07, 0.03, 0.2, 0.035, COL.chrom, 0, 0.008);
    s.box(cx + 0.24, sued ? 0.44 : 0.78, w + rich * 0.08, 0.18, 0.025, 0.09, stufe >= 5 ? '#2a2f34' : COL.chrom, 0, 0.004);
    s.cyl(cx + 0.24, (sued ? 0.44 : 0.78) + 0.055, w + rich * 0.08, 0.025, 0.025, 0.08, stufe >= 5 ? '#2e6b56' : '#d6823a', 8);
  }
  if (stufe >= 4) {
    // Zweite Brausedüse / Seitenarm
    s.box(cx - 0.16, pipeTop - 0.06, w + rich * 0.1, 0.12, 0.03, 0.03, COL.chrom, 0, 0.004);
  }

  // Seitliche Trennwände ab Stufe 3, Milchglas-Kabine ab Stufe 5 (unter Berücksichtigung des Süd-Cutaways)
  if (stufe >= 3) {
    const divH = sued ? 0.54 : 1.22;
    const divD = stufe >= 4 ? 0.84 : 0.74;
    const divZ = w + rich * (divD / 2 + 0.02);
    for (const side of [-1, 1]) {
      const dx = cx + side * 0.46;
      if (stufe >= 5) {
        s.glas(dx, divH / 2 + 0.03, divZ, 0.025, divH, divD, '#d6ecee');
        s.box(dx, divH / 2 + 0.03, w + rich * (divD + 0.02), 0.035, divH, 0.035, '#2a2f34', 0, 0.004);
        s.box(dx, divH + 0.03, divZ, 0.035, 0.03, divD, '#2a2f34', 0, 0.004);
      } else {
        const panelCol = stufe === 3 ? '#cfd5d6' : '#8b959e';
        s.box(dx, divH / 2 + 0.03, divZ, 0.03, divH, divD, panelCol, 0, 0.006);
        s.box(dx, divH + 0.03, divZ, 0.038, 0.03, divD, leiste, 0, 0.004);
      }
    }
  }

  // Duschtasse mit Abfluss (ab Stufe 5 dunkle Wanne mit Teakholz-Lattenrost)
  const wanneCol = stufe === 1 ? '#5e6466' : stufe <= 3 ? '#6c9ba0' : stufe === 4 ? '#4d6e75' : '#3b4247';
  s.box(cx, 0.015, w + rich * 0.45, 0.86, 0.03, 0.8, wanneCol, 0, 0.005);
  s.box(cx, 0.033, w + rich * 0.45, stufe >= 4 ? 0.48 : 0.14, 0.01, 0.14, stufe >= 2 ? '#a4aeb3' : '#23282b', 0, 0.002);
  if (stufe >= 5) {
    for (let i = -2; i <= 2; i++) {
      s.box(cx, 0.042, w + rich * 0.45 + i * 0.11, 0.68, 0.016, 0.065, '#9c6b3b', 0, 0.003);
    }
  }
}

/**
 * Schalterkabinen der Aufnahme (Richtung wie im Referenzbild): helle Trennwände zwischen den Plätzen,
 * über dem Tresen eine Gitterscheibe mit Durchreiche, hinten Aktenschränke, davor Stuhl und Schreibtischplatte.
 */
function aufnahmeKabinen(s: Sammler) {
  const wand = '#d9d4cc';
  const stahl = '#2a2d30';
  const tiefe = 3.1; // von der Kundenseite des Tresens (y -0,1) bis zur Rückwand
  // Trennwände (5 Stück, zwischen und neben den vier Plätzen), Kappe oben
  for (let i = 0; i <= MAX_SCHALTER; i++) {
    const x = SCHALTER_X0 - SCHALTER_PITCH / 2 + i * SCHALTER_PITCH + (i === 0 ? 0.05 : i === MAX_SCHALTER ? -0.05 : 0);
    s.box(x, 0.45, -0.1 - tiefe / 2, 0.08, 0.9, tiefe, wand, 0, 0.01);
    s.box(x, 0.92, -0.1 - tiefe / 2, 0.12, 0.05, tiefe + 0.04, '#f0ece2', 0, 0.01);
  }
  for (let i = 0; i < MAX_SCHALTER; i++) {
    const cx = SCHALTER_X0 + i * SCHALTER_PITCH;
    // Gitterscheibe über dem Tresen: Rahmen, Stäbe, in der Mitte eine Durchreiche
    s.box(cx, 1.32, -0.14, 1.3, 0.04, 0.05, stahl, 0, 0.01);
    s.box(cx, 0.64, -0.14, 1.3, 0.04, 0.05, stahl, 0, 0.01);
    for (let j = 0; j < 9; j++) {
      const x = cx - 0.6 + j * 0.15;
      if (Math.abs(x - cx) < 0.2) continue; // Durchreiche
      s.box(x, 0.98, -0.14, 0.025, 0.68, 0.025, '#4a4f55', 0, 0.006);
    }
    // Metall-Aktenschrank an der Rückwand (grau, drei Schubladen mit Griffen, keine Bücher)
    const x = cx + 0.45;
    s.box(x, 0.55, -3.0, 0.5, 1.1, 0.5, '#7d858c', 0, 0.01);
    for (let k = 0; k < 3; k++) {
      s.box(x, 0.2 + k * 0.34, -2.74, 0.44, 0.28, 0.02, '#6a727a', 0, 0.004);
      s.box(x, 0.28 + k * 0.34, -2.72, 0.16, 0.03, 0.02, '#1e2124', 0, 0.004);
    }
    // Stuhl des Angestellten
    s.box(cx, 0.28, -2.1, 0.4, 0.05, 0.4, stahl, 0, 0.01);
    s.box(cx, 0.15, -2.1, 0.06, 0.3, 0.06, stahl, 0, 0.01);
    s.box(cx, 0.55, -2.3, 0.4, 0.5, 0.05, '#3a3f45', 0, 0.01);
  }
}

/**
 * Ankunftsbereich: Wachhaus und Schranke am Tor, Absperrung und Sicherheitsbogen vom Haltepunkt des Busses
 * bis zur Aufnahme, Flutlichter und Lautsprecher im Fahrzeughof.
 */
function baueAnkunft(s: Sammler, v: Vorlagen | undefined, layout: Layout) {
  const m = (name: string, x: number, z: number, dreh = 0, mass = 0.62) => {
    if (v?.[name]) s.modell(v[name].scene.clone(), x, z, dreh, mass);
  };
  const M = layout.mauer;
  // Aufnahmehalle: Standmarken vor den Schaltern und Wartelinie (gelb) auf dem Boden
  for (let i = 0; i < MAX_SCHALTER; i++) s.box(SCHALTER_X0 + i * SCHALTER_PITCH, 0.012, SCHALTER_STAND_Y, 0.7, 0.01, 0.7, '#c9a02c', 0, 0.001);
  const waitW = MAX_SCHALTER * SCHALTER_PITCH;
  const waitCx = SCHALTER_X0 + ((MAX_SCHALTER - 1) * SCHALTER_PITCH) / 2;
  s.box(waitCx, 0.012, 1.3, waitW, 0.01, 0.06, '#c9a02c', 0, 0.001);
  aufnahmeKabinen(s);
  // Wachhaus und Schranke neben dem Tor (innen)
  m('security-gatehouse', M.x0 + 2.2, -1.8, Math.PI / 2, 0.36);
  m('lifting-barrier-arm', M.x0 + 3.4, -0.35, 0, 0.55);
  // Gepflasterte Ein- und Ausgangswege mit niedrigen Führungsgeländern vor Aufnahme und Rückgabe
  const pfad = (z0: number, z1: number) => {
    s.kachel(-11.2, (z0 + z1) / 2, 2.4, z1 - z0, '#66686b', 0.009);
    s.box(-12.36, 0.014, (z0 + z1) / 2, 0.08, 0.014, z1 - z0, '#b5b2a8', 0, 0.002);
    for (const gz of [z0 - 0.04, z1 + 0.04]) {
      s.box(-11.2, 0.74, gz, 2.28, 0.04, 0.04, '#6d757d', 0, 0.006);
      s.box(-11.2, 0.38, gz, 2.28, 0.03, 0.03, '#4c5258', 0, 0.006);
      for (const px of [-12.28, -11.52, -10.76, -10.06]) s.box(px, 0.39, gz, 0.05, 0.78, 0.05, '#2c3034', 0, 0.006);
    }
  };
  pfad(-0.1, 2.1);
  pfad(8.7, 11.3);
  // Metalldetektor-Bogen sauber im Eingangs-Foyer vor Schalter 1
  m('walk-through-security-arch', GATE_X + 1.0, 1.0, Math.PI / 2);
  // Innere Sicherheitszone zwischen Hauptflur und Zellenblöcken (Zaun entlang x=4 + Kontrollposten)
  const zMax = Math.min(M.y1, Math.max(10, (layout.wings - 1) * WING_PITCH + 4));
  for (let gy = -8; gy < zMax; gy++) {
    if (!layout.roomAt(3, gy) && !layout.roomAt(4, gy)) {
      hofZaun(s, v, { gx: 4, gy, axis: 'x' }, 4.0, gy + 0.5, 1.45);
    }
  }
  s.kachel(2.3, 4.3, 2.2, 2.2, '#4c5056', 0.006);
  if (v?.['security-gatehouse']) m('security-gatehouse', 2.3, 4.3, Math.PI / 2, 0.3);
  else s.box(2.3, 0.65, 4.3, 1.1, 1.3, 1.1, '#586068', 0, 0.01);
  // Sirenen auf den Dächern der vier Eckwachtürme (neben dem Suchscheinwerfer)
  if (v?.['pa-horn-post']) {
    for (const [cx, cy] of [[M.x0, M.y0], [M.x1, M.y0], [M.x0, M.y1], [M.x1, M.y1]]) {
      s.modell(v['pa-horn-post'].scene.clone(), cx + 0.35, cy - 0.35, Math.PI / 4, 0.22, undefined, 3.4);
    }
  }
  m('speed-limit-sign', STRASSE_SPUR_X - 1.3, -9, Math.PI / 2, 0.5);
}

/** Höhe der Gittertür je Türart */
export const tuerHoehe = (kind: string) =>
  kind === 'tor' ? 2.4 : kind === 'schleuse' ? SCHLEUSE_H : kind === 'eingang' ? 1.25 : 1.2;

/** Gittertür (Rahmen + Stäbe), eine Kachel breit entlang +x, Drehpunkt im Ursprung */
export function baueTuer(hh: number, kind = 'zelle', v?: Vorlagen): THREE.Mesh {
  if (kind === 'schleuse' || kind === 'schleuse-fest') return schleusenGitter(kind === 'schleuse');
  const asset = v ? tuerAsset(kind, v) : null;
  if (asset) return asset;
  const s = new Sammler();
  for (const x of [0.03, 0.97]) s.box(x, hh / 2, 0, 0.06, hh, 0.06, COL.tuerRahmen, 0, 0.015);
  s.box(0.5, hh - 0.03, 0, 0.98, 0.07, 0.07, COL.tuerRahmen, 0, 0.015);
  s.box(0.5, 0.05, 0, 0.98, 0.05, 0.05, COL.tuerRahmen, 0, 0.015);
  for (let i = 0; i < 5; i++) s.box(0.14 + i * 0.18, hh / 2 - 0.02, 0, 0.03, hh - 0.1, 0.03, COL.chrom, 0, 0.008);
  return s.mesh();
}

/** Höhe der Schleusengitter (passend zur Wand- und Türsturz-Höhe) */
export const SCHLEUSE_H = 1.35;

/**
 * Schleusengitter: Stahlrahmen, dichte senkrechte Stäbe, zwei Querriegel.
 * Der bewegliche Flügel trägt zusätzlich einen dunklen Riegelbalken auf Hüfthöhe.
 */
function schleusenGitter(beweglich: boolean): THREE.Mesh {
  const s = new Sammler();
  const H = SCHLEUSE_H;
  const stahl = '#25282c';
  const hell = '#3a3f45';
  // Rahmen: zwei Seitenholme, oben und unten ein Riegel
  for (const x of [0.03, 0.97]) s.box(x, H / 2, 0, 0.06, H, 0.07, stahl, 0, 0.01);
  s.box(0.5, H - 0.03, 0, 0.98, 0.06, 0.07, stahl, 0, 0.01);
  s.box(0.5, 0.04, 0, 0.98, 0.05, 0.07, stahl, 0, 0.01);
  // Querriegel
  for (const y of [0.46, 0.92]) s.box(0.5, y, 0, 0.92, 0.04, 0.05, hell, 0, 0.01);
  // senkrechte Stäbe
  for (let i = 0; i < 8; i++) s.box(0.1 + i * 0.115, H / 2, 0, 0.03, H - 0.1, 0.03, hell, 0, 0.008);
  if (beweglich) {
    s.box(0.5, 0.72, 0.0, 0.94, 0.12, 0.06, '#141618', 0, 0.01); // Riegelbalken
    s.box(0.5, 0.72, 0.04, 0.18, 0.18, 0.03, '#2a2d30', 0, 0.01);  // Schlosskasten
  }
  return s.mesh();
}

/** Türblatt aus den Polyfork-Modellen (Drehpunkt = Scharnier bei x=0, Blatt reicht bis x≈1). */
const TUER_ASSET: Record<string, { name: string; blatt: string; ohneSchloss?: boolean }> = {
  zelle: { name: 'barred-cell-door', blatt: 'door' },
  schleuse: { name: 'barred-cell-door', blatt: 'door' },
  'schleuse-fest': { name: 'barred-cell-door', blatt: 'door', ohneSchloss: true },
  hof: { name: 'barred-cell-door', blatt: 'door' },
  kantine: { name: 'door-set-single', blatt: 'door-leaf' },
  duschen: { name: 'door-set-single', blatt: 'door-leaf' },
  bibliothek: { name: 'door-set-single', blatt: 'door-leaf' },
  feuertuer: { name: 'fire-door-set', blatt: 'door-leaf' },
  eingang: { name: 'fire-door-set', blatt: 'door-leaf' },
};
const TUER_MASS = 0.62;

function tuerAsset(kind: string, v: Vorlagen): THREE.Mesh | null {
  const def = TUER_ASSET[kind];
  const g = def && v[def.name];
  if (!g) return null;
  let blatt: THREE.Object3D | undefined;
  g.scene.traverse((o) => { if (o.name === def.blatt) blatt = o; });
  if (!blatt) return null;
  const b = blatt.clone();
  if (def.ohneSchloss) { const w: THREE.Object3D[] = []; b.traverse((o) => { if (o.name === 'lock-wheel') w.push(o); }); w.forEach((o) => o.parent?.remove(o)); }
  if (def.name === 'fire-door-set') { b.matrix.identity(); b.matrix.decompose(b.position, b.quaternion, b.scale); } // im Modell steht das Blatt offen
  b.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(b);
  const breite = box.max.x - box.min.x;
  const hoehe = Math.max(0.1, box.max.y - box.min.y);
  const streck = 0.96 / (breite * TUER_MASS);
  b.scale.y *= tuerHoehe(kind) / (hoehe * TUER_MASS);
  // Orange-Rot der Feuertüren auf dunkles Stahlgrau umfärben (Orange gehört exklusiv den Häftlingen)
  const farbe =
    def.name === 'fire-door-set'
      ? (c: THREE.Color) => (c.r > 0.4 && c.r > c.b * 1.7 ? new THREE.Color(kind === 'eingang' ? '#363e47' : '#45505b') : c)
      : undefined;
  const s = new Sammler();
  s.modell(b, 0.5, 0, 0, TUER_MASS, farbe, 0, streck);
  return s.mesh();
}

/** Maßstab des Zaun-Assets: ein Lauf ist 4 m lang und 3 m hoch → 3 Kacheln lang, ca. 2,3 hoch */
const ZAUN_MASS = 0.75;
const ZAUN_LAUF = 4 * ZAUN_MASS;

/**
 * Außenzaun aus dem Polyfork-Asset „perimeter-security-fence-run“ (Pfosten, Maschen, Stacheldraht-Ausleger).
 * Die Läufe werden je Seite gleichmäßig auf die Länge gestreckt; die Ausleger zeigen nach außen.
 */
function baueAussenzaun(s: Sammler, vorlage: THREE.Object3D, layout: Layout) {
  const M = layout.mauer;
  const seite = (x0: number, y0: number, x1: number, y1: number, dreh: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.round(len / ZAUN_LAUF));
    const sx = len / n / ZAUN_LAUF;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n;
      s.modell(vorlage.clone(), x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, dreh, ZAUN_MASS, undefined, 0, sx);
    }
  };
  seite(M.x0, M.y0, M.x1, M.y0, Math.PI);       // Nord, Ausleger nach Norden
  seite(M.x0, M.y1, M.x1, M.y1, 0);             // Süd
  seite(M.x1, M.y0, M.x1, M.y1, Math.PI / 2);   // Ost
  // West: Lücke fürs Tor
  seite(M.x0, M.y0, M.x0, TOR_Y, -Math.PI / 2);
  seite(M.x0, TOR_Y + TOR_W, M.x0, M.y1, -Math.PI / 2);
  // Torpfeiler aus Beton, oben Flutlichtköpfe (leuchten nach innen in den Hof)
  for (const gy of [TOR_Y - 0.2, TOR_Y + TOR_W + 0.2]) {
    s.box(M.x0, 1.5, gy, 0.45, 3.0, 0.45, '#8c8a82', 0, 0.02);
    s.box(M.x0, 3.05, gy, 0.6, 0.1, 0.6, '#4a4e54', 0, 0.02);
    for (const dz of [-0.17, 0.17]) {
      s.box(M.x0 + 0.12, 3.3, gy + dz, 0.3, 0.3, 0.26, '#2c3034', 0, 0.01);   // Gehäuse
    }
  }
  // Laufschiene des Schiebetors im Boden
  s.box(M.x0, 0.02, TOR_Y + TOR_W / 2, 0.12, 0.04, TOR_W + 0.4, '#3c4045', 0, 0.01);
}

/** Torflügel (eine Kachel breit, entlang +x, Drehpunkt im Ursprung) aus dem Zaun-Asset */
export function baueTorFluegel(v: Vorlagen): THREE.Mesh | null {
  const z = v['perimeter-security-fence-run'];
  if (!z) return null;
  const s = new Sammler();
  s.modell(z.scene.clone(), 0.5, 0, 0, ZAUN_MASS, undefined, 0, 1 / ZAUN_LAUF);
  s.box(0.5, 0.06, 0, 1, 0.1, 0.06, '#3c4045', 0, 0.01); // Laufrolle unten
  return s.mesh();
}

/** Maschendrahtzaun: ein Lauf je Kante (Polyfork „mesh-perimeter-fence-run“, 2 m hoch, ohne Stacheldraht) */
const HOF_ZAUN_MASS = 0.82;
const HOF_ZAUN_LAUF = 0.968 * HOF_ZAUN_MASS;
function hofZaun(s: Sammler, v: Vorlagen | undefined, e: { gx: number; gy: number; axis: 'x' | 'y' }, mx: number, my: number, hoehe?: number) {
  const z = v?.['mesh-perimeter-fence-run'];
  if (!z) {
    zeichneZaun(s, [e], [{ gx: e.gx, gy: e.gy }, e.axis === 'x' ? { gx: e.gx, gy: e.gy + 1 } : { gx: e.gx + 1, gy: e.gy }], () => true, hoehe ?? 1.9);
    return;
  }
  // Das Modell läuft entlang z; in ein Hilfsobjekt gedreht, läuft es entlang x und wird auf eine ganze Kachel gestreckt
  const huelle = new THREE.Group();
  const zaunObj = z.scene.clone();
  const yOff = hoehe ? 0.22 : 0;
  if (hoehe) zaunObj.scale.y = Math.max(0.4, (hoehe - yOff) / (2 * HOF_ZAUN_MASS));
  huelle.add(zaunObj);
  huelle.rotation.y = Math.PI / 2;
  s.modell(huelle, mx, my, e.axis === 'x' ? Math.PI / 2 : 0, HOF_ZAUN_MASS, undefined, yOff, 1 / HOF_ZAUN_LAUF);
}

function baustellenHuetchen(s: Sammler, x: number, z: number) {
  s.box(x, 0.02, z, 0.22, 0.04, 0.22, '#23262a', 0, 0.008);
  s.cyl(x, 0.16, z, 0.024, 0.085, 0.25, '#e86820', 10);
  s.cyl(x, 0.175, z, 0.048, 0.062, 0.055, '#f2f4f5', 10);
}

function baustellenSchranke(s: Sammler, sx: number, sz: number, len: number, quer: boolean, farbe: string) {
  s.box(sx, 0.42, sz, quer ? len : 0.08, 0.2, quer ? 0.08 : len, farbe, 0, 0.01);
  s.box(sx, 0.42, sz, quer ? len * 0.88 : 0.09, 0.055, quer ? 0.09 : len * 0.88, '#eef0f2', 0, 0.004);
  s.box(sx, 0.16, sz, quer ? len : 0.06, 0.06, quer ? 0.06 : len, '#363a40', 0, 0.01);
  for (const p of [-len / 2 + 0.12, len / 2 - 0.12]) {
    s.box(quer ? sx + p : sx, 0.3, quer ? sz : sz + p, 0.08, 0.6, 0.08, '#363a40', 0, 0.01);
  }
}

function bauGeruest(s: Sammler, cx: number, cz: number, w: number, d: number, h = 1.2) {
  const rohr = '#848d96';
  const hw = w / 2;
  const hd = d / 2;
  for (const px of [-hw, hw]) {
    for (const pz of [-hd, hd]) {
      s.box(cx + px, h / 2, cz + pz, 0.055, h, 0.055, rohr, 0, 0.008);
      s.box(cx + px, 0.015, cz + pz, 0.12, 0.03, 0.12, '#3a3f45', 0, 0.004);
    }
    s.box(cx + px, h * 0.68, cz, 0.04, 0.04, d, rohr, 0, 0.005);
    s.box(cx + px, h - 0.04, cz, 0.04, 0.04, d, '#fb8b24', 0, 0.005);
  }
  for (const pz of [-hd, hd]) {
    s.box(cx, h * 0.68, cz + pz, w, 0.04, 0.04, rohr, 0, 0.005);
    s.box(cx, h - 0.04, cz + pz, w, 0.04, 0.04, '#fb8b24', 0, 0.005);
  }
  const deckY = h * 0.7;
  for (const dx of [-0.18, 0.18]) {
    s.box(cx + dx * w * 0.6, deckY, cz, w * 0.38, 0.04, d - 0.08, COL.holzHell, 0, 0.008);
  }
}

function baueZellenBaustelle(s: Sammler, r: Rect, layout: Layout) {
  const { x0, y0, x1, y1 } = r;
  const w = x1 - x0;
  const d = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cz = (y0 + y1) / 2;
  const flurSued = layout.roomAt(cx, y1 + 0.5)?.type === 'flur';
  const openZ = flurSued ? y1 : y0;
  const backZ = flurSued ? y0 : y1;
  const inZ = flurSued ? -1 : 1; // zeigt vom Gang ins Innere der Bucht

  // Frische Betonplatte + Sicherheitsrand
  s.kachel(cx, cz, w - 0.06, d - 0.06, '#565a60', 0.008);
  s.box(cx, 0.02, openZ + inZ * 0.08, w - 0.12, 0.018, 0.07, '#fb8b24', 0, 0.002);
  s.box(cx, 0.02, backZ - inZ * 0.08, w - 0.12, 0.018, 0.07, '#fb8b24', 0, 0.002);

  // Gestaffelte Ytong-/Betonstein-Halbwände an Rück- und Seitenwänden + Bewehrungsstäbe
  const steinA = '#7b7f85';
  const steinB = '#6a6e74';
  const nSteine = Math.max(4, Math.round((w - 0.4) / 0.56));
  const step = (w - 0.7) / (nSteine - 1);
  for (let i = 0; i < nSteine; i++) {
    const bx = x0 + 0.35 + i * step;
    s.box(bx, 0.24, backZ - inZ * 0.1, 0.52, 0.48, 0.14, i % 2 ? steinA : steinB, 0, 0.01);
    if (i < nSteine - 1) {
      s.box(bx + step / 2, 0.58, backZ - inZ * 0.1, 0.48, 0.22, 0.13, i % 2 ? steinB : steinA, 0, 0.01);
    }
    s.cyl(bx, 0.72, backZ - inZ * 0.1, 0.012, 0.012, 0.32, '#2d3136', 6);
  }
  for (const sx of [x0 + 0.1, x1 - 0.1]) {
    s.box(sx, 0.3, backZ - inZ * (d * 0.24), 0.14, 0.6, d * 0.42, steinA, 0, 0.01);
    s.box(sx, 0.16, cz + inZ * (d * 0.08), 0.14, 0.32, d * 0.32, steinB, 0, 0.01);
    s.cyl(sx, 0.52, cz + inZ * (d * 0.18), 0.012, 0.012, 0.36, '#2d3136', 6);
  }

  // Stahl-/Holz-Baugerüst in der Bucht
  bauGeruest(s, cx + w * 0.19, cz - inZ * (d * 0.08), Math.min(1.45, w * 0.36), Math.min(2.0, d * 0.5), 1.22);

  // Steine- & Bretterstapel auf Palette
  const px = cx - w * 0.22;
  const pz = backZ - inZ * (d * 0.28);
  s.box(px, 0.04, pz, 0.9, 0.06, 0.75, '#7d6242', 0, 0.008);
  s.box(px - 0.06, 0.19, pz, 0.72, 0.24, 0.58, steinB, 0, 0.012);
  s.box(px + 0.06, 0.36, pz, 0.62, 0.14, 0.48, '#a44e3b', 0, 0.01);
  s.box(cx - w * 0.21, 0.12, cz + inZ * (d * 0.16), 1.2, 0.1, 0.38, COL.holzHell, 0.12, 0.008);

  // Gang-Absperrschranke & 2 Pylonen
  baustellenSchranke(s, cx, openZ + inZ * 0.14, w - 0.38, true, '#fb8b24');
  baustellenHuetchen(s, x0 + 0.45, openZ + inZ * 0.45);
  baustellenHuetchen(s, x1 - 0.45, openZ + inZ * 0.45);
}

function baueBlockBaustelle(s: Sammler, r: Rect) {
  const { x0, y0, x1, y1 } = r;
  const w = x1 - x0;
  const d = y1 - y0;
  const cx = (x0 + x1) / 2;
  const cz = (y0 + y1) / 2;
  s.kachel(cx, cz, w, d, '#4b4e54', 0.006);

  // Absperrschranken & Pylonen
  for (const bx of [x0 + 2.5, x1 - 2.5]) {
    baustellenSchranke(s, bx, y0 + 0.25, 2.6, true, '#fb8b24');
    baustellenSchranke(s, bx, y1 - 0.25, 2.6, true, '#fb8b24');
  }
  baustellenSchranke(s, x1 - 0.25, cz, Math.min(4, d - 1.5), false, '#fb8b24');
  for (const hx of [x0 + 0.55, x1 - 0.55]) {
    for (const hz of [y0 + 0.55, y1 - 0.55]) baustellenHuetchen(s, hx, hz);
  }

  // Bewehrungsgitter (Rebar) auf dem Fundament
  const gw = Math.max(4, w - 5.0);
  const gd = Math.max(2.6, d - 3.6);
  for (let i = -2; i <= 2; i++) {
    s.box(cx, 0.055, cz + i * (gd / 4.4), gw, 0.025, 0.025, '#2b3036', 0, 0.004);
  }
  for (let i = -3; i <= 3; i++) {
    s.box(cx + i * (gw / 6.4), 0.07, cz, 0.025, 0.025, gd, '#2b3036', 0, 0.004);
  }

  // Zwei vollwertige Baugerüst-Rahmen
  bauGeruest(s, cx - w * 0.22, cz - 0.4, 2.4, 1.5, 1.55);
  bauGeruest(s, cx + w * 0.2, cz + 0.35, 2.4, 1.5, 1.55);

  // Paletten mit Betonsteinen, Ziegeln, Bauholz & Plane
  s.box(x0 + 1.4, 0.18, y1 - 1.3, 1.0, 0.36, 0.7, '#7c7e82', 0, 0.02);
  s.box(x0 + 1.4, 0.42, y1 - 1.3, 0.85, 0.16, 0.55, '#6a6d72', 0, 0.02);
  s.box(x0 + 2.8, 0.14, y1 - 1.2, 1.4, 0.24, 0.48, '#7e6545', 0.08, 0.02);
  s.box(x0 + 1.6, 0.22, y0 + 1.25, 0.95, 0.38, 0.65, '#a44d3a', 0, 0.02);
  s.box(x0 + 3.0, 0.2, y0 + 1.2, 1.1, 0.34, 0.75, '#325d88', -0.05, 0.03);
}

/** Zeichnet 3D-Markierungen, „+“-Felder und Baustellen-Optik ausschließlich bei aktivem Neubau */
function baueBauSlots(s: Sammler, layout: Layout, buildingCells = 0, buildingBlock = false) {
  for (const slot of bauSlotsFuer(layout, buildingCells)) {
    const { x0, y0, x1, y1 } = slot.rect;
    const w = x1 - x0;
    const d = y1 - y0;
    const cx = (x0 + x1) / 2;
    const cz = (y0 + y1) / 2;
    if (slot.kind === 'zelle-bau') {
      baueZellenBaustelle(s, slot.rect, layout);
      continue;
    }
    const aktiv = slot.kind === 'block' && buildingBlock;
    const farbe = aktiv ? '#fb8b24' : '#c9a02c';
    if (slot.kind === 'block') {
      if (buildingBlock) baueBlockBaustelle(s, slot.rect);
      else s.kachel(cx, cz, w, d, '#45484d', 0.005);
    }
    // Bodenrahmen & zentriertes „+“-Symbol
    const ins = 0.2;
    const rw = Math.max(0.8, w - ins * 2);
    const rd = Math.max(0.8, d - ins * 2);
    s.box(cx, 0.018, y0 + ins, rw, 0.016, 0.1, farbe, 0, 0.002);
    s.box(cx, 0.018, y1 - ins, rw, 0.016, 0.1, farbe, 0, 0.002);
    s.box(x0 + ins, 0.018, cz, 0.1, 0.016, rd, farbe, 0, 0.002);
    s.box(x1 - ins, 0.018, cz, 0.1, 0.016, rd, farbe, 0, 0.002);
    if (!aktiv) {
      s.box(cx, 0.016, cz, 1.7, 0.012, 1.7, '#2a2d32', 0, 0.01);
      s.box(cx, 0.028, cz, 1.2, 0.016, 0.28, '#d4aa32', 0, 0.005);
      s.box(cx, 0.028, cz, 0.28, 0.016, 1.2, '#d4aa32', 0, 0.005);
    }
  }
}
