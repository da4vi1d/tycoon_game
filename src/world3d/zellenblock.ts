/**
 * Baut aus dem bestehenden Grundriss (layout.ts) die 3D-Szene eines Zellenblocks.
 * Der Grundriss bleibt unverändert – hier wird nur anders gezeichnet.
 */
import { buildLayout, type Layout, type Prop, type Rect, type RoomType } from '../world/layout';
import { COL, Sammler } from './model';

export interface Ausschnitt { x0: number; y0: number; x1: number; y1: number }

const T = 0.16; // Wanddicke
const H_HOCH = 1.7;
const H_NIEDRIG = 0.5;
const H_TRENN = 1.15;

const inside = (a: Ausschnitt, x: number, y: number) => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1;
const rnd = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

export function baueZellenblock(ausschnitt: Ausschnitt) {
  const layout: Layout = buildLayout(12, 1, { furnish: { bed: 1, shelf: true, tv: true }, showers: 4 });
  const s = new Sammler();
  const A = ausschnitt;

  // --- Boden: Schachbrett je Raumtyp -------------------------------------------------------
  const roomTypeAt = (gx: number, gy: number): RoomType | undefined => layout.roomAt(gx, gy)?.type;
  for (let gx = A.x0; gx < A.x1; gx++) {
    for (let gy = A.y0; gy < A.y1; gy++) {
      const t = roomTypeAt(gx, gy);
      if (!t) continue;
      const k = (gx + gy) & 1;
      const c = t === 'zelle' ? (k ? COL.bodenZelle : COL.bodenZelle2) : t === 'duschen' ? (k ? COL.bodenDusche : COL.bodenDusche2) : k ? COL.bodenFlur : COL.bodenFlur2;
      s.box(gx + 0.5, -0.04, gy + 0.5, 1, 0.08, 1, c, 0, 0.004);
    }
  }
  // gelbe Leitlinie im Flur
  for (let gx = A.x0; gx < Math.min(A.x1, 18); gx++) s.box(gx + 0.5, 0.005, 1.0, 0.98, 0.012, 0.05, COL.gelb, 0, 0.002);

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
      s.box(cx, h / 2, cz, w, h, d, COL.wand);
      s.box(cx, 0.11, cz, w + 0.025, 0.22, d + 0.025, COL.wandSockel);
      s.box(cx, h + 0.02, cz, w + 0.03, 0.05, d + 0.03, COL.wandKappe);
    }
  };
  const typ = (t?: RoomType) => t;
  for (const e of layout.wallEdges) {
    const mx = e.axis === 'x' ? e.gx : e.gx + 0.5;
    const my = e.axis === 'x' ? e.gy + 0.5 : e.gy;
    if (!inside(A, mx, my)) continue;
    const ext = !typ(e.a) ? 'hinten' : !typ(e.b) ? 'vorn' : null;
    const zelleFlur = (typ(e.a) === 'zelle' && typ(e.b) === 'flur') || (typ(e.a) === 'flur' && typ(e.b) === 'zelle');
    const zelleZelle = typ(e.a) === 'zelle' && typ(e.b) === 'zelle';
    let h = H_NIEDRIG;
    let gitter = false;
    if (ext === 'hinten') h = H_HOCH;
    else if (ext === 'vorn') h = H_NIEDRIG;
    else if (zelleFlur) { h = 1.25; gitter = true; }
    else if (zelleZelle) h = H_TRENN;
    else h = 0.8;
    wand(mx, my, 1, e.axis === 'y', h, gitter);
    const [p1, p2] = e.axis === 'x' ? [[e.gx, e.gy], [e.gx, e.gy + 1]] : [[e.gx, e.gy], [e.gx + 1, e.gy]];
    post(p1[0], p1[1], h);
    post(p2[0], p2[1], h);
  }
  for (const d of layout.doors) {
    if (d.kind !== 'zelle' || !inside(A, d.cx, d.cy)) continue;
    // Zellentür: Gitterfüllung mit gelbem Rahmen, steht in der Öffnung
    const quer = d.axis === 'y';
    const cx = quer ? d.gx + 0.5 : d.gx;
    const cz = quer ? d.gy : d.gy + 0.5;
    const hh = 1.25;
    const seite = (o: number) => s.box(quer ? cx + o : cx, hh / 2, quer ? cz : cz + o, quer ? 0.06 : 0.06, hh, 0.06, COL.tuerRahmen, 0, 0.015);
    seite(-0.47); seite(0.47);
    s.box(cx, hh - 0.03, cz, quer ? 0.98 : 0.07, 0.07, quer ? 0.07 : 0.98, COL.tuerRahmen, 0, 0.015);
    for (let i = 0; i < 5; i++) {
      const o = -0.36 + i * 0.18;
      s.box(quer ? cx + o : cx, hh / 2 - 0.02, quer ? cz : cz + o, 0.03, hh - 0.1, 0.03, COL.chrom, 0, 0.008);
    }
    post(quer ? d.gx : d.gx, quer ? d.gy : d.gy, 1.25);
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
    else if (p.kind === 'klo') klo(s, r);
    else if (p.kind === 'regal') regal(s, p);
    else if (p.kind === 'dusche') dusche(s, r);
  }

  // --- Dreck & Kleinkram (macht den Raum lebendig) ----------------------------------------
  let i = 0;
  for (let gx = A.x0; gx < A.x1; gx++) {
    for (let gy = A.y0; gy < A.y1; gy++) {
      const t = roomTypeAt(gx, gy);
      if (!t) continue;
      const q = rnd(gx * 31 + gy * 17 + 3);
      if (q > 0.22) continue;
      const cols = ['#f1ece0', '#c9503a', '#4f8fc0', '#d8c15a', '#6e5a4a'];
      const c = cols[Math.floor(rnd(++i) * cols.length)];
      s.box(gx + 0.15 + rnd(i * 3) * 0.7, 0.012, gy + 0.15 + rnd(i * 7) * 0.7, 0.07 + rnd(i) * 0.08, 0.02, 0.05 + rnd(i * 5) * 0.07, c, rnd(i * 9) * 3, 0.004);
    }
  }

  // --- Sockel + Rasen ---------------------------------------------------------------------
  const rooms = layout.rooms.filter((r) => ['zelle', 'duschen'].includes(r.type) || r.id === 'flur');
  void rooms;
  const bx0 = A.x0, bx1 = A.x1, by0 = A.y0, by1 = A.y1;
  s.box((bx0 + bx1) / 2, -0.32, (by0 + by1) / 2, bx1 - bx0 + 0.2, 0.5, by1 - by0 + 0.2, COL.sockel, 0, 0.03);

  return { layout, mesh: s.mesh(), dreiecke: s.dreiecke };
}

function hochbett(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const cz = (r.y0 + r.y1) / 2;
  const L = r.y1 - r.y0 - 0.1;
  const B = r.x1 - r.x0 - 0.16;
  const kopfN = !p.flip; // Kopfende nach Norden (kleineres y)
  const kz = kopfN ? r.y0 + 0.2 : r.y1 - 0.2;
  const dicke = (p.variant ?? 0) >= 1 ? 0.13 : 0.08;
  const decke = (p.variant ?? 0) >= 2 ? COL.decke2 : COL.decke1;
  for (const px of [-1, 1]) for (const pz of [-1, 1]) s.box(cx + px * (B / 2 + 0.02), 0.4, cz + pz * (L / 2), 0.07, 0.8, 0.07, COL.bettRahmen, 0, 0.015);
  for (const y of [0.3, 0.72]) {
    s.box(cx, y - 0.03, cz, B + 0.08, 0.05, L + 0.05, COL.bettRahmen, 0, 0.012);
    s.box(cx, y + dicke / 2 - 0.01, cz, B, dicke, L - 0.02, COL.matratze, 0, 0.04);
    s.box(cx, y + dicke + 0.0, cz + (kopfN ? 0.12 : -0.12), B - 0.02, 0.035, L * 0.62, decke, 0, 0.015);
    s.box(cx, y + dicke + 0.04, kz, B * 0.8, 0.07, 0.24, COL.kissen, 0, 0.03);
  }
  // Leiter an der Ostseite
  for (let i = 0; i < 4; i++) s.box(r.x1 - 0.02, 0.16 + i * 0.17, cz + (kopfN ? -0.28 : 0.28) * -1 + (kopfN ? 0.2 : -0.2), 0.04, 0.035, 0.28, COL.holzHell, 0, 0.01);
}

function klo(s: Sammler, r: Rect) {
  const cz = (r.y0 + r.y1) / 2;
  s.box(r.x1 - 0.2, 0.17, cz, 0.28, 0.34, 0.34, COL.porzellan, 0, 0.06);
  s.box(r.x1 - 0.1, 0.5, cz, 0.12, 0.34, 0.34, COL.porzellan, 0, 0.04);
  s.box(r.x1 - 0.2, 0.355, cz, 0.3, 0.03, 0.36, '#d9dede', 0, 0.01);
}

function regal(s: Sammler, p: Prop) {
  const r = p.rect;
  const cx = (r.x0 + r.x1) / 2;
  const z = r.y0 + 0.2;
  s.box(cx, 0.55, z, 0.9, 0.06, 0.3, COL.holz, 0, 0.012);
  s.box(cx, 0.28, z, 0.9, 0.56, 0.3, COL.holzHell, 0, 0.02);
  s.box(cx, 0.28, z + 0.01, 0.82, 0.46, 0.3, '#7b5530', 0, 0.01);
  for (let i = 0; i < 4; i++) s.box(cx - 0.3 + i * 0.12, 0.38, z + 0.08, 0.07, 0.2 + (i % 2) * 0.04, 0.16, ['#c9503a', '#4f8fc0', '#d8c15a', '#5d9b5a'][i], 0, 0.008);
  if ((p.variant ?? 0) >= 1) {
    s.box(cx, 0.72, z, 0.46, 0.26, 0.2, COL.tv, 0, 0.02);
    s.box(cx, 0.73, z + 0.105, 0.4, 0.2, 0.012, COL.tvGlas, 0, 0.004);
    s.box(cx, 0.57, z, 0.12, 0.04, 0.12, COL.tv, 0, 0.01);
  }
}

function dusche(s: Sammler, r: Rect) {
  const cx = (r.x0 + r.x1) / 2;
  const z = r.y0 + 0.1;
  s.box(cx, 0.9, z, 0.04, 1.8, 0.04, COL.chrom, 0, 0.01);
  s.box(cx, 1.55, z + 0.1, 0.22, 0.05, 0.22, COL.chrom, 0, 0.02);
  s.box(cx, 0.01, z + 0.45, 0.8, 0.02, 0.8, '#78b9c0', 0, 0.005);
}
