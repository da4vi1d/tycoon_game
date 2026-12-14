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
  korb: 'yard-basketball-post', dusche: 'beach-shower-post', ausgabe: 'servery-counter', bank: 'gate-seating-row', schrank: 'ppe-locker-bank',
};

export function zeichneProp(s: Sammler, p: Prop, v?: Vorlagen) {
  const r = p.rect;
  const { cx, cz, w, d } = mitte(r);
  // Fertiges Modell vorhanden? Dann das nehmen, sonst die Code-Form unten.
  const name = MODELL[p.kind];
  if (v && name && v[name]) {
    const dreh = p.kind === 'ausgabe' ? 0 : p.kind === 'bank' ? 0 : p.kind === 'korb' ? Math.PI / 2 : 0;
    const k = p.kind === 'bank' ? 0.75 : p.kind === 'ausgabe' ? 0.7 : p.kind === 'schrank' ? 0.7 : 0.62;
    s.modell(v[name].scene.clone(), cx, cz, dreh, k);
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
      else { s.box(cx - w * 0.2, 0.52, cz, 0.3, 0.05, 0.22, '#b9b6a8'); s.box(cx + w * 0.2, 0.56, cz, 0.2, 0.12, 0.16, '#2c3034'); } // Papiere, Monitor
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
      // Computer des Angestellten: Bildschirm mit Fuß, Rückseite zur Kamera, Tastatur auf der Seite des Angestellten
      s.box(cx + w * 0.2, 0.66, cz - d * 0.2, 0.1, 0.1, 0.06, '#2a2d30');
      s.box(cx + w * 0.2, 0.84, cz - d * 0.2, 0.34, 0.26, 0.05, '#22262a');
      s.box(cx + w * 0.2, 0.84, cz - d * 0.2 + 0.03, 0.3, 0.2, 0.012, '#4d7f93');
      s.box(cx + w * 0.2, 0.62, cz - d * 0.38, 0.3, 0.03, 0.1, '#2a2d30');
      // Trennscheibe über der Theke (Glasstreifen als dünner heller Rahmen) und Kantenlinie zum Kunden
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
    case 'bank':
      s.box(cx, 0.3, cz, w, 0.07, d * 0.55, '#7a5532');
      s.box(cx, 0.56, cz - d * 0.22, w, 0.3, 0.06, '#7a5532');
      for (const sx of [-1, 1]) s.box(cx + sx * (w / 2 - 0.08), 0.15, cz, 0.07, 0.3, d * 0.55, '#2c3034');
      break;
    case 'korb': {
      // Pfosten, Brett, Ring mit Netz
      s.cyl(cx, 1.0, cz, 0.05, 0.06, 2.0, '#3a3f44', 8);
      s.box(cx + 0.12, 1.9, cz, 0.04, 0.5, 0.7, '#e6e1d4');
      s.box(cx + 0.12, 1.86, cz, 0.02, 0.28, 0.4, '#c9503a');
      const ring = new THREE.TorusGeometry(0.17, 0.02, 6, 12);
      ring.rotateX(Math.PI / 2);
      ring.translate(cx + 0.32, 1.72, cz);
      s.geo(ring, '#e0762a');
      break;
    }
    case 'hantelbank':
      s.box(cx, 0.32, cz, 0.35, 0.08, d * 0.9, '#2c3034');
      s.box(cx, 0.4, cz, 0.3, 0.1, d * 0.5, '#8a3b2e');
      for (const sz of [-1, 1]) { s.box(cx, 0.55, cz + sz * 0.3, 0.05, 0.5, 0.05, '#4d5660'); s.cyl(cx, 0.88, cz + sz * 0.3, 0.1, 0.1, 0.06, '#1c1f24', 10); }
      s.box(cx, 0.88, cz, 0.04, 0.04, d * 0.85, COL.chrom);
      break;
    case 'klimmzug':
      for (const sx of [-1, 1]) s.cyl(cx + sx * (w / 2 - 0.1), 0.9, cz, 0.05, 0.05, 1.8, '#4d5660', 8);
      s.box(cx, 1.78, cz, w - 0.1, 0.05, 0.05, COL.chrom);
      break;
    case 'buecherregal':
      s.box(cx, 0.8, cz, w, 1.6, d, COL.holz);
      for (let i = 0; i < 4; i++) {
        s.box(cx, 0.24 + i * 0.4, cz + d / 2 - 0.02, w - 0.08, 0.04, 0.03, COL.holzHell);
        for (let j = 0; j < Math.floor(w / 0.16); j++) s.box(cx - w / 2 + 0.1 + j * 0.15, 0.4 + i * 0.4, cz + d / 2 - 0.05, 0.1, 0.24 + ((j * 5 + i) % 3) * 0.04, 0.12, ['#8a3b2e', '#3e5568', '#6f7a3a', '#b9b6a8', '#5d4a6e'][(j + i * 2) % 5], 0, 0.005);
      }
      break;
    case 'wachturm':
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) s.cyl(cx + sx * (w / 2 - 0.1), 1.2, cz + sz * (d / 2 - 0.1), 0.07, 0.09, 2.4, '#4a4f57', 6);
      s.box(cx, 2.4, cz, w, 0.1, d, '#3a3f44');
      s.box(cx, 2.85, cz, w - 0.2, 0.8, d - 0.2, '#8d8f8b');
      s.box(cx, 3.12, cz + (d - 0.2) / 2 + 0.01, w - 0.4, 0.3, 0.02, '#1c2a33'); // Fensterband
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
    case 'bus': bus(s, cx, cz, w, d); break;
    default: break;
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
