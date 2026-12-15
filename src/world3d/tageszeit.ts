/**
 * Tageszeit-Licht: Sonne/Mond, Himmel, Gras und Lampen für eine Uhrzeit (0–24 h).
 * Reine Darstellung. Später kommt die Uhrzeit aus dem Tagesplan der Simulation.
 */
import * as THREE from 'three';

interface Stufe {
  h: number;
  sonne: string; sonneI: number;
  himmel: string; boden: string; hemiI: number;
  hintergrund: string; gras: string;
  lampen: number; belichtung: number; vignette: number;
}

/** Stützpunkte; dazwischen wird weich überblendet (Nacht = Mond von links oben) */
const STUFEN: Stufe[] = [
  { h: 0, sonne: '#d6e2f0', sonneI: 2.4, himmel: '#8fa4ba', boden: '#3a3633', hemiI: 1.0, hintergrund: '#0d1013', gras: '#1b1e21', lampen: 1, belichtung: 1.0, vignette: 0.55 },
  { h: 5, sonne: '#d6e2f0', sonneI: 2.2, himmel: '#8fa4ba', boden: '#3a3633', hemiI: 1.0, hintergrund: '#12161c', gras: '#1d2220', lampen: 1, belichtung: 1.0, vignette: 0.5 },
  { h: 6.5, sonne: '#ffb27a', sonneI: 2.0, himmel: '#c4a8a0', boden: '#4a4038', hemiI: 1.15, hintergrund: '#6e6577', gras: '#4a6339', lampen: 0.6, belichtung: 1.0, vignette: 0.4 },
  { h: 9, sonne: '#ffe8c4', sonneI: 3.1, himmel: '#cfe0f4', boden: '#7d7467', hemiI: 1.25, hintergrund: '#8fb2c0', gras: '#5d8244', lampen: 0, belichtung: 1.0, vignette: 0.25 },
  { h: 12, sonne: '#fff6e0', sonneI: 3.4, himmel: '#d6e8ff', boden: '#827a6c', hemiI: 1.35, hintergrund: '#9cbfcf', gras: '#648c48', lampen: 0, belichtung: 1.0, vignette: 0.22 },
  { h: 16, sonne: '#ffe0b0', sonneI: 3.1, himmel: '#cfdcec', boden: '#7a6f60', hemiI: 1.25, hintergrund: '#94b0bc', gras: '#5d8244', lampen: 0, belichtung: 1.0, vignette: 0.28 },
  { h: 18.5, sonne: '#ff8a4a', sonneI: 2.1, himmel: '#a894b4', boden: '#4a3c3c', hemiI: 0.95, hintergrund: '#3a3048', gras: '#35452e', lampen: 0.7, belichtung: 1.0, vignette: 0.42 },
  { h: 20.5, sonne: '#d6e2f0', sonneI: 2.3, himmel: '#8fa4ba', boden: '#3a3633', hemiI: 1.0, hintergrund: '#12151b', gras: '#1c2120', lampen: 1, belichtung: 1.0, vignette: 0.5 },
  { h: 24, sonne: '#d6e2f0', sonneI: 2.4, himmel: '#8fa4ba', boden: '#3a3633', hemiI: 1.0, hintergrund: '#0d1013', gras: '#1b1e21', lampen: 1, belichtung: 1.0, vignette: 0.55 },
];

const farbe = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const zahl = (a: number, b: number, t: number) => a + (b - a) * t;

export interface Lichter {
  scene: THREE.Scene;
  sonne: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  gras: THREE.MeshStandardMaterial;
  /** Rasenflecken außerhalb der Mauer (optional): teilen sich die Rasenfarbe */
  fleck?: THREE.MeshStandardMaterial;
  renderer: THREE.WebGLRenderer;
  lampen: { licht: THREE.PointLight; basis: number }[];
  vignette?: HTMLElement | null;
  ziel: THREE.Vector3;
}

export function setzeTageszeit(L: Lichter, stunde: number) {
  const h = ((stunde % 24) + 24) % 24;
  let i = 0;
  while (i < STUFEN.length - 2 && h > STUFEN[i + 1].h) i++;
  const a = STUFEN[i], b = STUFEN[i + 1];
  const t = Math.min(1, Math.max(0, (h - a.h) / (b.h - a.h)));
  L.sonne.color.copy(farbe(a.sonne, b.sonne, t));
  L.sonne.intensity = zahl(a.sonneI, b.sonneI, t);
  L.hemi.color.copy(farbe(a.himmel, b.himmel, t));
  L.hemi.groundColor.copy(farbe(a.boden, b.boden, t));
  L.hemi.intensity = zahl(a.hemiI, b.hemiI, t);
  (L.scene.background as THREE.Color).copy(farbe(a.hintergrund, b.hintergrund, t));
  L.gras.color.copy(farbe(a.gras, b.gras, t));
  L.fleck?.color.copy(L.gras.color);
  const lamp = zahl(a.lampen, b.lampen, t);
  for (const l of L.lampen) { l.licht.intensity = l.basis * lamp; l.licht.visible = lamp > 0.01; }
  if (L.vignette) L.vignette.style.opacity = String(zahl(a.vignette, b.vignette, t) / 0.55);

  // Sonnenbahn: 6 Uhr tief von links, mittags hoch, 18 Uhr tief von rechts; nachts Mond links oben
  const tag = h >= 6 && h <= 18;
  const p = L.ziel;
  if (tag) {
    const w = ((h - 6) / 12) * Math.PI;
    const hoehe = Math.sin(w);
    L.sonne.position.set(p.x - Math.cos(w) * 15 - 4 * hoehe, 2.5 + hoehe * 14, p.z + 9 - hoehe * 3);
  } else {
    L.sonne.position.set(p.x - 16, 14, p.z + 9);
  }
  L.sonne.target.position.copy(p);
}
