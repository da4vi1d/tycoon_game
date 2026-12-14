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
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string) => {
  let m = mats.get(c);
  if (!m) mats.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, flatShading: true })));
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
const cyl = (rt: number, rb: number, h: number, n = 6) => cache(`c${rt},${rb},${h},${n}`, () => new THREE.CylinderGeometry(rt, rb, h, n, 1));
const box = (w: number, h: number, d: number) => cache(`b${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const ball = (r: number, a = 6, b = 5) => cache(`s${r},${a},${b}`, () => new THREE.SphereGeometry(r, a, b));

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
    const w = look.rolle === 'haeftling';
    const hemd = w ? COL.haeftling : COL.wache;
    const hose = w ? COL.hose : COL.wacheHose;
    const haut = COL.haut[look.haut % COL.haut.length];
    const haar = COL.haar[look.haar % COL.haar.length];
    const b = 0.9 + (look.bau ?? 0.5) * 0.25; // Breitenfaktor
    this.root.add(this.body);

    // Beine (Drehpunkt = Hüfte), Schuhe
    for (const [g, x] of [[this.beinL, -0.075 * b], [this.beinR, 0.075 * b]] as const) {
      g.position.set(x, 0.47, 0);
      add(g, cyl(0.062 * b, 0.045, 0.47), hose, 0, -0.235, 0);
      add(g, box(0.1, 0.06, 0.19), '#1d1a1b', 0, -0.45, 0.04);
      this.body.add(g);
    }

    // Oberkörper leicht nach vorn gebeugt
    this.oben.position.set(0, 0.47, 0);
    this.oben.rotation.x = 0.12;
    this.body.add(this.oben);
    const torso = add(this.oben, cyl(0.19 * b, 0.135 * b, 0.4), hemd, 0, 0.2, 0);
    torso.scale.z = 0.62;
    if (w) {
      add(this.oben, box(0.09, 0.05, 0.02), '#e6e1d4', 0, 0.3, 0.125 * 0.7); // Nummernschild
      add(this.oben, box(0.3 * b, 0.025, 0.02), '#8c3a0f', 0, 0.12, 0.09); // Schmutzstreifen
    } else {
      const weste = add(this.oben, cyl(0.2 * b, 0.145 * b, 0.3), '#1f252e', 0, 0.22, 0);
      weste.scale.z = 0.68;
      add(this.oben, box(0.36 * b, 0.05, 0.16), '#14171c', 0, 0.02, 0); // Gürtel
      add(this.oben, box(0.045, 0.26, 0.05), '#14171c', 0.2 * b, -0.1, 0.02); // Schlagstock
      add(this.oben, box(0.06, 0.06, 0.02), COL.gelb, -0.08, 0.34, 0.1); // Marke
    }

    // Arme (Drehpunkt = Schulter), Hände
    for (const [g, x, s] of [[this.armL, -0.215 * b, -1], [this.armR, 0.215 * b, 1]] as const) {
      g.position.set(x, 0.39, 0);
      g.rotation.z = s * 0.07;
      add(g, cyl(0.05, 0.038, 0.4), hemd, 0, -0.19, 0);
      add(g, cyl(0.037, 0.034, 0.12), haut, 0, -0.43, 0); // Unterarm frei
      add(g, ball(0.045, 5, 4), haut, 0, -0.5, 0.01);
      this.oben.add(g);
    }
    if (look.tattoo) add(this.armR, cyl(0.039, 0.036, 0.1), '#2f3f38', 0, -0.43, 0);

    // Hals + Kopf
    add(this.oben, cyl(0.055, 0.065, 0.08), haut, 0, 0.42, 0);
    const kopf = new THREE.Group();
    kopf.position.set(0, 0.54, 0.03);
    this.oben.add(kopf);
    const schaedel = add(kopf, ball(0.11), haut, 0, 0, 0);
    schaedel.scale.set(0.92, 1.08, 1);
    add(kopf, box(0.14, 0.025, 0.02), '#15100e', 0, 0.025, 0.1); // finstere Brauen
    add(kopf, box(0.05, 0.05, 0.03), haut, 0, -0.01, 0.11); // Nase
    if (look.bart || !w) add(kopf, box(0.13, 0.05, 0.05), look.bart ? haar : haut, 0, -0.07, 0.07);
    if (look.frisur === 'kurz') {
      const h = add(kopf, new THREE.SphereGeometry(0.117, 6, 4, 0, Math.PI * 2, 0, 1.15), haar, 0, 0.005, -0.005);
      h.scale.set(0.92, 1.08, 1);
    } else if (look.frisur === 'lang') {
      add(kopf, new THREE.SphereGeometry(0.12, 6, 4, 0, Math.PI * 2, 0, 1.4), haar, 0, 0.01, -0.01).scale.set(0.95, 1.1, 1.05);
      add(kopf, box(0.2, 0.2, 0.06), haar, 0, -0.05, -0.09);
    }
    if (!w) {
      add(kopf, new THREE.CylinderGeometry(0.115, 0.125, 0.07, 6), '#1b2535', 0, 0.1, 0); // Mütze
      add(kopf, box(0.2, 0.02, 0.1), '#0f1520', 0, 0.075, 0.13); // Schirm
      add(kopf, box(0.16, 0.035, 0.03), '#0a0b0d', 0, 0.02, 0.1); // Sonnenbrille
    }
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
