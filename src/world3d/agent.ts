/**
 * Figur aus einem geriggten GLB-Modell (Skelett + Animationen Idle/Walk/Run).
 * Die Kleidung besteht aus getrennten Teilen (Oberteil, Hose, Schuhe, Mantel …), jedes Teil
 * wird einzeln eingefärbt – so entstehen Häftlinge, Wachen und viele Varianten aus EINEM Modell.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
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
  /** Welches Modell (Dateiname ohne .glb), Standard: agent */
  modell?: string;
}

// Modelldateien (Lizenz noch zu klären, deshalb nicht im Repo): assets/models/*.glb
const modellDateien = import.meta.glob('../../assets/models/*.glb', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

export interface Vorlage { scene: THREE.Group; clips: THREE.AnimationClip[] }
export type Vorlagen = Record<string, Vorlage>;

let geladen: Promise<Vorlagen> | null = null;
/** Lädt alle Modelle aus assets/models (Name = Dateiname ohne .glb) */
export function ladeAgent(): Promise<Vorlagen> {
  const eintraege = Object.entries(modellDateien);
  if (!eintraege.length) return Promise.reject(new Error('assets/models/*.glb fehlt'));
  return (geladen ??= Promise.all(
    eintraege.map(async ([pfad, url]) => {
      const g = await new GLTFLoader().loadAsync(url);
      return [pfad.split('/').pop()!.replace('.glb', ''), { scene: g.scene, clips: g.animations }] as const;
    }),
  ).then((l) => Object.fromEntries(l)));
}

/** Welche Modelle haben ein eigenes Mützen-Teil */
const MIT_HUT = new Set(['trucker', 'bmx-rider', 'police-officer', 'uniformed-floor-guard']);
/** Modelle mit eigenem Haar-Teil (sonst wird die Frisur auf den Kopf gefärbt) */
const MIT_HAAR = new Set(['pit-boss', 'trucker', 'bmx-rider', 'groundskeeper', 'suburban-resident', 'police-officer', 'uniformed-floor-guard']);

export class AgentFigur {
  readonly root = new THREE.Group();
  readonly mixer: THREE.AnimationMixer;
  private aktionen = new Map<string, THREE.AnimationAction>();
  private aktuell = '';

  constructor(vorlagen: Vorlagen, k: Kleidung) {
    const modellName = k.modell ?? 'agent';
    const v = vorlagen[modellName] ?? vorlagen.agent;
    const hatHaar = MIT_HAAR.has(modellName);
    const hatHut = MIT_HUT.has(modellName);
    const wache = modellName === 'police-officer' || modellName === 'uniformed-floor-guard';
    const modell = clone(v.scene) as THREE.Group;
    const faerbe = (m: THREE.SkinnedMesh, farbe: string | null | undefined) => {
      if (farbe === null) m.visible = false;
      else if (farbe) m.material = new THREE.MeshStandardMaterial({ color: farbe, roughness: 0.85 });
      // '' oder undefined: Originalfarben behalten
    };
    modell.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (!m.isSkinnedMesh) return;
      m.castShadow = true;
      m.frustumCulled = false;
      switch (m.name) {
        case 'body': this.hautUmfaerben(m, k, hatHaar); break;
        case 'attach-face-mesh': faerbe(m, k.haar); break; // Bart
        case 'attach-hair-mesh': if (k.kopf === 'glatze' || (hatHut && k.kopf && ['muetze', 'beanie', 'tuch'].includes(k.kopf))) m.visible = false; else faerbe(m, k.kopfFarbe); break;
        case 'attach-hat-mesh': if (k.kopf && ['muetze', 'beanie', 'tuch'].includes(k.kopf)) faerbe(m, wache ? '' : k.kopfFarbe); else m.visible = false; break;
        case 'attach-top-mesh': faerbe(m, k.oberteil); break;
        case 'attach-bottom-mesh': faerbe(m, k.hose); break;
        case 'attach-feet-mesh': faerbe(m, k.schuhe); break;
        case 'attach-coat-mesh': faerbe(m, k.mantel); break;
        case 'attach-neck-mesh': faerbe(m, k.hals); break;
        case 'attach-belt-mesh': if (!wache) m.visible = false; break;
        case 'attach-eyes-mesh': break;
        default: if (!wache) m.visible = false; // Taschen, Werkzeug, Handschuhe, Rucksack
      }
    });
    this.root.add(modell);
    const kopfKnochen = modell.getObjectByName('Head');
    if (kopfKnochen) kopfKnochen.add(naseBlock(k.haut));
    void hatHut;
    this.mixer = new THREE.AnimationMixer(modell);
    for (const c of v.clips) this.aktionen.set(c.name, this.mixer.clipAction(c));
    this.spiele('Idle');
    this.mixer.setTime(Math.random() * 2);
  }

  /** Hautton, flache Nase, Frisur als Farbe (nur bei Modellen ohne Haar-Teil) */
  private hautUmfaerben(m: THREE.SkinnedMesh, k: Kleidung, hatHaarTeil: boolean) {
    m.geometry = m.geometry.clone();
    const col = m.geometry.getAttribute('color') as THREE.BufferAttribute;
    const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
    // Hautfarbe des Modells finden: häufigste Vertexfarbe; Schatten = dunklere Nebenfarbe (ca. halb so hell)
    const zaehl = new Map<string, number>();
    for (let i = 0; i < col.count; i++) {
      const key = `${col.getX(i).toFixed(2)},${col.getY(i).toFixed(2)},${col.getZ(i).toFixed(2)}`;
      zaehl.set(key, (zaehl.get(key) ?? 0) + 1);
    }
    const sortiert = [...zaehl.entries()].sort((a, b) => b[1] - a[1]);
    const lum = (key: string) => { const [r, g, b] = key.split(',').map(Number); return 0.3 * r + 0.59 * g + 0.11 * b; };
    const haut = sortiert[0][0];
    const schattenKey = sortiert.slice(1).filter(([c]) => { const [r] = c.split(',').map(Number); return r > 0.15; })
      .sort((a, b) => Math.abs(lum(a[0]) - 0.5 * lum(haut)) - Math.abs(lum(b[0]) - 0.5 * lum(haut)))[0]?.[0];
    const gleich = (i: number, key?: string) => {
      if (!key) return false;
      const [r, g, b] = key.split(',').map(Number);
      return Math.abs(col.getX(i) - r) < 0.015 && Math.abs(col.getY(i) - g) < 0.015 && Math.abs(col.getZ(i) - b) < 0.015;
    };
    const ziel = new THREE.Color(k.haut);
    const schatten = ziel.clone().multiplyScalar(0.5);
    const kopfzeug = !hatHaarTeil && k.kopf && k.kopf !== 'glatze' ? new THREE.Color(k.kopfFarbe ?? '#2b1d16') : null;
    // Schnitthöhe der Kopfbedeckung am Kopfwürfel (Kopf: y 1,56 bis 1,70)
    const grenze = k.kopf === 'beanie' ? 1.6 : k.kopf === 'muetze' || k.kopf === 'tuch' ? 1.62 : 1.64;
    for (let i = 0; i < col.count; i++) {
      const istHaut = gleich(i, haut), istSchatten = gleich(i, schattenKey);
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Spitze Nase einebnen: Spitzen-Punkte vor der Gesichtsebene zurück auf die Ebene ziehen
      if (y > 1.5 && y < 1.6 && z > 0.12 && Math.abs(x) < 0.04) pos.setZ(i, 0.106);
      if (!istHaut && !istSchatten) continue;
      const imKopf = y >= 1.55 && Math.abs(x) < 0.14;
      const hinten = k.kopf === 'lang' && z < 0.02 && y >= 1.5;
      if (kopfzeug && imKopf && (y >= grenze || hinten)) col.setXYZ(i, kopfzeug.r, kopfzeug.g, kopfzeug.b);
      else if (istHaut) col.setXYZ(i, ziel.r, ziel.g, ziel.b);
      else col.setXYZ(i, schatten.r, schatten.g, schatten.b);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    m.geometry.computeVertexNormals();
    m.material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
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

/** Nase als einfacher Block am Kopfknochen (Knochenursprung = Kopfansatz bei y 1,46) */
function naseBlock(haut: string): THREE.Object3D {
  const g = new THREE.Group();
  const nase = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.035), new THREE.MeshStandardMaterial({ color: new THREE.Color(haut).multiplyScalar(0.9), roughness: 0.85 }));
  nase.position.set(0, 0.088, 0.122);
  nase.castShadow = true;
  g.add(nase);
  return g;
}

/** Hautfarben, Haarfarben */
const HAUT = ['#f1c9a0', '#d9a273', '#a9714a', '#6e4529'];
const HAAR = ['#17110e', '#3f2a1b', '#8a6a35', '#6e7176'];
const OR = '#e8761f';
const ORH = '#c9601a';

/** Modelle für Häftlinge (Vielfalt) und Wachen */
const HAEFTLING_MODELLE = ['agent', 'pit-boss', 'trucker', 'bmx-rider', 'groundskeeper', 'suburban-resident'];
const WACHEN_MODELLE = ['police-officer', 'uniformed-floor-guard', 'police-officer'];

/** Outfit-Varianten: Häftlinge 0–4, Wachen 0–2 (n = Zufallszahl für Modell, Haut, Haar, Frisur) */
export function kleidungFuer(rolle: 'haeftling' | 'wache' | 'beamter', n: number, outfit: number): Kleidung {
  const haut = HAUT[n % 4];
  const haar = HAAR[(n * 3) % 4];
  const frisur = (['kurz', 'glatze', 'lang', 'kurz'] as const)[n % 4];
  const bart = n % 3 !== 0 ? haar : null;
  if (rolle === 'beamter') {
    // Verwaltungsangestellte: helles Hemd, dunkle Hose, Krawatte (Modell mit eigener Kleidung wird umgefärbt)
    const hemd = ['#d9dde0', '#c7d3de', '#dcd7c9', '#d5dad3'][outfit % 4];
    return { modell: 'suburban-resident', oberteil: hemd, hose: '#2f343b', schuhe: '#1c1b1a', mantel: null, haut, hals: ['#7a2f2f', '#2f4a6a', '#3a3f45', '#6a5a2f'][outfit % 4], haar: bart, kopf: frisur, kopfFarbe: haar };
  }
  if (rolle === 'wache') {
    // Eigene Uniform des Modells bleibt (Farben ''), nur Haut, Haar, Bart ändern sich
    const modell = WACHEN_MODELLE[outfit % WACHEN_MODELLE.length];
    return { modell, oberteil: '', hose: '', schuhe: '', mantel: '', haut, hals: '', haar: bart, kopf: 'muetze', kopfFarbe: haar };
  }
  const modell = HAEFTLING_MODELLE[Math.floor(n / 2) % HAEFTLING_MODELLE.length];
  const hatHut = MIT_HUT.has(modell) || modell === 'agent';
  const basis = { modell, oberteil: OR, hose: ORH, schuhe: '#2b2624', mantel: null, haut, hals: null, haar: bart } as const;
  const hut = (art: 'beanie' | 'tuch', c: string) => (hatHut ? { kopf: art, kopfFarbe: c } : { kopf: frisur, kopfFarbe: haar });
  switch (outfit % 5) {
    case 1: return { ...basis, oberteil: '#e6e1d4', kopf: frisur, kopfFarbe: haar };
    case 2: return { ...basis, ...hut('beanie', '#5d6670') };
    case 3: return { ...basis, hose: '#5a5f66', ...hut('tuch', '#a8322d') };
    case 4: return { ...basis, oberteil: '#c9c3b0', hose: '#c9c3b0', kopf: frisur, kopfFarbe: haar };
    default: return { ...basis, kopf: frisur, kopfFarbe: haar };
  }
}

/** Zivilkleidung (Neuzugänge bis zur Umkleide, Entlassene danach): gleiche Modelle wie die Häftlinge, andere Farben */
export function zivilFuer(n: number): Kleidung {
  const k = kleidungFuer('haeftling', n, 0);
  const hemden = ['#5b7fa6', '#8a6a3f', '#6b8a5a', '#a05a4a', '#7a7a8a', '#b9b3a2'];
  const hosen = ['#3d4a5c', '#4a4036', '#2f343b', '#5a5f66'];
  const jacken = ['#4a5560', '#6a5a45', '#3f4f45'];
  return { ...k, oberteil: hemden[n % hemden.length], hose: hosen[(n >> 1) % hosen.length], schuhe: '#2b2624', mantel: n % 3 === 0 ? jacken[(n >> 2) % jacken.length] : null, kopf: k.kopf === 'beanie' || k.kopf === 'tuch' ? 'kurz' : k.kopf };
}

/** Arzt der Krankenstation: weißer Kittel */
export function arztKleidung(): Kleidung {
  return { ...kleidungFuer('beamter', 250, 1), oberteil: '#f1f2ee', hose: '#d9dcd8', hals: '#5f8896', haar: null, kopf: 'kurz', kopfFarbe: '#3f2a1b' };
}

/** Gleiche Bedienung wie die alten Code-Figuren (setze, animiere, body), damit die Szene unverändert bleibt */
export class FigurAgent {
  readonly root = new THREE.Group();
  readonly body = new THREE.Group();
  private agent: AgentFigur;
  private liegt = false;

  constructor(v: Vorlagen, k: Kleidung) {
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

  /** Liegen ein/aus (Bett): nord = Zelle im Norden (Kopf zur Wand), sonst gespiegelt */
  liege(an: boolean, nord: boolean) {
    if (an === this.liegt) return;
    this.liegt = an;
    if (an) {
      this.body.rotation.set(nord ? -Math.PI / 2 : Math.PI / 2, nord ? 0 : Math.PI, 0);
      this.body.position.set(0, 0.07, 0);
      this.agent.mixer.update(0.01);
    } else {
      this.body.rotation.set(0, 0, 0);
      this.body.position.set(0, 0, 0);
    }
  }

  get liegend() { return this.liegt; }

  private deckeMesh: THREE.Mesh | null = null;

  /** Zudecke über dem Schläfer (nord: Kopf zeigt nach −z, Decke liegt Richtung Füße) */
  decke(an: boolean, nord: boolean, farbe = '#5d6670') {
    if (!an) { if (this.deckeMesh) this.deckeMesh.visible = false; return; }
    if (!this.deckeMesh) {
      this.deckeMesh = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.52), new THREE.MeshStandardMaterial({ color: farbe, roughness: 1 }));
      this.root.add(this.deckeMesh);
    }
    (this.deckeMesh.material as THREE.MeshStandardMaterial).color.set(farbe);
    this.deckeMesh.visible = true;
    this.deckeMesh.position.set(0, 0.17, nord ? 0.24 : -0.24);
  }

  /** Schlafend: Animation anhalten */
  friere() {
    this.liegt = true;
    this.agent.mixer.update(0.01);
  }
}
