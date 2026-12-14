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
const ball = (r: number, a = 16, b = 12) => cache(`s${r},${a},${b}`, () => new THREE.SphereGeometry(r, a, b));
const kap = (r: number, l: number) => cache(`k${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 6, 14));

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
    const b = 0.9 + (look.bau ?? 0.5) * 0.3; // Breite: schmal … kräftig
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

    // Beine + Schuhe (Drehpunkt = Hüfte): glatte Röhren
    for (const [g, x] of [[this.beinL, -0.075 * b], [this.beinR, 0.075 * b]] as const) {
      g.position.set(x, 0.44, 0);
      add(g, kap(0.07 * b, 0.28), hose, 0, -0.2, 0);
      const schuh = add(g, ball(0.075), w ? '#3a2f2a' : '#15181c', 0, -0.41, 0.045);
      schuh.scale.set(0.95 * b, 0.55, 1.6);
      this.body.add(g);
    }

    // Rumpf: weiche Kapsel, leicht nach vorn gebeugt
    this.oben.position.set(0, 0.44, 0);
    this.oben.rotation.x = 0.07;
    this.body.add(this.oben);
    const torso = add(this.oben, kap(0.17 * b, 0.22), rumpf, 0, 0.22, 0);
    torso.scale.z = 0.72;
    if (weste) add(this.oben, kap(0.178 * b, 0.16), weste, 0, 0.26, 0).scale.z = 0.76;
    if (w && o === 2) add(this.oben, kap(0.176 * b, 0.02), COL.hose, 0, 0.07, 0).scale.z = 0.76;

    // Arme: dünne Röhren, kleine Hände
    for (const [g, x, sg] of [[this.armL, -0.225 * b, -1], [this.armR, 0.225 * b, 1]] as const) {
      g.position.set(x, 0.4, 0);
      g.rotation.z = sg * 0.08;
      add(g, kap(0.05, 0.27), aermel ?? haut, 0, -0.17, 0);
      add(g, ball(0.05), haut, 0, -0.35, 0.01);
      this.oben.add(g);
    }

    // Kopf: klein und glatt, kein Gesicht; Haare oder Kopfbedeckung als weiche Kappe
    const kopf = new THREE.Group();
    kopf.position.set(0, 0.64, 0.015);
    this.oben.add(kopf);
    add(kopf, ball(0.125), haut, 0, 0, 0).scale.set(0.95, 1.05, 1);
    const haube = (r: number, dy: number, bis: number, c: string) => add(kopf, new THREE.SphereGeometry(r, 16, 10, 0, Math.PI * 2, 0, bis), c, 0, dy, -0.01);
    if (kopfzeug === 'muetze') {
      haube(0.135, 0.015, 1.3, '#1b2535');
      add(kopf, new THREE.CylinderGeometry(0.1, 0.1, 0.02, 14, 1, false, -1.2, 2.4), '#0f1520', 0, 0.045, 0.1);
    } else if (kopfzeug === 'beanie') {
      haube(0.135, 0.02, 1.35, '#5d6670');
    } else if (kopfzeug === 'tuch') {
      haube(0.135, 0.015, 1.05, '#a8322d');
    } else if (look.frisur === 'kurz') haube(0.13, 0.01, 1.15, haar);
    else if (look.frisur === 'lang') { haube(0.132, 0.01, 1.6, haar); add(kopf, kap(0.09, 0.08), haar, 0, -0.07, -0.08); }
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
