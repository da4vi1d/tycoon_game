/**
 * Möbel, Hof-Geräte, Bäume, Türme und Zaun aus einfachen Formen (Low-Poly, ein Mesh).
 * Alles in Kachel-Einheiten; Rechtecke kommen aus layout.ts.
 */
import * as THREE from 'three';
import type { Prop, Rect } from '../world/layout';
import type { Vorlagen } from './agent';
import { COL, Sammler } from './model';

const mitte = (r: Rect) => ({ cx: (r.x0 + r.x1) / 2, cz: (r.y0 + r.y1) / 2, w: r.x1 - r.x0, d: r.y1 - r.y0 });

/** Welche fertigen Modelle wofür gebraucht werden (Dateiname ohne .glb) */
const MODELL: Partial<Record<Prop['kind'], string>> = {
  dusche: 'beach-shower-post', ausgabe: 'servery-counter', schrank: 'locker-bank',
  stuhl: 'task-chair',
};

/** Einheitliche Platzierung der GLBs: Maßstab (Kacheln pro Meter), Grunddrehung und Höhe über dem Boden. Eine Stelle statt Ternary-Kette. */
const PLATZIERUNG: Partial<Record<Prop['kind'], { mass: number; dreh?: number; y?: number }>> = {
  ausgabe: { mass: 0.7 },
  schrank: { mass: 0.7 },
  stuhl: { mass: 0.55 },
  dusche: { mass: 0.62 },
};
const STANDARD_PLATZ = { mass: 0.62, dreh: 0, y: 0 };

/** Modell mehrfach nebeneinander (Spinde, Regale): so viele Stück, wie in die lange Seite des Rechtecks passen */
function reihe(s: Sammler, v: Vorlagen | undefined, name: string, r: Rect, breite: number, mass: number, dreh: number): boolean {
  const g = v?.[name];
  if (!g) return false;
  const { cx, cz, w, d } = mitte(r);
  const laengs = w >= d;
  const n = Math.max(1, Math.round((laengs ? w : d) / breite));
  const schritt = (laengs ? w : d) / n;
  for (let i = 0; i < n; i++) {
    const o = -((laengs ? w : d) / 2) + schritt * (i + 0.5);
    s.modell(g.scene.clone(), laengs ? cx + o : cx, laengs ? cz : cz + o, dreh, mass);
  }
  return true;
}

/**
 * Hof-Teile aus bunten Kits (Sportplatz, Baustelle) auf die Hof-Palette bringen: Helligkeit (Schattierung) bleibt,
 * Farbe wird dunkler Stahl; gelbe Teile behalten den Hof-Akzent, damit der Look einheitlich zu Zäunen und Gittern passt.
 */
const zuStahl = (c: THREE.Color): THREE.Color => {
  const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11;
  if (c.r > 0.5 && c.g > 0.32 && c.b < 0.2) return new THREE.Color(COL.hofAkzent).multiplyScalar(0.6 + l * 0.6);
  return new THREE.Color(COL.hofStahlHell).multiplyScalar(0.45 + Math.min(l, 1) * 1.1);
};

/** Kleinteile (Prop 'ding', variant = Index): Modell, Maßstab, Höhe über dem Boden, ggf. Umfärbung */
const DINGE: { name: string; mass: number; y?: number; grau?: boolean }[] = [
  // Index = `variant` in layout.ts (nicht umsortieren!). 0–5: Versorgung/Verwaltung
  { name: 'manual-pallet-jack', mass: 0.5 }, { name: 'forklift-battery-charger', mass: 0.62 }, { name: 'pedestal-drawer-unit', mass: 0.62 },
  { name: 'site-tool-vault', mass: 0.5 }, { name: 'tool-case', mass: 0.62 }, { name: 'wet-floor-sign', mass: 0.62 },
  // 6–13: Küche (Restaurant-Kit, Einzelteile)
  { name: 'commercial-range', mass: 0.8 }, { name: 'extraction-canopy', mass: 0.8, y: 1.35 }, { name: 'stainless-prep-table', mass: 0.85 },
  { name: 'drinks-fridge', mass: 0.8 }, { name: 'wire-shelving-rack', mass: 0.85 }, { name: 'waste-sorting-station', mass: 0.8 },
  { name: 'bus-tub-trolley', mass: 0.75 }, { name: 'stainless-prep-table', mass: 0.72 },
  // 14–18: Hof (14 Mülleimer, 15 (frei, früher Flutlichtmast – jetzt `lampenmast`), 16 Mülleimer; 17/18 (Sled, Ballwagen) sind nicht mehr im Gym – dort nur Hanteln, Hantelbank, Klimmzug)
  { name: 'ground-litter-bin', mass: 1.0, grau: true }, { name: 'floodlight-mast', mass: 0.48, grau: true }, { name: 'ground-litter-bin', mass: 1.0, grau: true },
  { name: 'blocking-sled', mass: 0.85, grau: true }, { name: 'ball-cart', mass: 0.85, grau: true },
];

export function zeichneProp(s: Sammler, p: Prop, v?: Vorlagen) {
  const r = p.rect;
  const { cx, cz, w, d } = mitte(r);
  // Hof und Wärterbüro/Verwaltung haben eigene Bausätze (einheitliche Farben, GLB-Ersatz inklusive)
  if (zeichneHofProp(s, p)) return;
  if (zeichneBueroProp(s, p, v)) return;
  // Fertiges Modell vorhanden? Dann das nehmen, sonst die Code-Form unten.
  const name = MODELL[p.kind];
  const viertel = (p.rot ?? 0) * (Math.PI / 2);
  if (p.kind === 'spind' && reihe(s, v, 'locker-bank', r, 0.62, 0.62, viertel)) return;
  if (v && name && v[name]) {
    const pl = { ...STANDARD_PLATZ, ...PLATZIERUNG[p.kind] };
    s.modell(v[name].scene.clone(), cx, cz, pl.dreh + viertel, pl.mass, undefined, pl.y);
    return;
  }
  if (v && p.kind === 'baum') {
    const b = v[(p.variant ?? 0) === 0 ? 'lacquer-tree' : 'myrtle-bush'];
    if (b) { s.modell(b.scene.clone(), cx, cz, ((cx * 13 + cz * 7) % 6.28), (p.variant ?? 0) === 0 ? 0.42 : 0.7); return; }
  }
  switch (p.kind) {
    case 'tisch': {
      const kantine = p.room === 'kantine';
      s.box(cx, 0.46, cz, w, 0.06, d, kantine ? '#7d7466' : COL.holz);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(cx + sx * (w / 2 - 0.06), 0.22, cz + sz * (d / 2 - 0.06), 0.06, 0.44, 0.06, COL.bettRahmen);
      if (kantine) for (const sz of [-1, 1]) s.box(cx, 0.26, cz + sz * (d / 2 + 0.2), w, 0.05, 0.22, '#5e5a52'); // Bänke
      else if (p.room === 'bibliothek') {
        // Lesetisch: aufgeschlagene Bücher, Bücherstapel, Tischlampe
        s.box(cx - w * 0.25, 0.51, cz - d * 0.15, 0.3, 0.04, 0.22, '#b9b6a8');
        s.box(cx - w * 0.05, 0.52, cz + d * 0.15, 0.24, 0.05, 0.18, '#8a3b2e');
        s.box(cx + w * 0.15, 0.53, cz - d * 0.1, 0.22, 0.07, 0.16, '#3e5568');
        s.box(cx + w * 0.35, 0.49, cz, 0.12, 0.02, 0.12, '#2a2d30');
        s.cyl(cx + w * 0.35, 0.62, cz, 0.012, 0.012, 0.26, '#2a2d30', 5);
        s.box(cx + w * 0.35, 0.78, cz, 0.16, 0.07, 0.14, '#3c3f43');
        s.box(cx + w * 0.35, 0.74, cz, 0.12, 0.02, 0.1, '#ffd9a0', 0, 0.002);
      } else if (d > w) {
        s.box(cx, 0.52, cz - d * 0.2, 0.22, 0.05, 0.3, '#b9b6a8');
        s.box(cx, 0.56, cz + d * 0.2, 0.16, 0.12, 0.2, '#2c3034');
      } else { s.box(cx - w * 0.2, 0.52, cz, 0.3, 0.05, 0.22, '#b9b6a8'); s.box(cx + w * 0.2, 0.56, cz, 0.2, 0.12, 0.16, '#2c3034'); } // Papiere, Monitor
      break;
    }
    case 'schrank':
      s.box(cx, 0.45, cz, w, 0.9, d, '#4d5660');
      s.box(cx, 0.46, cz + d / 2 + 0.002, w * 0.96, 0.02, 0.005, '#2a2f35');
      for (const o of [-0.25, 0.25]) s.box(cx + w * o, 0.5, cz + d / 2 + 0.01, 0.05, 0.1, 0.02, COL.chrom);
      break;
    case 'tresen':
      s.box(cx, 0.28, cz, w, 0.56, d, '#6b5a46');
      s.box(cx, 0.58, cz, w + 0.06, 0.05, d + 0.06, '#8c7a62');
      s.box(cx - w * 0.25, 0.64, cz, 0.28, 0.07, 0.2, '#b9b6a8');
      if ((p.variant ?? 0) > 0) {
        // Computer des Angestellten: nur wenn Computer-Upgrade aktiv und Schalter besetzt
        s.box(cx + w * 0.2, 0.66, cz - d * 0.2, 0.1, 0.1, 0.06, '#2a2d30');
        s.box(cx + w * 0.2, 0.84, cz - d * 0.2, 0.34, 0.26, 0.05, '#22262a');
        s.box(cx + w * 0.2, 0.84, cz - d * 0.2 + 0.03, 0.3, 0.2, 0.012, '#4d7f93');
        s.box(cx + w * 0.2, 0.62, cz - d * 0.38, 0.3, 0.03, 0.1, '#2a2d30');
      }
      // Kantenlinie zum Kunden
      s.box(cx, 0.6, cz + d / 2 + 0.01, w, 0.03, 0.02, '#c9a02c');
      break;
    case 'ausgabe':
      s.box(cx, 0.3, cz, w, 0.6, d, '#8a8f93');
      s.box(cx, 0.62, cz, w + 0.04, 0.04, d + 0.04, COL.chrom);
      s.box(cx, 0.72, cz - d * 0.2, w * 0.6, 0.14, 0.12, '#c9a02c'); // Wärmelampe
      break;
    case 'generator':
      s.box(cx, 0.4, cz, w, 0.8, d, '#c9a02c');
      s.box(cx, 0.82, cz, w * 0.9, 0.06, d * 0.9, '#3a3f44');
      s.cyl(cx + w * 0.25, 1.05, cz, 0.05, 0.05, 0.45, '#2a2d30', 8); // Auspuff
      s.box(cx, 0.45, cz + d / 2 + 0.005, w * 0.5, 0.3, 0.01, '#1c1f24');
      break;
    case 'tank':
      s.cyl(cx, 0.65, cz, Math.min(w, d) * 0.46, Math.min(w, d) * 0.46, 1.3, '#6f8794', 12);
      s.cyl(cx, 1.32, cz, Math.min(w, d) * 0.36, Math.min(w, d) * 0.36, 0.06, '#4a5b66', 12);
      s.cyl(cx, 0.1, cz, Math.min(w, d) * 0.5, Math.min(w, d) * 0.5, 0.12, '#3a4348', 12);
      break;
    case 'buecherregal': {
      // offenes Regal (1,10 m hoch passend zur Innenwand): Rückwand, Seitenwände, 3 Böden und Bücher
      const rot = (p.rot ?? 0) % 4;
      const fx = rot === 1 ? 1 : rot === 3 ? -1 : 0, fz = rot === 0 ? 1 : rot === 2 ? -1 : 0;
      const L = rot % 2 === 0 ? w : d, T = rot % 2 === 0 ? d : w;
      const put = (o: number, y: number, f: number, l: number, h: number, t: number, c: string) =>
        s.box(cx + (rot % 2 === 0 ? o : fx * f), y, cz + (rot % 2 === 0 ? fz * f : o), rot % 2 === 0 ? l : t, h, rot % 2 === 0 ? t : l, c, 0, 0.005);
      put(0, 0.55, -T / 2 + 0.03, L, 1.1, 0.06, '#4a3623'); // Rückwand
      for (const so of [-1, 1]) put(so * (L / 2 - 0.03), 0.55, 0, 0.06, 1.1, T, COL.holz);
      put(0, 1.1, 0, L, 0.05, T, COL.holz);
      for (let i = 0; i < 3; i++) {
        put(0, 0.04 + i * 0.35, 0, L - 0.1, 0.04, T, COL.holzHell);
        const farben = ['#8a3b2e', '#3e5568', '#6f7a3a', '#b9b6a8', '#5d4a6e', '#7a6a3a'];
        let o = -L / 2 + 0.12;
        for (let j = 0; o < L / 2 - 0.14; j++) {
          const bw = 0.07 + ((j * 7 + i * 3) % 3) * 0.025, bh = 0.2 + ((j * 5 + i) % 3) * 0.04;
          if ((j * 11 + i * 5) % 9 !== 0) put(o + bw / 2, 0.06 + i * 0.35 + bh / 2, T / 2 - 0.12, bw, bh, 0.16, farben[(j + i * 2) % farben.length]);
          o += bw + 0.012;
        }
      }
      break;
    }
    case 'wachturm':
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.cyl(cx + sx * (w / 2 - 0.1), 1.2, cz + sz * (d / 2 - 0.1), 0.07, 0.09, 2.4, '#4a4f57', 6);
      s.box(cx, 2.4, cz, w, 0.1, d, '#3a3f44');
      s.box(cx, 2.85, cz, w - 0.2, 0.8, d - 0.2, '#8d8f8b');
      for (const sz of [-1, 1]) s.box(cx, 3.12, cz + sz * ((d - 0.2) / 2 + 0.01), w - 0.4, 0.3, 0.02, '#1c2a33'); // Fensterband Nord/Süd
      for (const sx of [-1, 1]) s.box(cx + sx * ((w - 0.2) / 2 + 0.01), 3.12, cz, 0.02, 0.3, d - 0.4, '#1c2a33'); // Fensterband Ost/West
      s.box(cx, 3.35, cz, w + 0.2, 0.1, d + 0.2, '#2c3034');
      s.box(cx, 3.5, cz, 0.12, 0.2, 0.12, '#c9a02c'); // Scheinwerfer
      break;
    case 'baum': {
      const v = p.variant ?? 0;
      const h = 0.9 + ((cx * 7 + cz * 3) % 3) * 0.12;
      s.cyl(cx, 0.4, cz, 0.07, 0.1, 0.8, '#5e4126', 6);
      if (v === 0) {
        const k = new THREE.IcosahedronGeometry(0.55 * h, 0);
        k.translate(cx, 1.2 * h, cz);
        s.geo(k, '#4d7a35');
        const k2 = new THREE.IcosahedronGeometry(0.4 * h, 0);
        k2.translate(cx + 0.25, 1.0 * h, cz - 0.1);
        s.geo(k2, '#5d8a42');
      } else {
        for (let i = 0; i < 3; i++) {
          const c = new THREE.ConeGeometry(0.5 * h - i * 0.12, 0.7, 7);
          c.translate(cx, 0.9 + i * 0.5, cz);
          s.geo(c, i % 2 ? '#3f6e32' : '#4a7a3a');
        }
      }
      break;
    }
    case 'schutt':
      for (let i = 0; i < 5; i++) s.box(cx - w * 0.3 + (i % 3) * w * 0.3, 0.08 + (i % 2) * 0.05, cz - d * 0.2 + (i % 2) * d * 0.4, 0.3 + (i % 3) * 0.1, 0.16 + (i % 2) * 0.1, 0.25, ['#6e6a62', '#5a5750', '#7d7466'][i % 3], i * 0.7, 0.01);
      break;
    case 'krankenbett': {
      // Liege: Stahlrahmen, weiße Matratze mit Kissen, Seitengitter; Variante 1 = Untersuchungsliege (höher, ohne Kissen)
      const hoch = (p.variant ?? 0) === 1;
      const lang = Math.max(w, d);
      const laengs = w >= d;
      const put = (x: number, y: number, z: number, l: number, h: number, b: number, c: string) =>
        s.box(cx + (laengs ? x : z), y, cz + (laengs ? z : x), laengs ? l : b, h, laengs ? b : l, c, 0, 0.01);
      const br = Math.min(w, d);
      for (const sx of [-0.45, 0.45]) for (const sz of [-1, 1]) put(sx * lang, 0.15, sz * (br / 2 - 0.08), 0.06, 0.3, 0.06, '#8a9096');
      put(0, hoch ? 0.52 : 0.4, 0, lang, 0.06, br, '#8a9096');
      put(0, hoch ? 0.6 : 0.48, 0, lang - 0.06, 0.12, br - 0.08, hoch ? '#4f7f8c' : '#e6e8e4');
      if (!hoch) {
        put(-lang * 0.38, 0.6, 0, 0.3, 0.1, br * 0.6, '#f2f3ef');
        put(lang * 0.1, 0.57, 0, lang * 0.55, 0.05, br - 0.06, '#9bb3bd');
        for (const sz of [-1, 1]) put(lang * 0.05, 0.66, sz * (br / 2 - 0.02), lang * 0.5, 0.03, 0.02, '#8a9096');
      }
      break;
    }
    case 'medschrank':
      s.box(cx, 0.55, cz, w, 1.1, d, '#dfe2de');
      s.box(cx, 1.12, cz, w + 0.04, 0.04, d + 0.04, '#aab0ad');
      for (const o of [-0.25, 0.25]) {
        s.box(cx + w * o, 0.75, cz + d / 2 + 0.006, w * 0.42, 0.55, 0.012, '#9ec3cf', 0, 0.002);
        s.box(cx + w * o, 0.28, cz + d / 2 + 0.006, w * 0.42, 0.3, 0.012, '#cfd3cf', 0, 0.002);
      }
      s.box(cx, 0.95, cz + d / 2 + 0.016, 0.16, 0.05, 0.008, '#c0392b', 0, 0.001); // rotes Kreuz
      s.box(cx, 0.95, cz + d / 2 + 0.016, 0.05, 0.16, 0.008, '#c0392b', 0, 0.001);
      break;
    case 'lagerregal': {
      // Stahlregal: Pfosten, drei Böden, Kartons und Kisten
      const st = '#44505c';
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.box(cx + sx * (w / 2 - 0.03), 0.8, cz + sz * (d / 2 - 0.03), 0.05, 1.6, 0.05, st, 0, 0.005);
      const farben = ['#a08358', '#8f7550', '#6f7a84', '#b09468', '#7a5c3c'];
      for (let i = 0; i < 3; i++) {
        const y = 0.12 + i * 0.5;
        s.box(cx, y, cz, w, 0.04, d, '#6a7580', 0, 0.004);
        for (let j = 0; j < Math.max(2, Math.floor(w / 0.5)); j++) {
          const k = (i * 3 + j) % farben.length;
          s.box(cx - w / 2 + 0.28 + j * 0.5, y + 0.16 + (k % 2) * 0.04, cz, 0.38, 0.28 + (k % 2) * 0.08, d * 0.8, farben[k], 0, 0.01);
        }
      }
      break;
    }
    case 'palette': {
      const name = (p.variant ?? 0) === 0 ? 'material-pallet' : 'stretch-wrapped-pallet-load';
      if (v?.[name]) { s.modell(v[name].scene.clone(), cx, cz, ((cx * 3 + cz) % 1.2) - 0.6, 0.62); break; }
      s.box(cx, 0.08, cz, w, 0.12, d, '#8a7048');
      s.box(cx, 0.45, cz, w * 0.9, 0.6, d * 0.9, '#a39a86');
      break;
    }
    case 'waschmaschine':
    case 'trockner': {
      // Industriemaschine: Gehäuse, Bullauge nach Süden (zur Kamera), Bedienfeld oben
      const gross = p.kind === 'trockner';
      s.box(cx, gross ? 0.5 : 0.45, cz, w * 0.94, gross ? 1.0 : 0.9, d * 0.9, gross ? '#8a9199' : '#d8dcdc');
      s.box(cx, gross ? 1.02 : 0.92, cz, w * 0.96, 0.05, d * 0.92, '#4a5058');
      s.box(cx, gross ? 0.9 : 0.8, cz + d * 0.45, w * 0.8, 0.12, 0.02, '#2c3136'); // Bedienfeld
      s.cyl(cx, gross ? 0.5 : 0.42, cz + d * 0.45 + 0.01, w * 0.3, w * 0.3, 0.04, '#2a2f33', 12);
      const glas = new THREE.CylinderGeometry(w * 0.24, w * 0.24, 0.05, 12);
      glas.rotateX(Math.PI / 2);
      glas.translate(cx, gross ? 0.5 : 0.42, cz + d * 0.45 + 0.025);
      s.geo(glas, '#6d8d9b');
      break;
    }
    case 'schaltschrank': {
      // Elektro-Schaltschrank: graues Gehäuse mit Türen zur Raummitte (+x), gelb-schwarzer Warnstreifen
      const quer = d > w;
      const fx = quer ? cx + w / 2 + 0.006 : cx;
      const fz = quer ? cz : cz + d / 2 + 0.006;
      s.box(cx, 0.8, cz, w, 1.6, d, '#6b747c');
      for (const o of [-0.25, 0.25]) s.box(fx, 0.85, fz + (quer ? d * o : 0), quer ? 0.012 : w * 0.46, 1.3, quer ? d * 0.46 : 0.012, '#7d868e', 0, 0.002);
      s.box(fx + (quer ? 0.004 : 0), 0.1, fz + (quer ? 0 : 0.004), quer ? 0.014 : w, 0.14, quer ? d : 0.014, '#c9a02c', 0, 0.002);
      for (const i of [0, 1, 2]) s.box(fx + (quer ? 0.01 : 0), 1.42 - i * 0.07, fz + (quer ? -d * 0.2 + i * 0.14 : 0), 0.02, 0.03, 0.02, i === 0 ? '#58b45a' : i === 1 ? '#d8a82a' : '#c9503a', 0, 0.002);
      break;
    }
    case 'umkleidebank':
      s.box(cx, 0.36, cz, w, 0.06, d * 0.8, '#7a5532');
      for (const sx of [-1, 1]) s.box(cx + sx * (w / 2 - 0.1), 0.17, cz, 0.06, 0.34, d * 0.7, '#2c3034');
      break;
    case 'spind':
      s.box(cx, 0.7, cz, w, 1.4, d, '#4d5660');
      break;
    case 'waeschewagen': {
      // Rollwagen mit Wäschebergen (weiß/grau/orange: Häftlingsoveralls)
      s.box(cx, 0.12, cz, w * 0.9, 0.04, d * 0.9, '#6a7580', 0, 0.004);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.cyl(cx + sx * (w * 0.4), 0.05, cz + sz * (d * 0.4), 0.04, 0.04, 0.08, '#1c1f24', 6);
      for (const [dx, dz, c] of [[-0.2, -0.15, '#d9601b'], [0.15, 0.1, '#e6e1d4'], [0, 0.2, '#8a9096'], [-0.1, 0.05, '#c75a18']] as [number, number, string][]) {
        s.box(cx + dx * w, 0.3 + (c === '#d9601b' ? 0.04 : 0), cz + dz * d, w * 0.5, 0.36, d * 0.45, c, 0.2, 0.05);
      }
      for (const sz of [-1, 1]) s.box(cx, 0.5, cz + sz * (d * 0.45), w * 0.9, 0.02, 0.02, '#8a9096', 0, 0.002);
      break;
    }
    case 'rueckgabetresen': {
      // Tresen mit niedrigem Regal dahinter (nummerierte graue Beutel), genug Standplatz für den Beamten
      const abgabe = (p.variant ?? 0) === 0;
      s.box(cx, 0.28, cz, w, 0.56, d, '#6b5a46');
      s.box(cx, 0.58, cz, w + 0.06, 0.05, d + 0.06, '#8c8a82');
      s.box(cx + w * 0.3, 0.7, cz, 0.28, 0.14, 0.2, '#2c3034'); // Scanner
      s.box(cx - w * 0.25, 0.64, cz + d * 0.1, 0.3, 0.05, 0.22, '#b9b6a8'); // Formulare
      // Regal hinter dem Tresen (Nordseite): zwei Böden bis 1,02 m Höhe
      const rz = cz - d / 2 - 0.85;
      s.box(cx, 0.51, rz - 0.18, w, 1.02, 0.06, '#5a5f66', 0, 0.01);
      for (let i = 0; i < 2; i++) {
        s.box(cx, 0.26 + i * 0.44, rz, w, 0.04, 0.34, '#6a7580', 0, 0.004);
        for (let j = 0; j < Math.floor(w / 0.32); j++) {
          s.box(cx - w / 2 + 0.2 + j * 0.32, 0.26 + i * 0.44 + 0.16, rz, 0.24, 0.28, 0.24, abgabe ? ['#8a9096', '#e6e1d4', '#6f8794'][(i + j) % 3] : ['#8a9096', '#a8b0b6'][(i + j) % 2], 0, 0.03);
        }
      }
      break;
    }
    case 'aktenschrank': {
      const quer = d > w;
      s.box(cx, 0.55, cz, w, 1.1, d, '#7d858c');
      for (let k = 0; k < 3; k++) {
        const fx = quer ? cx + w / 2 + 0.006 : cx;
        const fz = quer ? cz : cz + d / 2 + 0.006;
        s.box(fx, 0.2 + k * 0.34, fz, quer ? 0.012 : w * 0.9, 0.28, quer ? d * 0.9 : 0.012, '#6a727a', 0, 0.002);
        s.box(fx + (quer ? 0.01 : 0), 0.28 + k * 0.34, fz + (quer ? 0 : 0.01), quer ? 0.02 : 0.16, 0.03, quer ? 0.16 : 0.02, '#1e2124', 0, 0.002);
      }
      break;
    }
    case 'ding': {
      if (p.variant === 7) {
        // Flache Edelstahl-Abzugshaube über beiden Herden (ohne hohen Kamin)
        s.box(cx, 1.24, cz, w, 0.18, d, '#8d959c', 0, 0.015);
        s.box(cx, 1.36, cz - d * 0.22, w * 0.55, 0.14, d * 0.45, '#6d757c', 0, 0.01);
        s.box(cx, 1.15, cz, w * 0.92, 0.02, d * 0.9, '#3a3f45', 0, 0.005);
        break;
      }
      const ding = DINGE[p.variant ?? 0];
      if (ding && v?.[ding.name]) {
        s.modell(v[ding.name].scene.clone(), cx, cz, viertel, ding.mass, ding.grau ? zuStahl : undefined, ding.y ?? 0);
      }
      break;
    }
    case 'tafel':
      if (v?.whiteboard) s.modell(v.whiteboard.scene.clone(), cx, cz, viertel, 0.5, undefined, 0.68);
      break;
    case 'kasten': {
      if ((p.variant ?? 0) === 0) {
        // Personenwaage mit Messlatte
        s.box(cx, 0.04, cz, 0.5, 0.08, 0.45, '#9aa1a6');
        s.box(cx, 0.8, cz - 0.15, 0.04, 1.6, 0.04, '#cfd3d4');
        s.box(cx, 1.45, cz - 0.1, 0.18, 0.04, 0.16, '#cfd3d4');
      } else {
        // Pumpenstation: Sockel, Motor und blaue Pumpe mit Rohr
        s.box(cx, 0.08, cz, w, 0.16, d, '#3a3f44');
        s.cyl(cx - w * 0.2, 0.42, cz, 0.28, 0.28, 0.5, '#2f6fa8', 12);
        s.box(cx + w * 0.25, 0.4, cz, 0.5, 0.4, 0.4, '#4a4f55');
        s.box(cx, 0.78, cz, w * 0.7, 0.08, 0.1, '#7c868d');
      }
      break;
    }
    case 'bus': bus(s, cx, cz, w, d); break;
    default: break;
  }
}

/** Zeichnet Hof-Geräte (Tribüne, Korb, Hantelbank, Klimmzugstange). Gibt true zurück, wenn das Prop ein Hof-Gerät war. */
function zeichneHofProp(s: Sammler, p: Prop): boolean {
  const { cx, cz, w, d } = mitte(p.rect);
  const stahl = COL.hofStahl, hell = COL.hofStahlHell, blank = COL.hofStahlBlank, beton = COL.hofBeton;
  switch (p.kind) {
    case 'bank': {
      // Dreireihige Tribüne: Betonfüße, dunkler Stahlrahmen, Holzbohlen, Schutzgeländer hinten/seitlich
      const nStuetzen = Math.max(2, Math.round(w / 1.5) + 1);
      const stufen = [
        { z: cz + d * 0.30, y: 0.28, tz: cz + d * 0.44, ty: 0.08 },
        { z: cz, y: 0.56, tz: cz + d * 0.15, ty: 0.30 },
        { z: cz - d * 0.30, y: 0.84, tz: cz - d * 0.15, ty: 0.58 },
      ];
      for (const st of stufen) {
        s.box(cx, st.y, st.z, w - 0.06, 0.06, 0.34, COL.hofHolz, 0, 0.01);
        s.box(cx, st.ty, st.tz, w - 0.08, 0.04, 0.24, hell, 0, 0.008);
      }
      for (let i = 0; i < nStuetzen; i++) {
        const fx = cx - (w / 2 - 0.14) + ((w - 0.28) * i) / (nStuetzen - 1);
        s.box(fx, 0.03, cz, 0.06, 0.06, d * 0.92, stahl, 0, 0.006);
        for (const st of stufen) s.box(fx, st.y / 2, st.z, 0.06, st.y, 0.06, stahl, 0, 0.006);
        s.box(fx, 0.72, cz - d * 0.46, 0.055, 1.44, 0.055, hell, 0, 0.008);
        s.box(fx, 0.03, cz - d * 0.46, 0.18, 0.06, 0.18, beton, 0, 0.01); // Betonfuß des Geländerpfostens
      }
      for (const ry of [1.14, 1.42]) {
        s.box(cx, ry, cz - d * 0.46, w - 0.04, 0.045, 0.045, blank, 0, 0.008);
        for (const sx of [-1, 1]) s.box(cx + sx * (w / 2 - 0.06), ry, cz - d * 0.22, 0.045, 0.045, d * 0.48, blank, 0, 0.008);
      }
      return true;
    }
    case 'korb': {
      // Gefängnis-Basketballkorb: Betonfundament, Schwanenhals-Mast, gerahmtes Brett, oranger Ring und Kettennetz; dreht mit p.rot
      const dir = ((p.rot ?? 0) % 4 + 4) % 4 === 2 ? -1 : 1;
      const px = cx - dir * 0.22;
      const bx = px + dir * 0.48;
      const rx = bx + dir * 0.22;
      s.box(px, 0.07, cz, 0.42, 0.14, 0.42, beton, 0, 0.015);
      s.cyl(px, 1.08, cz, 0.06, 0.07, 2.15, stahl, 8);
      s.box((px + bx) / 2, 2.14, cz, Math.abs(bx - px) + 0.06, 0.07, 0.07, stahl, 0, 0.008);
      const brace = new THREE.BoxGeometry(0.05, 0.48, 0.05);
      brace.rotateZ(dir * 0.72);
      brace.translate(px + dir * 0.2, 1.98, cz);
      s.geo(brace, stahl);
      // Rückbrett + Wurffeld auf der Spielfeldseite
      s.box(bx, 1.98, cz, 0.045, 0.62, 0.92, '#2c3034', 0, 0.008);
      s.box(bx + dir * 0.01, 1.98, cz, 0.03, 0.54, 0.84, '#e6e2d8', 0, 0.004);
      s.box(bx + dir * 0.028, 1.91, cz, 0.015, 0.24, 0.34, '#d9552a', 0, 0.002);
      s.box(bx + dir * 0.06, 1.76, cz, 0.1, 0.07, 0.1, '#d9552a', 0, 0.006);
      const ring = new THREE.TorusGeometry(0.18, 0.022, 6, 14);
      ring.rotateX(Math.PI / 2);
      ring.translate(rx, 1.76, cz);
      s.geo(ring, '#d9552a');
      // 8-strängiges Kettennetz + Abschlussring
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        s.cyl(rx + Math.cos(a) * 0.15, 1.66, cz + Math.sin(a) * 0.15, 0.009, 0.008, 0.17, '#b8c0c8', 4);
        s.cyl(rx + Math.cos(a) * 0.11, 1.51, cz + Math.sin(a) * 0.11, 0.008, 0.007, 0.16, '#b8c0c8', 4);
      }
      const netRing = new THREE.TorusGeometry(0.1, 0.01, 5, 10);
      netRing.rotateX(Math.PI / 2);
      netRing.translate(rx, 1.44, cz);
      s.geo(netRing, '#b8c0c8');
      return true;
    }
    case 'hantelbank': {
      // Flachbank mit Stahlrohr-Fuß, Polster, Hantelablage (mit gelben J-Hooks) und runden Hantelscheiben direkt auf der Gummimatte
      s.box(cx, 0.03, cz + 0.08, 0.52, 0.05, 0.08, stahl, 0, 0.008); // vorderer Standfuß
      s.box(cx, 0.03, cz - d * 0.3, 0.72, 0.05, 0.08, stahl, 0, 0.008); // hinterer Querträger
      s.box(cx, 0.03, cz - 0.08, 0.07, 0.05, d * 0.65, stahl, 0, 0.008); // Längsholm
      s.box(cx, 0.21, cz + 0.22, 0.07, 0.34, 0.07, hell, 0, 0.008);
      s.box(cx, 0.39, cz + 0.08, 0.32, 0.08, d * 0.68, '#262a2e', 0, 0.016); // Vinyl-Polster
      s.box(cx, 0.435, cz - 0.12, 0.28, 0.02, 0.22, '#34393e', 0, 0.006); // Kopfteil-Naht
      for (const sx of [-1, 1]) {
        const px = cx + sx * 0.33;
        s.box(px, 0.5, cz - d * 0.3, 0.06, 0.94, 0.06, hell, 0, 0.008); // Ablageständer
        s.box(px, 0.94, cz - d * 0.3 + 0.04, 0.06, 0.08, 0.08, COL.hofAkzent, 0, 0.006); // J-Hook
        s.cylX(cx + sx * (w * 0.37), 0.96, cz - d * 0.3, 0.21, 0.21, 0.045, '#1c1f24', 12); // große Scheibe
        s.cylX(cx + sx * (w * 0.42), 0.96, cz - d * 0.3, 0.17, 0.17, 0.04, '#2b3036', 12); // mittlere Scheibe
        s.cylX(cx + sx * (w * 0.46), 0.96, cz - d * 0.3, 0.13, 0.13, 0.035, '#1c1f24', 12); // kleine Scheibe
        s.cylX(cx + sx * (w * 0.32), 0.96, cz - d * 0.3, 0.034, 0.034, 0.05, blank, 8); // Verschlussring
      }
      s.cylX(cx, 0.96, cz - d * 0.3, 0.022, 0.022, w * 0.96, blank, 8); // runde Langhantelstange
      return true;
    }
    case 'lampenmast': {
      // Glatter, konischer Stahlmast (nicht kletterbar) mit kompaktem Betonsockel, T-Querträger und zwei abgesetzten Strahlerköpfen
      const dir = ((p.rot ?? 0) % 4 + 4) % 4;
      const dx = dir === 1 ? 1 : dir === 3 ? -1 : 0, dz = dir === 0 ? 1 : dir === 2 ? -1 : 0;
      const wink = Math.atan2(dx, dz);
      s.cyl(cx, 0.13, cz, 0.19, 0.23, 0.26, beton, 8); // Betonsockel
      s.cyl(cx, 0.28, cz, 0.13, 0.14, 0.05, hell, 8); // Fußflansch
      s.box(cx - dx * 0.09, 0.9, cz - dz * 0.09, 0.12, 0.22, 0.12, stahl, 0, 0.008); // Anschlusskasten
      s.cyl(cx, 1.98, cz, 0.045, 0.08, 3.35, stahl, 10); // glatter konischer Rundmast
      s.cyl(cx, 3.66, cz, 0.06, 0.06, 0.08, hell, 8); // Mastkappe
      s.box(cx + dx * 0.08, 3.66, cz + dz * 0.08, dz ? 0.72 : 0.06, 0.05, dx ? 0.72 : 0.06, hell, 0, 0.008); // T-Querträger
      const pod = (latX: number, bw: number, bh: number, bt: number, y: number, vor: number, color: string, neigung = 0.48) => {
        const g = new THREE.BoxGeometry(bw, bh, bt);
        g.rotateX(neigung);
        g.translate(latX, 0, 0);
        g.rotateY(wink);
        g.translate(cx + dx * vor, y, cz + dz * vor);
        s.geo(g, color);
      };
      for (const sx of [-1, 1]) {
        const lx = sx * 0.26;
        pod(lx, 0.28, 0.2, 0.14, 3.68, 0.22, stahl); // Projektor-Gehäuse
        pod(lx, 0.3, 0.03, 0.18, 3.79, 0.21, blank); // Schutzblende oben
        pod(lx, 0.22, 0.16, 0.04, 3.69, 0.14, '#24282c'); // Kühlrippen hinten
      }
      return true;
    }
    case 'hantelstaender': {
      // Schräger A-Rahmen-Ständer direkt auf der Gummimatte mit 2×4 Sechskant-Kurzhanteln
      for (const sx of [-1, 1]) {
        const fx = cx + sx * (w / 2 - 0.1);
        s.box(fx, 0.025, cz, 0.1, 0.05, d * 0.85, '#25292d', 0, 0.006); // Gummifüße
        s.box(fx, 0.33, cz - 0.04, 0.06, 0.62, 0.07, stahl, 0, 0.008); // vorderer Holm
        s.box(fx, 0.25, cz + 0.14, 0.05, 0.46, 0.06, hell, 0, 0.008); // rückwärtige Stütze
      }
      for (const [y, dz, rBase] of [[0.3, 0.12, 0.058], [0.54, -0.1, 0.048]] as [number, number, number][]) {
        s.box(cx, y - 0.04, cz + dz, w - 0.08, 0.035, 0.14, hell, 0, 0.006);
        s.box(cx, y - 0.02, cz + dz + 0.07, w - 0.08, 0.025, 0.02, COL.hofAkzent, 0, 0.004); // vordere Kante
        for (let i = 0; i < 4; i++) {
          const x = cx - w * 0.36 + (w * 0.72 * i) / 3;
          const r = rBase + i * 0.005;
          s.cylX(x, y + 0.03, cz + dz, 0.014, 0.014, 0.22, blank, 6);
          for (const sx of [-1, 1]) s.cylX(x + sx * 0.09, y + 0.03, cz + dz, r, r, 0.055, '#1c1f24', 6);
        }
      }
      return true;
    }
    case 'klimmzug':
      // 4-fach verstrebte Stahlrohr-Klimmzug- & Dipstation direkt auf der Gummimatte
      for (const sx of [-1, 1]) {
        const px = cx + sx * (w / 2 - 0.12);
        s.box(px, 0.02, cz, 0.18, 0.04, 0.22, '#2b2f34', 0, 0.006); // Fußplatte
        s.cyl(px, 0.96, cz, 0.045, 0.05, 1.92, hell, 8); // Hauptpfosten
        // schräge Stabilisierungsstreben oben zur Stange
        const strebe = new THREE.BoxGeometry(0.04, 0.42, 0.04);
        strebe.rotateZ(-sx * 0.78);
        strebe.translate(px - sx * 0.15, 1.78, cz);
        s.geo(strebe, stahl);
        // seitlicher Dip-Holm
        s.box(px, 1.08, cz + 0.2, 0.04, 0.04, 0.42, blank, 0, 0.006);
        s.cyl(px, 0.54, cz + 0.39, 0.035, 0.035, 1.08, stahl, 8);
      }
      s.cylX(cx, 1.92, cz, 0.025, 0.025, w - 0.16, blank, 8); // hohe Stange
      for (const sx of [-1, 1]) s.cylX(cx + sx * (w * 0.24), 1.92, cz, 0.03, 0.03, 0.32, '#202428', 8); // Griffe
      s.cylX(cx, 1.92, cz, 0.028, 0.028, 0.12, COL.hofAkzent, 8);
      return true;
    default:
      return false;
  }
}

/** Wärterbüro und Verwaltung: Schreibtisch mit Rollcontainer/Monitor, Aktenschränke, Wärter-Spinde (unter Wandhöhe), Schlüsselbrett. */
function zeichneBueroProp(s: Sammler, p: Prop, v?: Vorlagen): boolean {
  const { cx, cz, w, d } = mitte(p.rect);
  const buero = p.room === 'verwaltung' || p.room === 'wachraum';
  const viertel = (p.rot ?? 0) * (Math.PI / 2);
  switch (p.kind) {
    case 'tisch': {
      if (!buero) return false;
      // Schreibtisch mit seitlichem 3-Schubladen-Container, Monitor, Tastatur, Becher & Akten
      s.box(cx, 0.47, cz, w, 0.055, d, COL.bueroPlatte, 0, 0.01);
      for (const sz of [-1, 1]) s.box(cx - w / 2 + 0.06, 0.22, cz + sz * (d / 2 - 0.06), 0.055, 0.44, 0.055, COL.bettRahmen);
      const cxCont = cx + w / 2 - 0.24;
      s.box(cxCont, 0.22, cz, 0.4, 0.44, d - 0.06, COL.bueroSchrank, 0, 0.008); // Schubladencontainer rechts
      for (let k = 0; k < 3; k++) {
        s.box(cxCont, 0.09 + k * 0.135, cz + (d - 0.06) / 2 + 0.005, 0.34, 0.11, 0.012, COL.bueroSchrankDunkel, 0, 0.003);
        s.box(cxCont, 0.1 + k * 0.135, cz + (d - 0.06) / 2 + 0.015, 0.12, 0.02, 0.015, '#1e2124', 0, 0.002);
      }
      s.box(cx - w * 0.05, 0.505, cz + d * 0.18, Math.min(0.36, w * 0.36), 0.02, 0.1, COL.bueroGeraet); // Tastatur
      s.box(cx - w * 0.05, 0.52, cz - d * 0.2, 0.12, 0.04, 0.09, COL.bueroGeraet); // Standfuß
      s.box(cx - w * 0.05, 0.68, cz - d * 0.2, 0.36, 0.25, 0.035, COL.bueroGeraet, 0, 0.006); // Bildschirm
      s.box(cx - w * 0.05, 0.68, cz - d * 0.2 + 0.02, 0.32, 0.2, 0.01, COL.bueroBildschirm, 0, 0.002);
      s.box(cx - w * 0.36, 0.51, cz - d * 0.1, 0.24, 0.03, 0.3, COL.bueroPapier, 0.1); // Akten
      s.box(cx - w * 0.36, 0.54, cz - d * 0.1, 0.22, 0.03, 0.28, '#8a8f93', -0.05);
      s.cyl(cx + w * 0.28, 0.54, cz + d * 0.08, 0.045, 0.042, 0.09, '#c8c4b8', 8); // Kaffeebecher
      return true;
    }
    case 'aktenschrank': {
      if (!buero) return false;
      const quer = d > w;
      s.box(cx, 0.55, cz, w, 1.1, d, COL.bueroSchrank);
      for (let k = 0; k < 3; k++) {
        const fx = quer ? cx + w / 2 + 0.006 : cx;
        const fz = quer ? cz : cz + d / 2 + 0.006;
        s.box(fx, 0.2 + k * 0.34, fz, quer ? 0.012 : w * 0.9, 0.28, quer ? d * 0.9 : 0.012, COL.bueroSchrankDunkel, 0, 0.002);
        s.box(fx + (quer ? 0.01 : 0), 0.28 + k * 0.34, fz + (quer ? 0 : 0.01), quer ? 0.02 : 0.16, 0.03, quer ? 0.16 : 0.02, '#1e2124', 0, 0.002);
      }
      return true;
    }
    case 'spind':
      // Normale Spinde im Büro-Look; Wärter haben 'wachspind'
      return false;
    case 'wachspind': {
      // Großer Wärter-Spind (unterhalb der Wandhöhe H_HOCH = 1,45 m): Doppeltür, Lüftungsschlitze, Namensschild
      const BREITE = 0.8, HOEHE = 1.34;
      const laengs = w >= d;
      const n = Math.max(1, Math.round((laengs ? w : d) / BREITE));
      const schritt = (laengs ? w : d) / n;
      const tiefe = Math.min(w, d);
      for (let i = 0; i < n; i++) {
        const o = -((laengs ? w : d) / 2) + schritt * (i + 0.5);
        const x = laengs ? cx + o : cx, z = laengs ? cz : cz + o;
        const bw = schritt - 0.04;
        // Korpus + Dach
        s.box(x, HOEHE / 2, z, laengs ? bw : tiefe, HOEHE, laengs ? tiefe : bw, COL.bueroSpind, 0, 0.006);
        s.box(x, HOEHE + 0.02, z, (laengs ? bw : tiefe) + 0.03, 0.04, (laengs ? tiefe : bw) + 0.03, COL.bueroSpindDunkel, 0, 0.006);
        const fz = laengs ? z + tiefe / 2 + 0.006 : z;
        const fx = laengs ? x : x + tiefe / 2 + 0.006;
        const put = (o2: number, y: number, bb: number, h: number) =>
          s.box(laengs ? fx + o2 : fx, y, laengs ? fz : fz + o2, laengs ? bb : 0.012, h, laengs ? 0.012 : bb, COL.bueroSpindDunkel, 0, 0.002);
        put(0, 0.67, bw * 0.92, 1.18); // Türblatt
        put(0, 1.18, bw * 0.7, 0.05); // Lüftungsschlitze oben
        put(0, 1.11, bw * 0.7, 0.035);
        put(0, 0.14, bw * 0.7, 0.035); // Schlitz unten
        s.box(fx + (laengs ? bw * 0.3 : 0.012), 0.68, fz + (laengs ? 0.012 : bw * 0.3), 0.04, 0.1, 0.03, COL.chrom, 0, 0.002); // Griff
        s.box(fx + (laengs ? -bw * 0.1 : 0.012), 0.98, fz + (laengs ? 0.012 : -bw * 0.1), 0.22, 0.08, 0.012, COL.bueroPapier, 0, 0.002); // Namensschild
      }
      return true;
    }
    case 'schluesselbrett': {
      // Gerahmter Schlüsselkasten an der Nordwand mit zwei Reihen Haken und bunten Schlüsselbunden
      s.box(cx, 1.02, cz, w + 0.04, 0.44, 0.06, '#2b3036', 0, 0.006);
      s.box(cx, 1.02, cz + 0.015, w - 0.04, 0.36, 0.04, '#d2cec2', 0, 0.004);
      const n = Math.max(4, Math.round(w / 0.2));
      for (let row = 0; row < 2; row++) {
        const yHook = 1.13 - row * 0.16;
        for (let i = 0; i < n; i++) {
          const x = cx - w / 2 + (w * (i + 0.5)) / n;
          s.box(x, yHook, cz + 0.04, 0.02, 0.02, 0.025, COL.bueroGeraet, 0, 0.002);
          if ((i + row) % 3 !== 2) {
            s.box(x, yHook - 0.055, cz + 0.045, 0.026, 0.09, 0.016, (i + row) % 2 === 0 ? COL.gelb : COL.chrom, 0, 0.002);
          }
        }
      }
      return true;
    }
    case 'stuhl':
      if (!buero) return false;
      if (v?.['task-chair']) {
        const pl = { ...STANDARD_PLATZ, ...PLATZIERUNG.stuhl };
        s.modell(v['task-chair'].scene.clone(), cx, cz, pl.dreh + viertel, pl.mass, undefined, pl.y);
        return true;
      }
      // Fallback: schlichter Drehstuhl aus Quadern
      s.box(cx, 0.28, cz, 0.34, 0.06, 0.34, COL.bueroGeraet);
      s.box(cx, 0.5, cz - 0.15, 0.32, 0.36, 0.05, COL.bueroGeraet);
      s.cyl(cx, 0.14, cz, 0.03, 0.03, 0.28, COL.chrom, 6);
      return true;
    default:
      return false;
  }
}

/** Gefängnisbus aus Quadern: Fahrgestell, Aufbau, Fenster, Streifen, Räder */
function bus(s: Sammler, cx: number, cz: number, w: number, d: number) {
  const L = Math.max(w, d), B = Math.min(w, d) * 0.9;
  const quer = w > d; // Fahrzeug längs der x-Achse?
  const put = (x: number, y: number, z: number, l: number, h: number, b: number, c: string) => s.box(cx + (quer ? x : z), y, cz + (quer ? z : x), quer ? l : b, h, quer ? b : l, c, 0, 0.01);
  put(0, 0.6, 0, L * 0.9, 0.9, B, '#e0e0d8');
  put(0, 0.35, 0, L * 0.92, 0.1, B + 0.02, '#2a4a7a');
  for (let i = -3; i <= 3; i++) put(i * L * 0.12, 0.85, B / 2 + 0.005, L * 0.08, 0.3, 0.02, '#1c2a33');
  for (let i = -3; i <= 3; i++) put(i * L * 0.12, 0.85, -B / 2 - 0.005, L * 0.08, 0.3, 0.02, '#1c2a33');
  put(L * 0.45, 0.45, 0, L * 0.15, 0.5, B * 0.98, '#e0e0d8'); // Motorhaube
  for (const sx of [-0.3, 0.3]) for (const sz of [-1, 1]) s.cyl(cx + (quer ? sx * L : sz * B / 2), 0.2, cz + (quer ? sz * B / 2 : sx * L), 0.2, 0.2, 0.14, '#1c1f24', 10);
}

/** Maschendrahtzaun mit Pfosten, Querstangen und Stacheldraht */
export function zeichneZaun(s: Sammler, edges: { gx: number; gy: number; axis: 'x' | 'y' }[], posts: { gx: number; gy: number }[], inside: (x: number, y: number) => boolean, H = 1.6, stacheldraht = false) {
  for (const p of posts) {
    if (!inside(p.gx, p.gy)) continue;
    s.box(p.gx, H / 2, p.gy, 0.1, H, 0.1, '#6b7078', 0, 0.01);
    s.box(p.gx, H + 0.04, p.gy, 0.14, 0.06, 0.14, '#3a3f44', 0, 0.01);
    if (stacheldraht) s.box(p.gx, H + 0.2, p.gy, 0.05, 0.3, 0.05, '#4a4f55', 0, 0.005);
  }
  for (const e of edges) {
    const x = e.axis === 'x' ? e.gx : e.gx + 0.5, z = e.axis === 'x' ? e.gy + 0.5 : e.gy;
    if (!inside(x, z)) continue;
    const quer = e.axis === 'y';
    const l = 1;
    for (const y of [H - 0.04, 0.05]) s.box(x, y, z, quer ? l : 0.03, 0.03, quer ? 0.03 : l, '#8a9096', 0, 0.005);
    for (let i = 0; i < 8; i++) {
      const o = -0.44 + i * 0.125;
      s.box(quer ? x + o : x, H / 2, quer ? z : z + o, 0.015, H - 0.1, 0.015, '#59616b', 0, 0.003);
    }
    for (const y of stacheldraht ? [H + 0.1, H + 0.2, H + 0.3] : [H + 0.12, H + 0.22]) s.box(x, y, z, quer ? l : 0.015, 0.015, quer ? 0.015 : l, '#1e2023', 0, 0.002);
    if (stacheldraht) for (let i = 0; i < 4; i++) { const o = -0.375 + i * 0.25; s.box(quer ? x + o : x, H + 0.2, quer ? z : z + o, 0.03, 0.2, 0.03, '#1e2023', 0, 0.002); }
  }
}
