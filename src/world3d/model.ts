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
  rasen: '#6fae4d',
  sockel: '#4a4f57',
  bodenZelle: '#cdbfa6',
  bodenZelle2: '#c3b499',
  bodenFlur: '#91a8bd',
  bodenFlur2: '#869db3',
  bodenDusche: '#9ccbc7',
  bodenDusche2: '#8ebfbb',
  wand: '#e4dccd',
  wandSockel: '#43727a',
  wandKappe: '#f4efe4',
  gitter: '#59616b',
  tuerRahmen: '#f2b92f',
  holz: '#9b6a3c',
  holzHell: '#c08a52',
  bettRahmen: '#4d535c',
  matratze: '#7d97b3',
  decke1: '#a8b8c9',
  decke2: '#b0856a',
  kissen: '#f3f0e8',
  porzellan: '#eef0f0',
  chrom: '#aab4bc',
  tv: '#262b33',
  tvGlas: '#6fb7d8',
  haeftling: '#fb6b1d',
  hose: '#d9531a',
  wache: '#4d9be6',
  wacheHose: '#2c5f98',
  gelb: '#f2b92f',
  haut: ['#f1c9a0', '#d9a273', '#a9714a', '#6e4529'],
  haar: ['#2b1d16', '#5b3a24', '#c28a3c', '#8a8d93'],
} as const;

export class Sammler {
  private teile: THREE.BufferGeometry[] = [];

  /** Quader (Mitte x,y,z, Größe w,h,d) mit leicht abgerundeten Kanten */
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, rot = 0, radius = 0.012) {
    const r = Math.min(radius, w / 2.01, h / 2.01, d / 2.01);
    const g = new RoundedBoxGeometry(w, h, d, 1, r);
    if (rot) g.rotateY(rot);
    g.translate(x, y, z);
    this.faerben(g, color);
    this.teile.push(g);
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
