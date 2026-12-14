/**
 * Low-Poly-Männchen: Quader mit weichen Kanten, Gelenke als eigene Gruppen (Beine/Arme schwingen).
 * Blickrichtung lokal +z. Reine Darstellung – die Logik bleibt in der Simulation.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COL } from './model';

export interface FigurLook {
  rolle: 'haeftling' | 'wache';
  haut: number;
  haar: number;
  frisur: 'kurz' | 'glatze' | 'lang';
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
const mat = (c: string) => {
  let m = mats.get(c);
  if (!m) mats.set(c, (m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })));
  return m;
};
const geos = new Map<string, THREE.BufferGeometry>();
function box(w: number, h: number, d: number, r = 0.02) {
  const k = `${w},${h},${d},${r}`;
  let g = geos.get(k);
  if (!g) geos.set(k, (g = new RoundedBoxGeometry(w, h, d, 2, r)));
  return g;
}
function teil(parent: THREE.Object3D, w: number, h: number, d: number, c: string, x: number, y: number, z: number, r = 0.02) {
  const m = new THREE.Mesh(box(w, h, d, r), mat(c));
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

export class Figur {
  readonly root = new THREE.Group();
  /** Drehung um die Hochachse (Blickrichtung) */
  readonly body = new THREE.Group();
  private beinL = new THREE.Group();
  private beinR = new THREE.Group();
  private armL = new THREE.Group();
  private armR = new THREE.Group();
  private kopf = new THREE.Group();
  private t = Math.random() * 10;

  constructor(look: FigurLook) {
    const h = look.rolle === 'haeftling';
    const hemd = h ? COL.haeftling : COL.wache;
    const hose = h ? COL.hose : COL.wacheHose;
    const haut = COL.haut[look.haut % COL.haut.length];
    const haar = COL.haar[look.haar % COL.haar.length];
    this.root.add(this.body);

    // Beine (Drehpunkt = Hüfte)
    this.beinL.position.set(-0.075, 0.34, 0);
    this.beinR.position.set(0.075, 0.34, 0);
    teil(this.beinL, 0.12, 0.34, 0.13, hose, 0, -0.17, 0);
    teil(this.beinR, 0.12, 0.34, 0.13, hose, 0, -0.17, 0);
    teil(this.beinL, 0.125, 0.05, 0.17, '#2e2a31', 0, -0.32, 0.02);
    teil(this.beinR, 0.125, 0.05, 0.17, '#2e2a31', 0, -0.32, 0.02);
    this.body.add(this.beinL, this.beinR);

    // Rumpf
    teil(this.body, 0.31, 0.32, 0.18, hemd, 0, 0.5, 0, 0.04);
    if (!h) {
      teil(this.body, 0.32, 0.05, 0.19, '#2a2f3a', 0, 0.37, 0, 0.015); // Gürtel
      teil(this.body, 0.07, 0.07, 0.02, COL.gelb, 0.08, 0.54, 0.095, 0.01); // Marke
    } else {
      teil(this.body, 0.1, 0.05, 0.02, '#ffffff', 0, 0.56, 0.095, 0.01); // Nummernschild
    }

    // Arme (Drehpunkt = Schulter)
    this.armL.position.set(-0.2, 0.62, 0);
    this.armR.position.set(0.2, 0.62, 0);
    teil(this.armL, 0.09, 0.3, 0.1, hemd, 0, -0.14, 0, 0.03);
    teil(this.armR, 0.09, 0.3, 0.1, hemd, 0, -0.14, 0, 0.03);
    teil(this.armL, 0.085, 0.07, 0.09, haut, 0, -0.3, 0, 0.025);
    teil(this.armR, 0.085, 0.07, 0.09, haut, 0, -0.3, 0, 0.025);
    this.body.add(this.armL, this.armR);

    // Kopf
    this.kopf.position.set(0, 0.7, 0);
    teil(this.kopf, 0.22, 0.22, 0.21, haut, 0, 0.12, 0, 0.06);
    teil(this.kopf, 0.035, 0.035, 0.02, '#22181a', -0.05, 0.13, 0.108, 0.01);
    teil(this.kopf, 0.035, 0.035, 0.02, '#22181a', 0.05, 0.13, 0.108, 0.01);
    if (look.frisur !== 'glatze') teil(this.kopf, 0.235, 0.09, 0.225, haar, 0, 0.23, -0.005, 0.04);
    if (look.frisur === 'lang') teil(this.kopf, 0.235, 0.2, 0.07, haar, 0, 0.13, -0.09, 0.03);
    if (!h) {
      teil(this.kopf, 0.25, 0.07, 0.24, '#1f3d66', 0, 0.255, 0, 0.03); // Schirmmütze
      teil(this.kopf, 0.2, 0.025, 0.1, '#14263f', 0, 0.225, 0.14, 0.01); // Schirm
      teil(this.kopf, 0.04, 0.04, 0.01, COL.gelb, 0, 0.265, 0.122, 0.005);
    }
    this.body.add(this.kopf);
  }

  /** Position auf dem Boden (Gitter), Blickwinkel um die Hochachse */
  setze(gx: number, gy: number, hoehe = 0, winkel?: number) {
    this.root.position.set(gx, hoehe, gy);
    if (winkel !== undefined) this.body.rotation.y = winkel;
  }

  /** gehen = true: Beine und Arme schwingen */
  animiere(dt: number, gehen: boolean) {
    this.t += dt * (gehen ? 9 : 1.6);
    if (gehen) {
      const s = Math.sin(this.t) * 0.7;
      this.beinL.rotation.x = s;
      this.beinR.rotation.x = -s;
      this.armL.rotation.x = -s * 0.8;
      this.armR.rotation.x = s * 0.8;
      this.body.position.y = Math.abs(Math.cos(this.t)) * 0.025;
    } else {
      this.beinL.rotation.x = this.beinR.rotation.x = 0;
      this.armL.rotation.x = this.armR.rotation.x = Math.sin(this.t) * 0.03;
      this.body.position.y = 0;
    }
  }

  /** Liegen (Bett): Figur kippt auf den Rücken, Kopf Richtung -z */
  lege() {
    this.body.rotation.set(-Math.PI / 2, 0, 0);
    this.body.position.set(0, 0.07, 0);
  }
}
