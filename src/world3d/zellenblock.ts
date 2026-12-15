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
  kind: 'zelle' | 'block' | 'hof' | 'bibliothek';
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

/** Sichtbare Bauslots auf der Karte (nächste freie Zelle, neuer Zellenblock, Ruinen-Ausbau) */
export function bauSlotsFuer(layout: Layout): BauSlot[] {
  const slots: BauSlot[] = [];
  let zelleRect: Rect | null = null;
  outer: for (let w = 0; w < layout.wings; w++) {
    const wy = w * WING_PITCH;
    for (let gx = CELL_X0; gx + CELL_W <= CELL_X0 + WING_LEN; gx += CELL_W) {
      for (const y0 of [wy - CELL_D, wy + 2]) {
        if (istRohbauZelle(layout, gx, y0) && istRohbauZelle(layout, gx + CELL_W - 1, y0)) {
          zelleRect = { x0: gx, y0, x1: gx + CELL_W, y1: y0 + CELL_D };
          break outer;
        }
      }
    }
  }
  if (zelleRect) slots.push({ id: 'slot-zelle', kind: 'zelle', label: 'ZELLE', rect: zelleRect });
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
}

/** Ganze Welt (alle Räume, Hof, Mauer, Straße) oder nur der Zellenblock */
export function baueZellenblock(ausschnitt: Ausschnitt, ganz = false, vorlagen?: Vorlagen, layoutIn?: Layout, mitFahrzeugen = true, opts: ZellenblockOptionen = {}) {
  const layout: Layout = layoutIn ?? (ganz
    ? buildLayout(12, 4, { furnish: { bed: 1, shelf: true, tv: true }, showers: 4, generators: 2, tanks: 2, hof: { sitz: true, basket: true, gym: true }, bibliothek: 2 })
    : buildLayout(12, 1, { furnish: { bed: 1, shelf: true, tv: true }, showers: 4 }));
  const s = new Sammler();
  const A = ausschnitt;
  const stromAn = opts.power !== false;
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
    if (p.kind === 'hochbett') hochbett(s, p);
    else if (p.kind === 'klo') klo(s, r, p.variant);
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
    baueBauSlots(s, layout);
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

function hochbett(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.y0 + r.y1) / 2;
  const L = r.y1 - r.y0 - 0.08;
  const B = r.x1 - r.x0 - 0.14;
  const kopfN = !p.flip; // Kopfende nach Norden (kleineres y)
  const kopfZ = kopfN ? -1 : 1;
  const stufe = p.variant ?? 0;
  const stahl = '#2f3338';
  const POSTEN = 1.45;
  // vier Pfosten (Stahlrohr)
  for (const px of [-1, 1]) for (const pz of [-1, 1]) s.box(cx + px * (B / 2 + 0.02), POSTEN / 2, cz + pz * (L / 2), 0.07, POSTEN, 0.07, stahl, 0, 0.01);
  // zwei Liegeflächen: Stahlrahmen + je nach Komfort-Stufe Pritschenmatte, Matratze+Kissen oder mit Tagesdecke
  for (const y of [0.3, 0.98]) {
    s.box(cx, y - 0.08, cz, B + 0.06, 0.05, L + 0.04, stahl, 0, 0.01);
    if (stufe === 0) {
      s.box(cx, y - 0.055, cz, B, 0.035, L - 0.04, '#55585c', 0, 0.015);
    } else {
      s.box(cx, y - 0.04, cz, B, 0.08, L - 0.02, COL.matratze, 0, 0.03);
      s.box(cx, y + 0.03, cz + kopfZ * (L / 2 - 0.16), B * 0.78, 0.07, 0.24, COL.kissen, 0, 0.03);
      if (stufe >= 2) s.box(cx, y - 0.005, cz - kopfZ * 0.14, B - 0.04, 0.03, L * 0.58, COL.decke2, 0, 0.015);
    }
  }
  // Absturzgitter an der Gangseite (Ost) der oberen Liege: Handlauf und Streben, Lücke fürs Aufsteigen am Fußende
  const rx = r.x1 - 0.02;
  s.box(rx, 1.25, cz + kopfZ * 0.15, 0.03, 0.03, L * 0.62, stahl, 0, 0.005);
  s.box(rx, 1.12, cz + kopfZ * 0.15, 0.03, 0.03, L * 0.62, stahl, 0, 0.005);
  for (const o of [-0.25, 0, 0.25]) s.box(rx, 1.12, cz + kopfZ * (0.15 + o * 1.0) , 0.03, 0.26, 0.03, stahl, 0, 0.005);
  // Leiter: fest am Gestell, an der Ostseite am Fußende. Zwei Holme von Boden bis über die obere Liege,
  // Sprossen dazwischen; ein Holm sitzt direkt am Fußpfosten.
  const lx = r.x1 + 0.03;
  const fussPfosten = cz - kopfZ * (L / 2);
  const hol = [fussPfosten + kopfZ * 0.08, fussPfosten + kopfZ * 0.56]; // vom Fußende zum Kopf hin, also am Bett
  for (const z of hol) s.box(lx, 0.6, z, 0.04, 1.2, 0.04, COL.holzHell, 0, 0.01);
  for (let i = 0; i < 5; i++) s.box(lx, 0.17 + i * 0.2, (hol[0] + hol[1]) / 2, 0.035, 0.035, Math.abs(hol[0] - hol[1]), COL.holzHell, 0, 0.01);
  // Haken, die die Leiter am Rahmen der oberen Liege halten
  for (const z of hol) s.box(r.x1 + 0.01, 1.0, z, 0.06, 0.04, 0.04, stahl, 0, 0.01);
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

/** Keramikfarbe je Ausbaustufe im Duschraum: 1 = vergilbt, 2 = sauber, 3 = strahlend weiß */
const KERAMIK = ['#b9b49c', '#b9b49c', COL.porzellan, '#f2f5f5'];

function klo(s: Sammler, r: Rect, stufe?: number) {
  const cz = (r.y0 + r.y1) / 2;
  const c = stufe ? KERAMIK[Math.min(3, stufe)] : COL.porzellan;
  s.box(r.x1 - 0.2, 0.17, cz, 0.28, 0.34, 0.34, c, 0, 0.06);
  s.box(r.x1 - 0.1, 0.5, cz, 0.12, 0.34, 0.34, c, 0, 0.04);
  s.box(r.x1 - 0.2, 0.355, cz, 0.3, 0.03, 0.36, '#d9dede', 0, 0.01);
  if (stufe && stufe >= 3) s.box(r.x1 - 0.1, 0.72, cz, 0.06, 0.05, 0.1, COL.chrom, 0, 0.01); // Spülknopf
}

/** Waschbecken an der Südwand (niedrige Cutaway-Wand): Becken, Hahn, ab Stufe 3 Spiegel */
function waschbecken(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const w = r.y1 - 0.2;
  const c = KERAMIK[Math.min(3, p.variant ?? 1)];
  s.box(cx, 0.55, w, 0.56, 0.12, 0.38, c, 0, 0.03);
  s.box(cx, 0.27, w + 0.02, 0.1, 0.54, 0.1, '#9aa0a0', 0, 0.01);
  s.box(cx, 0.68, w + 0.1, 0.04, 0.12, 0.04, COL.chrom, 0, 0.01);
  if ((p.variant ?? 1) >= 3) s.box(cx, 1.0, w + 0.17, 0.46, 0.3, 0.02, '#cfe0e4', 0, 0.01);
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
  if (sued) {
    // Vordere Cutaway-Wand: niedrige Fliesenleiste bündig zur Wand + schlankes Chromrohr, Raum bleibt einsehbar
    s.box(cx, 0.25, w - rich * 0.02, 0.94, 0.5, 0.05, '#c9d4d4', 0, 0.01);
    s.box(cx, 0.5, w - rich * 0.02, 0.96, 0.04, 0.07, '#8f9a9a', 0, 0.01);
    s.box(cx, 0.48, w + rich * 0.05, 0.04, 0.96, 0.04, COL.chrom, 0, 0.01);
    s.box(cx, 0.96, w + rich * 0.12, 0.04, 0.04, 0.2, COL.chrom, 0, 0.01);
    s.box(cx, 0.92, w + rich * 0.24, 0.18, 0.04, 0.18, COL.chrom, 0, 0.02);
    s.box(cx, 0.68, w + rich * 0.06, 0.09, 0.09, 0.05, COL.chrom, 0, 0.01);
  } else {
    // Nordwand: Fliesenwand unterhalb der Mauerkrone (1,30 m)
    s.box(cx, 0.65, w - rich * 0.02, 0.94, 1.3, 0.05, '#c9d4d4', 0, 0.01);
    s.box(cx, 1.3, w - rich * 0.02, 0.96, 0.05, 0.07, '#8f9a9a', 0, 0.01);
    s.box(cx, 0.6, w + rich * 0.05, 0.04, 1.2, 0.04, COL.chrom, 0, 0.01);
    s.box(cx, 1.2, w + rich * 0.12, 0.04, 0.04, 0.2, COL.chrom, 0, 0.01);
    s.box(cx, 1.16, w + rich * 0.24, 0.2, 0.05, 0.2, COL.chrom, 0, 0.02);
    s.box(cx, 0.92, w + rich * 0.06, 0.1, 0.1, 0.05, COL.chrom, 0, 0.01); // Mischer
  }
  // Duschtasse mit Abfluss
  s.box(cx, 0.015, w + rich * 0.45, 0.86, 0.03, 0.8, '#6c9ba0', 0, 0.005);
  s.box(cx, 0.035, w + rich * 0.45, 0.14, 0.012, 0.14, '#23282b', 0, 0.002);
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

/** Zeichnet 3D-Markierungen, „+“-Felder und Baustellen-Deko für verfügbare Expansions-Slots */
function baueBauSlots(s: Sammler, layout: Layout) {
  for (const slot of bauSlotsFuer(layout)) {
    const { x0, y0, x1, y1 } = slot.rect;
    const w = x1 - x0;
    const d = y1 - y0;
    const cx = (x0 + x1) / 2;
    const cz = (y0 + y1) / 2;
    const farbe = '#c9a02c';
    if (slot.kind === 'block') {
      // Verdichtetes Baufeld mit Bauzaun-Böcken und Materialstapel
      s.kachel(cx, cz, w, d, '#45484d', 0.005);
      const schranke = (sx: number, sz: number, len: number, quer: boolean) => {
        s.box(sx, 0.42, sz, quer ? len : 0.08, 0.22, quer ? 0.08 : len, farbe, 0, 0.01);
        s.box(sx, 0.16, sz, quer ? len : 0.06, 0.06, quer ? 0.06 : len, '#363a40', 0, 0.01);
        for (const p of [-len / 2 + 0.12, len / 2 - 0.12]) {
          s.box(quer ? sx + p : sx, 0.3, quer ? sz : sz + p, 0.08, 0.6, 0.08, '#363a40', 0, 0.01);
        }
      };
      for (const bx of [x0 + 2.5, x1 - 2.5]) {
        schranke(bx, y0 + 0.25, 2.6, true);
        schranke(bx, y1 - 0.25, 2.6, true);
      }
      schranke(x1 - 0.25, cz, Math.min(4, d - 1.5), false);
      // Stapel Betonsteine & Bauholz in der Ecke
      s.box(x0 + 1.4, 0.18, y1 - 1.3, 1.0, 0.36, 0.7, '#7c7e82', 0, 0.02);
      s.box(x0 + 1.4, 0.42, y1 - 1.3, 0.85, 0.16, 0.55, '#6a6d72', 0, 0.02);
      s.box(x0 + 2.8, 0.12, y1 - 1.2, 1.3, 0.24, 0.45, '#7e6545', 0.08, 0.02);
    }
    // Bodenrahmen & zentriertes „+“-Symbol
    const ins = 0.2;
    const rw = Math.max(0.8, w - ins * 2);
    const rd = Math.max(0.8, d - ins * 2);
    s.box(cx, 0.018, y0 + ins, rw, 0.016, 0.1, farbe, 0, 0.002);
    s.box(cx, 0.018, y1 - ins, rw, 0.016, 0.1, farbe, 0, 0.002);
    s.box(x0 + ins, 0.018, cz, 0.1, 0.016, rd, farbe, 0, 0.002);
    s.box(x1 - ins, 0.018, cz, 0.1, 0.016, rd, farbe, 0, 0.002);
    s.box(cx, 0.016, cz, 1.7, 0.012, 1.7, '#2a2d32', 0, 0.01);
    s.box(cx, 0.028, cz, 1.2, 0.016, 0.28, '#d4aa32', 0, 0.005);
    s.box(cx, 0.028, cz, 0.28, 0.016, 1.2, '#d4aa32', 0, 0.005);
  }
}
