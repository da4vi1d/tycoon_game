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
  // Hof: dunkler Stahl, Betonfundamente, Holzbohlen, Gelb als einziger Akzent (passend zu Zäunen/Gittern)
  hofStahl: '#3d4349',
  hofStahlHell: '#586068',
  hofStahlBlank: '#7a838b',
  hofBeton: '#6f6d68',
  hofHolz: '#8c663b',
  hofAkzent: '#c9a02c',
  // Büro/Wärterbüro: sachliche Grau- und Blautöne, dunkle Geräte
  bueroSchrank: '#7d858c',
  bueroSchrankDunkel: '#6a727a',
  bueroSpind: '#627280',
  bueroSpindDunkel: '#3b4650',
  bueroPlatte: '#8c8a82',
  bueroGeraet: '#2a2d30',
  bueroBildschirm: '#4d7f93',
  bueroPapier: '#b9b6a8',
  haut: ['#e0b48c', '#c68b5d', '#92603c', '#5e3b24'],
  haar: ['#17110e', '#3f2a1b', '#8a6a35', '#6e7176'],
} as const;

export class Sammler {
  private teile: THREE.BufferGeometry[] = [];
  private bodenTeile: THREE.BufferGeometry[] = [];
  private glasTeile: THREE.BufferGeometry[] = [];

  /** Flache Bodenkachel (2 Dreiecke, wirft keinen Schatten – spart Hunderttausende Dreiecke) */
  kachel(x: number, z: number, w: number, d: number, color: string, y = 0) {
    const g = new THREE.PlaneGeometry(w, d);
    g.rotateX(-Math.PI / 2);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const n = g.toNonIndexed();
    this.faerben(n, color);
    this.bodenTeile.push(n);
  }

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

  /** Horizontal entlang der X-Achse liegender Zylinder (z. B. Hantelstange, Gewichtsscheiben, Klimmzugstange) */
  cylX(x: number, y: number, z: number, rTop: number, rBot: number, len: number, color: string, seiten = 10) {
    const g = new THREE.CylinderGeometry(rTop, rBot, len, seiten, 1);
    g.rotateZ(Math.PI / 2);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    this.geo(g.toNonIndexed(), color);
  }

  /** Halbtransparentes Glasbauteil (wird separat ohne Tiefenschreiben gezeichnet) */
  glas(x: number, y: number, z: number, w: number, h: number, d: number, color: string) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    g.deleteAttribute('uv');
    const n = g.toNonIndexed();
    this.faerben(n, color);
    this.glasTeile.push(n);
  }

  /**
   * Statisches GLB-Modell (Teile mit Vertex- oder Materialfarben) wird eingebacken: unten auf y=0, Mitte bei (x, z),
   * um `dreh` gedreht, `mass` Kacheln pro Meter. `farbe` darf Farben austauschen (r, g, b linear).
   */
  modell(wurzel: THREE.Object3D, x: number, z: number, dreh = 0, mass = 0.62, farbe?: (c: THREE.Color) => THREE.Color, y = 0, streckX = 1, streckY = 1) {
    wurzel.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(wurzel);
    const mitte = box.getCenter(new THREE.Vector3());
    const norm = new THREE.Matrix4()
      .makeTranslation(x, y, z)
      .multiply(new THREE.Matrix4().makeRotationY(dreh))
      .multiply(new THREE.Matrix4().makeScale(mass * streckX, mass * streckY, mass))
      .multiply(new THREE.Matrix4().makeTranslation(-mitte.x, -box.min.y, -mitte.z));
    wurzel.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      let g = m.geometry.clone();
      if (g.index) g = g.toNonIndexed();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(norm, m.matrixWorld));
      if (!g.getAttribute('normal')) g.computeVertexNormals();
      const n = g.getAttribute('position').count;
      const arr = new Float32Array(n * 3);
      const vc = g.getAttribute('color');
      const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial;
      const glas = !!(mat && (mat.transparent || (mat.opacity !== undefined && mat.opacity < 0.95)));
      const c = new THREE.Color();
      for (let i = 0; i < n; i++) {
        if (vc) c.setRGB(vc.getX(i), vc.getY(i), vc.getZ(i)); else c.copy(mat.color ?? new THREE.Color('#999'));
        (farbe ? farbe(c) : c).toArray(arr, i * 3);
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', g.getAttribute('position'));
      out.setAttribute('normal', g.getAttribute('normal'));
      out.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      (glas ? this.glasTeile : this.teile).push(out);
    });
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
    const baue = (liste: THREE.BufferGeometry[]) => {
      const teile = liste.map((g) => {
        const n = g.index ? g.toNonIndexed() : g;
        n.deleteAttribute('uv');
        return n;
      });
      return mergeGeometries(teile, false);
    };
    const m = this.teile.length
      ? new THREE.Mesh(baue(this.teile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 }))
      : new THREE.Mesh();
    m.castShadow = this.teile.length > 0;
    m.receiveShadow = this.teile.length > 0;
    if (this.bodenTeile.length) {
      const bm = new THREE.Mesh(baue(this.bodenTeile), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 }));
      bm.castShadow = false;
      bm.receiveShadow = true;
      m.add(bm);
    }
    if (this.glasTeile.length) {
      const gm = new THREE.Mesh(
        baue(this.glasTeile),
        new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.36, roughness: 0.25, metalness: 0, depthWrite: false }),
      );
      gm.castShadow = false;
      gm.receiveShadow = false;
      m.add(gm);
    }
    return m;
  }

  get dreiecke(): number {
    const count = (liste: THREE.BufferGeometry[]) =>
      liste.reduce((s, g) => s + (g.index ? g.index.count : g.getAttribute('position').count) / 3, 0);
    return count(this.teile) + count(this.bodenTeile) + count(this.glasTeile);
  }
}
