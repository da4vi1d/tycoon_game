/**
 * Figur aus einem geriggten GLB-Modell (Skelett + Animationen Idle/Walk/Run).
 * Die Kleidung besteht aus getrennten Teilen (Oberteil, Hose, Schuhe, Mantel …), jedes Teil
 * wird einzeln eingefärbt – so entstehen Häftlinge, Wachen und viele Varianten aus EINEM Modell.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
// Modelldatei (Lizenz noch zu klären, deshalb nicht im Repo): assets/models/agent.glb
const modellDateien = import.meta.glob('../../assets/models/agent.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export interface Kleidung {
  oberteil: string;
  hose: string;
  schuhe: string;
  /** Mantel/Jacke darüber, null = keiner */
  mantel: string | null;
  haut: string;
  /** Hals-Teil (Schal/Krawatte), null = aus */
  hals: string | null;
  /** Haare/Bart (eigenes Teil), null = glatt rasiert und kahl */
  haar: string | null;
  /** Kopfbedeckung / Frisur oben auf dem Kopf */
  kopf?: 'kurz' | 'lang' | 'muetze' | 'beanie' | 'tuch' | 'glatze';
  /** Farbe von Frisur bzw. Kopfbedeckung */
  kopfFarbe?: string;
}

let vorlage: Promise<{ scene: THREE.Group; clips: THREE.AnimationClip[] }> | null = null;
export function ladeAgent() {
  const url = Object.values(modellDateien)[0];
  if (!url) return Promise.reject(new Error('assets/models/agent.glb fehlt'));
  return (vorlage ??= new GLTFLoader().loadAsync(url).then((g) => ({ scene: g.scene, clips: g.animations })));
}

const TEIL: Record<string, string> = {
  body: 'haut',
  'attach-face-mesh': 'haar',
  'attach-top-mesh': 'oberteil',
  'attach-bottom-mesh': 'hose',
  'attach-feet-mesh': 'schuhe',
  'attach-coat-mesh': 'mantel',
  'attach-neck-mesh': 'hals',
  'attach-righthand-mesh': 'aus',
};

export class AgentFigur {
  readonly root = new THREE.Group();
  readonly mixer: THREE.AnimationMixer;
  private aktionen = new Map<string, THREE.AnimationAction>();
  private aktuell = '';

  constructor(v: { scene: THREE.Group; clips: THREE.AnimationClip[] }, k: Kleidung) {
    const modell = clone(v.scene) as THREE.Group;
    modell.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      const art = TEIL[m.name];
      if (art === 'aus' || (art && (k as unknown as Record<string, string | null>)[art] === null)) {
        m.visible = false;
        return;
      }
      if (art === 'haut') {
        // Hautton: Hauptfarbe des Körpers ersetzen, Augen/Brauen/Mund (dunkle Punkte) bleiben
        m.geometry = m.geometry.clone();
        const col = m.geometry.getAttribute('color') as THREE.BufferAttribute;
        const ziel = new THREE.Color(k.haut);
        const schatten = ziel.clone().multiplyScalar(0.5);
        const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
        const kopfzeug = k.kopf && k.kopf !== 'glatze' ? new THREE.Color(k.kopfFarbe ?? '#2b1d16') : null;
        // Schnitthöhe der Kopfbedeckung am Kopfwürfel (Kopf: y 1,56 bis 1,70)
        const grenze = k.kopf === 'beanie' ? 1.6 : k.kopf === 'muetze' || k.kopf === 'tuch' ? 1.62 : 1.64;
        for (let i = 0; i < col.count; i++) {
          const r = col.getX(i), g = col.getY(i);
          const haut = Math.abs(r - 0.48) < 0.02 && Math.abs(g - 0.25) < 0.02;
          const hautSchatten = Math.abs(r - 0.25) < 0.02 && Math.abs(g - 0.11) < 0.02;
          if (!haut && !hautSchatten) continue;
          const y = pos.getY(i), z = pos.getZ(i);
          const imKopf = y >= 1.55 && Math.abs(pos.getX(i)) < 0.14;
          const hinten = k.kopf === 'lang' && z < 0.02 && y >= 1.5;
          if (kopfzeug && imKopf && (y >= grenze || hinten)) col.setXYZ(i, kopfzeug.r, kopfzeug.g, kopfzeug.b);
          else if (haut) col.setXYZ(i, ziel.r, ziel.g, ziel.b);
          else col.setXYZ(i, schatten.r, schatten.g, schatten.b);
        }
        m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
      } else if (art && art !== 'haut') {
        const farbe = (k as unknown as Record<string, string>)[art];
        m.material = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.85, vertexColors: false });
      }
    });
    this.root.add(modell);
    const kopfKnochen = modell.getObjectByName('Head');
    if (kopfKnochen && k.kopf === 'muetze') kopfKnochen.add(kopfAufsatz(k.kopf, k.kopfFarbe ?? '#2b1d16'));
    this.mixer = new THREE.AnimationMixer(modell);
    for (const c of v.clips) this.aktionen.set(c.name, this.mixer.clipAction(c));
    this.spiele('Idle');
    this.mixer.setTime(Math.random() * 2);
  }

  spiele(name: 'Idle' | 'Walk' | 'Run') {
    if (name === this.aktuell) return;
    const neu = this.aktionen.get(name);
    if (!neu) return;
    this.aktionen.get(this.aktuell)?.fadeOut(0.2);
    neu.reset().fadeIn(0.2).play();
    this.aktuell = name;
  }
}

/** Mützenschirm am Kopfknochen (Knochenursprung = Kopfansatz, Kopfmitte ca. 0,17 darüber) */
function kopfAufsatz(_art: NonNullable<Kleidung['kopf']>, _farbe: string): THREE.Object3D {
  const g = new THREE.Group();
  const schirm = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.02, 0.1), new THREE.MeshStandardMaterial({ color: '#0f1520' }));
  schirm.position.set(0, 0.2, 0.14);
  schirm.castShadow = true;
  g.add(schirm);
  return g;
}

/** Hautfarben, Haarfarben */
const HAUT = ['#f1c9a0', '#d9a273', '#a9714a', '#6e4529'];
const HAAR = ['#17110e', '#3f2a1b', '#8a6a35', '#6e7176'];
const OR = '#e8761f';
const ORH = '#c9601a';

/** Outfit-Varianten: Häftlinge 0–4, Wachen 0–2 (n = Zufallszahl für Haut, Haar, Frisur) */
export function kleidungFuer(rolle: 'haeftling' | 'wache', n: number, outfit: number): Kleidung {
  const haut = HAUT[n % 4];
  const haar = HAAR[(n * 3) % 4];
  const frisur = (['kurz', 'glatze', 'lang', 'kurz'] as const)[n % 4];
  const bart = n % 3 !== 0 ? haar : null;
  if (rolle === 'wache') {
    const mantel = outfit === 2 ? '#1f252e' : null;
    const kopf = outfit === 1 ? frisur : 'muetze';
    return { oberteil: outfit === 2 ? '#27456b' : '#3f82c8', hose: '#232c3a', schuhe: '#15181c', mantel, haut, hals: null, haar: bart, kopf, kopfFarbe: kopf === 'muetze' ? '#1b2535' : haar };
  }
  const basis = { oberteil: OR, hose: ORH, schuhe: '#2b2624', mantel: null, haut, hals: null, haar: bart } as const;
  switch (outfit % 5) {
    case 1: return { ...basis, oberteil: '#e6e1d4', kopf: frisur, kopfFarbe: haar };
    case 2: return { ...basis, kopf: 'beanie', kopfFarbe: '#5d6670' };
    case 3: return { ...basis, hose: '#5a5f66', kopf: 'tuch', kopfFarbe: '#a8322d' };
    case 4: return { ...basis, oberteil: '#c9c3b0', hose: '#c9c3b0', kopf: frisur, kopfFarbe: haar };
    default: return { ...basis, kopf: frisur, kopfFarbe: haar };
  }
}

/** Gleiche Bedienung wie die alten Code-Figuren (setze, animiere, body), damit die Szene unverändert bleibt */
export class FigurAgent {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private agent: AgentFigur;
  private liegt = false;

  constructor(v: { scene: THREE.Group; clips: THREE.AnimationClip[] }, k: Kleidung) {
    this.agent = new AgentFigur(v, k);
    this.agent.root.scale.setScalar(0.62); // Modell ist ca. 1,7 hoch, eine Kachel = 1
    this.body.add(this.agent.root);
    this.root.add(this.body);
  }

  setze(gx: number, gy: number, hoehe = 0, winkel?: number) {
    this.root.position.set(gx, hoehe, gy);
    if (winkel !== undefined) this.body.rotation.y = winkel;
  }

  animiere(dt: number, gehen: boolean) {
    if (this.liegt) return;
    this.agent.spiele(gehen ? 'Walk' : 'Idle');
    this.agent.mixer.update(dt);
  }

  /** Schlafend: Animation anhalten */
  friere() {
    this.liegt = true;
    this.agent.mixer.update(0.01);
  }
}
