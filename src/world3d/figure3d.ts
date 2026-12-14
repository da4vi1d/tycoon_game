/**
 * Low-Poly-Männchen, kantig und menschlich: facettierte Gliedmaßen, breite Schultern, leicht gebeugt.
 * Blickrichtung lokal +z. Reine Darstellung – die Logik bleibt in der Simulation.
 */
import * as THREE from 'three';
import { COL } from './model';

export interface FigurLook {
  rolle: 'haeftling' | 'wache';
  haut: number;
  haar: number;
  frisur: 'kurz' | 'glatze' | 'lang';
  /** Zusatz: Bart, Tattoo am Arm */
  bart?: boolean;
  tattoo?: boolean;
  /** Körperbau: 0 schmal … 1 breit */
  bau?: number;
  /** Outfit-Variante (Häftling 0–4, Wache 0–2) */
  outfit?: number;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string) => {
  let m = mats.get(c);
  if (!m) mats.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: false })));
  return m;
};
const geos = new Map<string, THREE.BufferGeometry>();
const cache = (k: string, f: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) geos.set(k, (g = f()));
  return g;
};
function add(parent: THREE.Object3D, g: THREE.BufferGeometry, c: string, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(g, mat(c));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
const cyl = (rt: number, rb: number, h: number, n = 10) => cache(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n, 1));
const box = (w: number, h: number, d: number) => cache(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const ball = (r: number, a = 10, b = 8) => cache(`s${r},${a},${b}`, () => new THREE.SphereGeometry(r, a, b));

export class Figur {
  readonly root = new THREE.Group();
  /** Drehung um die Hochachse (Blickrichtung) */
  readonly body = new THREE.Group();
  private beinL = new THREE.Group();
  private beinR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private oben = new THREE.Group();
  private t = Math.random() * 10;

  constructor(look: FigurLook) {
    // Kompakt und rund: kurze dicke Beine, kräftiger Rumpf, großer Kopf, Schuhe und Hände.
    const w = look.rolle === 'haeftling';
    const o = look.outfit ?? 0;
    const haut = COL.haut[look.haut % COL.haut.length];
    const haar = COL.haar[look.haar % COL.haar.length];
    const b = 0.95 + (look.bau ?? 0.5) * 0.3; // Breite: schmal … kräftig
    // Kleidung je Outfit: Rumpf, Arme (Ärmel oder nackt), Hose, Weste, Kopfbedeckung
    let rumpf: string = COL.haeftling, aermel: string | null = COL.haeftling, hose: string = COL.hose, weste: string | null = null, kopfzeug: 'keine' | 'muetze' | 'beanie' | 'tuch' = 'keine';
    if (w) {
      if (o === 1) { rumpf = '#e6e1d4'; aermel = null; }                              // weißes Tanktop, nackte Arme
      else if (o === 2) { rumpf = COL.haeftling; aermel = '#e6e1d4'; }                 // Overall-Oberteil über weißem Langarm
      else if (o === 3) { hose = '#5a5f66'; }                                          // orange Hemd, graue Hose
      else if (o === 4) { weste = COL.haeftling; rumpf = '#c9c3b0'; aermel = '#c9c3b0'; hose = '#c9c3b0'; } // beige Anstalts-Kluft mit orangener Weste
      if (o === 2) kopfzeug = 'beanie';
      if (o === 3) kopfzeug = 'tuch';
    } else {
      rumpf = COL.wache; aermel = COL.wache; hose = COL.wacheHose;
      if (o === 0) { weste = '#1f252e'; kopfzeug = 'muetze'; }
      else if (o === 1) { hose = '#2f3b4d'; }                                          // Hemd, keine Mütze
      else { rumpf = '#27456b'; aermel = '#27456b'; kopfzeug = 'muetze'; weste = '#8a8f96'; } // dunkle Jacke, helle Weste
    }
    this.root.add(this.body);

    // Beine + Schuhe (Drehpunkt = Hüfte)
    for (const [g, x] of [[this.beinL, -0.09 * b], [this.beinR, 0.09 * b]] as const) {
      g.position.set(x, 0.3, 0);
      add(g, cyl(0.09 * b, 0.08 * b, 0.3), hose, 0, -0.14, 0);
      const schuh = add(g, ball(0.1), w ? '#2b2624' : '#15181c', 0, -0.285, 0.04);
      schuh.scale.set(0.95 * b, 0.6, 1.5);
      this.body.add(g);
    }

    // Rumpf: rund, leicht nach vorn gebeugt
    this.oben.position.set(0, 0.3, 0);
    this.oben.rotation.x = 0.08;
    this.body.add(this.oben);
    const torso = add(this.oben, cyl(0.2 * b, 0.19 * b, 0.4), rumpf, 0, 0.2, 0);
    torso.scale.z = 0.75;
    if (weste) add(this.oben, cyl(0.208 * b, 0.2 * b, 0.28), weste, 0, 0.24, 0).scale.z = 0.79;
    if (w && o === 2) add(this.oben, cyl(0.206 * b, 0.2 * b, 0.1), COL.hose, 0, 0.05, 0).scale.z = 0.78; // Overall-Gürtelzone

    // Arme: Ärmel oder nackte Haut, Hände
    for (const [g, x, sg] of [[this.armL, -0.26 * b, -1], [this.armR, 0.26 * b, 1]] as const) {
      g.position.set(x, 0.36, 0);
      g.rotation.z = sg * 0.1;
      add(g, cyl(0.075, 0.065, 0.3), aermel ?? haut, 0, -0.14, 0);
      add(g, ball(0.07), haut, 0, -0.32, 0.01);
      this.oben.add(g);
    }

    // Kopf: groß und rund, kleine Augen, Haare/Kopfbedeckung
    const kopf = new THREE.Group();
    kopf.position.set(0, 0.57, 0.02);
    this.oben.add(kopf);
    add(kopf, ball(0.17), haut, 0, 0, 0);
    for (const sx of [-0.06, 0.06]) add(kopf, ball(0.022, 6, 5), '#1a1412', sx, 0.01, 0.15);
    const haube = (r: number, dy: number, bis: number, c: string) => add(kopf, new THREE.SphereGeometry(r, 10, 6, 0, Math.PI * 2, 0, bis), c, 0, dy, -0.008);
    if (kopfzeug === 'muetze') {
      haube(0.18, 0.02, 1.25, '#1b2535');
      add(kopf, box(0.26, 0.03, 0.12), '#0f1520', 0, 0.06, 0.17);
    } else if (kopfzeug === 'beanie') {
      haube(0.18, 0.025, 1.3, '#5d6670');
    } else if (kopfzeug === 'tuch') {
      haube(0.18, 0.02, 1.0, '#a8322d');
    } else if (look.frisur === 'kurz') haube(0.176, 0.012, 1.1, haar);
    else if (look.frisur === 'lang') { haube(0.178, 0.012, 1.55, haar); add(kopf, box(0.24, 0.2, 0.07), haar, 0, -0.06, -0.12); }
  }

  /** Position auf dem Boden (Gitter), Blickwinkel um die Hochachse */
  setze(gx: number, gy: number, hoehe = 0, winkel?: number) {
    this.root.position.set(gx, hoehe, gy);
    if (winkel !== undefined) this.body.rotation.y = winkel;
  }

  /** gehen = true: Beine und Arme schwingen */
  animiere(dt: number, gehen: boolean) {
    this.t += dt * (gehen ? 8 : 1.4);
    if (gehen) {
      const s = Math.sin(this.t) * 0.6;
      this.beinL.rotation.x = s;
      this.beinR.rotation.x = -s;
      this.armL.rotation.x = -s * 0.7;
      this.armR.rotation.x = s * 0.7;
      this.body.position.y = Math.abs(Math.cos(this.t)) * 0.02;
    } else {
      this.beinL.rotation.x = this.beinR.rotation.x = 0;
      this.armL.rotation.x = this.armR.rotation.x = Math.sin(this.t) * 0.02;
      this.body.position.y = 0;
    }
  }
}
