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
    // Bewusst einfach: dicke Grundformen, keine Gesichtszüge, keine Kleinteile.
    const w = look.rolle === 'haeftling';
    const hemd = w ? COL.haeftling : COL.wache;
    const hose = w ? COL.hose : COL.wacheHose;
    const haut = COL.haut[look.haut % COL.haut.length];
    const haar = COL.haar[look.haar % COL.haar.length];
    const b = 0.92 + (look.bau ?? 0.5) * 0.2; // Breitenfaktor
    this.root.add(this.body);

    // Beine: kurz und dick (Drehpunkt = Hüfte)
    for (const [g, x] of [[this.beinL, -0.085 * b], [this.beinR, 0.085 * b]] as const) {
      g.position.set(x, 0.38, 0);
      add(g, cyl(0.075 * b, 0.065 * b, 0.38, 5), hose, 0, -0.19, 0);
      this.body.add(g);
    }

    // Oberkörper: ein kräftiger Block, leicht nach vorn gebeugt
    this.oben.position.set(0, 0.38, 0);
    this.oben.rotation.x = 0.1;
    this.body.add(this.oben);
    const torso = add(this.oben, cyl(0.2 * b, 0.16 * b, 0.46, 6), hemd, 0, 0.23, 0);
    torso.scale.z = 0.68;
    if (!w) add(this.oben, cyl(0.205 * b, 0.19 * b, 0.2, 6), '#1f252e', 0, 0.32, 0).scale.z = 0.72; // Weste als Farbfläche

    // Arme: dicke Röhren mit Hautfarbe an der Spitze
    for (const [g, x, s] of [[this.armL, -0.25 * b, -1], [this.armR, 0.25 * b, 1]] as const) {
      g.position.set(x, 0.42, 0);
      g.rotation.z = s * 0.08;
      add(g, cyl(0.06, 0.05, 0.36, 5), hemd, 0, -0.17, 0);
      add(g, ball(0.055, 5, 4), haut, 0, -0.38, 0);
      this.oben.add(g);
    }

    // Kopf: eine kantige Kugel, Haare oder Mütze als Kappe darüber
    const kopf = new THREE.Group();
    kopf.position.set(0, 0.6, 0.02);
    this.oben.add(kopf);
    add(kopf, ball(0.125, 6, 5), haut, 0, 0, 0);
    if (!w) {
      add(kopf, new THREE.SphereGeometry(0.135, 6, 3, 0, Math.PI * 2, 0, 1.3), '#1b2535', 0, 0.015, 0);
      add(kopf, box(0.2, 0.025, 0.1), '#0f1520', 0, 0.045, 0.13);
    } else if (look.frisur !== 'glatze') {
      add(kopf, new THREE.SphereGeometry(0.135, 6, 3, 0, Math.PI * 2, 0, look.frisur === 'lang' ? 1.7 : 1.15), haar, 0, 0.012, -0.005);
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
