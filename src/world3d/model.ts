/**
 * 3D-Bausteine (Low-Poly): Farben, Quader mit abgerundeten Kanten und der Sammler,
 * der alles Unbewegliche zu EINEM Mesh zusammenfasst (ein Zeichenaufruf für die ganze Welt).
 * Koordinaten: three.x = Gitter-gx, three.z = Gitter-gy, three.y = Höhe (1 Einheit = 1 Kachel).
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Arbeitsstand-Farben für den Prototyp (eigene 3D-Palette, noch nicht abgestimmt) */
export const COL = {
  rasen: '#1b1e21',
  sockel: '#2b2e31',
  bodenZelle: '#6e6a62',
  bodenZelle2: '#65625a',
  bodenFlur: '#59626a',
  bodenFlur2: '#50595f',
  bodenDusche: '#5f7471',
  bodenDusche2: '#566b68',
  wand: '#8d8f8b',
  wandSockel: '#3a3f3e',
  wandKappe: '#a8aaa5',
  gitter: '#262a2e',
  tuerRahmen: '#a67c2a',
  holz: '#5e4126',
  holzHell: '#7a5532',
  bettRahmen: '#2c3034',
  matratze: '#6b6f60',
  decke1: '#58606a',
  decke2: '#6b4a40',
  kissen: '#b9b6a8',
  porzellan: '#b8bcbb',
  chrom: '#7c868d',
  tv: '#1c1f24',
  tvGlas: '#4d7f93',
  haeftling: '#d9601b',
  hose: '#b64c14',
  wache: '#3f82c8',
  wacheHose: '#232c3a',
  gelb: '#c9a02c',
  rost: '#7a3f22',
  schmutz: '#2f2e2b',
  blut: '#4a1c1b',
  haut: ['#e0b48c', '#c68b5d', '#92603c', '#5e3b24'],
  haar: ['#17110e', '#3f2a1b', '#8a6a35', '#6e7176'],
} as const;

export class Sammler {
  private teile: THREE.BufferGeometry[] = [];

  /** Quader (Mitte x,y,z, Größe w,h,d) mit leicht abgerundeten Kanten */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, rot = 0, radius = 0.004) {
    const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01);
    const g = new RoundedBoxGeometry(w, h, d, 1, r);
    if (rot) g.rotateY(rot);
    g.translate(x, y, z);
    this.faerben(g, color);
    this.teile.push(g);
  }

  /** Kantiger Zylinder (wenige Seiten) für Rohre, Stäbe, Eimer */
  cyl(x: number, y: number, z: number, rTop: number, rBot: number, h: number, color: string, seiten = 8) {
    const g = new THREE.CylinderGeometry(rTop, rBot, h, seiten, 1);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    this.geo(g.toNonIndexed(), color);
  }

  /** Beliebige Geometrie (schon an Ort und Stelle) */
  geo(g: THREE.BufferGeometry, color: string) {
    this.faerben(g, color);
    this.teile.push(g);
  }

  private faerben(g: THREE.BufferGeometry, color: string) {
    const c = new THREE.Color(color);
    const n = g.getAttribute('position').count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }

  mesh(): THREE.Mesh {
    const teile = this.teile.map((g) => {
      const n = g.index ? g.toNonIndexed() : g;
      n.deleteAttribute('uv');
      return n;
    });
    const merged = mergeGeometries(teile, false);
    const m = new THREE.Mesh(merged, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }));
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }

  get dreiecke(): number {
    return this.teile.reduce((s, g) => s + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
  }
}
