/**
 * Die 3D-Welt (three.js, Low-Poly, isometrische Kamera) – Ersatz für die Pixelwelt.
 *
 * Gleiche Bedienung wie `World` (create, setState, zoomBy, recenter, info …), damit `main.ts` nur
 * umschalten muss. Sie zeichnet nur, was die Simulation sagt: Der Grundriss kommt aus `buildLayout`,
 * die Wege der Figuren aus `Crowd`, `Patrol` und `Fleet` (reine Logik, wie bei der Pixelwelt).
 */
import * as THREE from 'three';
import { Crowd, Patrol, type Person } from '../world/crowd';
import { Fleet, nearGate, vehicleKindFor } from '../world/vehicles';
import { type Door, CELL_X0, MAX_SCHALTER, SCHALTER_PITCH, SCHALTER_X0, SCHALTER_STAFF_Y, TOR_W, TOR_Y, MAX_GENERATORS, MAX_SHOWERS, MAX_TABLES, MAX_TANKS, WING_PITCH, buildLayout, cellsForBeds, tablesForLevel, type Layout, type Room } from '../world/layout';
import type { WorldHooks, WorldState } from './../world/state';
import { arztKleidung, FigurAgent, kleidungFuer, ladeAgent, zivilFuer, type Kleidung, type Vorlagen } from './agent';
import { Sammler } from './model';
import { setzeTageszeit, type Lichter } from './tageszeit';
import { baueTorFluegel, baueTuer, baueZellenblock, bauSlotsFuer, freieZellenBuchten, istRohbauZelle, tuerHoehe } from './zellenblock';

/** Mehr Häftlinge zeichnet die 3D-Welt nicht (jede Figur kostet viele Draw Calls) */
export const MAX_FIGUREN_3D = 40;
const MAX_WACHEN_3D = 6;
const MAX_KOECHE_3D = 5;
const MAX_FPS = 30;
const ZOOM_STUFEN = [0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5, 6] as const;
/** Bildschirmpixel pro Kachel-Einheit bei Zoom 1 (entspricht dem Maßstab der Pixelwelt) */
const PX_PRO_EINHEIT = 45;
const ELEV = THREE.MathUtils.degToRad(35.264); // echte Isometrie
/** Hochbett-Höhe der Simulation (Pixel) → 3D-Höhe */
const OBERES_BETT_HOEHE = 0.93;
/** Oberkante der Matratzen im Stockbett (muss zu `hochbett` in zellenblock.ts passen) */
const BETT_UNTEN = 0.3;
const BETT_OBEN = 0.98;
const BUNK_LIFT_PX = 22;

const DREHUNG = { SE: Math.PI / 2, SW: 0, NE: Math.PI, NW: -Math.PI / 2 } as const;
const GRAS_GRUND = '#1b1e21';

interface Ansicht {
  fig: FigurAgent;
  winkel: number;
  /** Trägt gerade Zivil (Neuzugänge bis zur Umkleide, Entlassene danach) */
  zivil?: boolean;
  /** Aktuelle Weltposition der schwebenden Statusleiste passend zur Körperhaltung */
  barX?: number;
  barY?: number;
  barH?: number;
}

/** Fahrzeug aus einem GLB-Modell, Boden auf y=0, Mitte im Ursprung */
function fahrzeugMesh(v: Vorlagen, name: string, mass: number, dreh: number, farbe?: (c: THREE.Color) => THREE.Color): THREE.Mesh | null {
  const vor = v[name];
  if (!vor) return null;
  const s = new Sammler();
  s.modell(vor.scene.clone(), 0, 0, dreh, mass, farbe);
  return s.mesh();
}

/** Weicher, runder Verlauf (Mitte hell, Rand transparent) für den Lichtkegel unter Mastlampen */
function kegelTextur(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const v = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  v.addColorStop(0, 'rgba(255,255,255,1)');
  v.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

export class World3D {
  private host!: HTMLElement;
  private renderer!: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private kamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
  private vorlage!: Vorlagen;
  private hooks: WorldHooks;

  private layout: Layout = buildLayout(1);
  private layoutKey = '';
  private crowd = new Crowd(this.layout);
  private patrol = new Patrol(this.layout);
  private fleet = new Fleet();
  private lastState: WorldState | null = null;
  private firstState = true;

  // Szene
  private statisch: THREE.Mesh | null = null;
  private lichtListe: THREE.Light[] = [];
  private lampen: Lichter['lampen'] = [];
  private flutFlaechen: THREE.Mesh[] = [];
  private flutLichter: THREE.PointLight[] = [];
  private flutGlanz = new THREE.MeshBasicMaterial({ color: '#2c3034' });
  private mastFlaechen: THREE.Object3D[] = [];
  /** Heller Lichtkegel am Boden unter jeder Mastlampe (nur nachts sichtbar, kein echtes Licht) */
  private kegelMat = new THREE.MeshBasicMaterial({ color: '#ffe9b0', map: kegelTextur(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  private sonne = new THREE.DirectionalLight('#d6e2f0', 2.4);
  private hemi = new THREE.HemisphereLight('#8fa4ba', '#3a3633', 1);
  private grasMat = new THREE.MeshStandardMaterial({ color: GRAS_GRUND, roughness: 1 });
  private rasen!: THREE.Mesh;
  private ziel = new THREE.Vector3();
  private stunde = -1;
  private letzteMinute = -1;

  // Türen: Gittertüren, die nach Tagesplan oder bei Annäherung aufschwingen
  private beamte: Ansicht[] = [];
  private tueren: { door: Door; pivot: THREE.Group; p: number; ziel: number; basis: number; dir: 1 | -1; halte: number }[] = [];
  private tuerTakt = 0;
  private tuerMeshe = new Map<string, THREE.Mesh>();

  // Figuren und Fahrzeuge
  private personen = new Map<number, Ansicht>();
  private wachen: Ansicht[] = [];
  private koeche: Ansicht[] = [];
  /** Feste Angestellte der Flügel: Beamte an der Abgabe und an der Rückgabe, Arzt in der Krankenstation */
  private personal: Ansicht[] = [];
  private fahrzeuge = new Map<number, THREE.Object3D>();
  private fahrzeugTypen = new Map<string, THREE.Mesh | null>();

  // Kamera & Overlays
  private zoomIdx = 1;
  private zoomAktuell = 1;
  private pan = new THREE.Vector3();
  private panZiel = new THREE.Vector3();
  private dpr = 1;
  private cssW = 1;
  private cssH = 1;
  private tasten = new Set<string>();
  private hover: Room | null = null;
  private hoverRahmen: THREE.LineLoop | null = null;
  private overlayHost: HTMLElement | null = null;
  private slotEls = new Map<string, HTMLDivElement>();
  private figBarEls = new Map<number, HTMLDivElement>();
  private zaehler = 0;
  private zuletzt = performance.now();
  private rest = 0;

  private constructor(hooks: WorldHooks) {
    this.hooks = hooks;
  }

  static async create(host: HTMLElement, hooks: WorldHooks): Promise<World3D> {
    const w = new World3D(hooks);
    await w.init(host);
    return w;
  }

  private async init(host: HTMLElement): Promise<void> {
    this.host = host;
    this.overlayHost = host.querySelector<HTMLElement>('#world-overlays');
    this.vorlage = await ladeAgent();
    const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: import.meta.env.DEV });
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.domElement.style.display = 'block';
    r.domElement.style.touchAction = 'none';
    host.append(r.domElement);
    this.renderer = r;

    this.scene.background = new THREE.Color('#0d1013');
    this.scene.add(this.hemi, this.sonne, this.sonne.target);
    this.sonne.castShadow = true;
    this.sonne.shadow.mapSize.set(4096, 4096);
    this.sonne.shadow.bias = -0.0004;
    this.sonne.shadow.normalBias = 0.03;
    this.sonne.shadow.radius = 2;
    this.rasen = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), this.grasMat);
    this.rasen.rotation.x = -Math.PI / 2;
    this.rasen.position.y = -0.09;
    this.rasen.receiveShadow = true;
    this.scene.add(this.rasen);

    this.patrol.attachCrowd(this.crowd);
    this.baueSzene();
    this.personalStellen();
    this.resize();
    // Größte Zoomstufe wählen, bei der die gesamte Anlage (~85 % des Viewports) ins Bild passt
    const m = this.layout.mauer;
    const W = m.x1 - m.x0, D = m.y1 - m.y0;
    const isoW = (W + D) * Math.SQRT1_2;
    const isoH = isoW * Math.sin(ELEV);
    const ziel = Math.min(
      (this.cssW * this.dpr * 0.85) / (PX_PRO_EINHEIT * isoW),
      (this.cssH * this.dpr * 0.85) / (PX_PRO_EINHEIT * isoH),
    );
    let fitIdx = 0;
    for (let i = 0; i < ZOOM_STUFEN.length; i++) if (ZOOM_STUFEN[i] <= ziel) fitIdx = i;
    this.zoomIdx = fitIdx;
    this.recenter();
    this.zoomAktuell = this.zoom;
    this.pan.copy(this.panZiel);
    this.stundeSetzen(8);

    new ResizeObserver(() => this.resize()).observe(host);
    this.eingabe(r.domElement);
    const schleife = () => {
      requestAnimationFrame(schleife);
      if (document.hidden) { this.zuletzt = performance.now(); return; }
      const jetzt = performance.now();
      const dt = (jetzt - this.zuletzt) / 1000;
      this.zuletzt = jetzt;
      this.rest += dt;
      if (this.rest < 1 / MAX_FPS) return;
      const schritt = Math.min(0.1, this.rest);
      this.rest = 0;
      this.tick(schritt);
    };
    schleife();
  }

  // ---------- Szene aus dem Grundriss ----------

  private baueSzene(): void {
    const L = this.layout;
    if (this.statisch) {
      this.scene.remove(this.statisch);
      this.statisch.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat.dispose();
      });
    }
    for (const l of this.lichtListe) this.scene.remove(l);
    this.lichtListe = [];
    this.lampen = [];

    const g = L.ground;
    const { mesh, lampen } = baueZellenblock(
      { x0: g.x0, y0: g.y0, x1: g.x1, y1: g.y1 },
      true,
      this.vorlage,
      L,
      false,
      {
        condition: this.lastState?.condition,
        power: this.lastState?.power !== false,
        buildingCells: this.lastState?.activeCellBuilds?.length ?? 0,
        buildingBlock: !!this.lastState?.activeBlockBuild,
      },
    );
    this.statisch = mesh;
    this.scene.add(mesh);
    for (const d of this.tueren) this.scene.remove(d.pivot);
    this.tueren = [];
    if (this.hover?.id.startsWith('slot-')) { this.hover = null; this.aktualisiereHoverRahmen(null); }
    for (const d of L.doors) {
      const hh = tuerHoehe(d.kind);
      const feste = d.kind === 'schleuse' && !!d.fest;
      const schluessel = d.kind === 'tor' ? '-1' : feste ? 'schleuse-fest' : d.kind;
      let m = this.tuerMeshe.get(schluessel);
      if (!m) { m = (d.kind === 'tor' ? baueTorFluegel(this.vorlage) : null) ?? baueTuer(hh, schluessel, this.vorlage); this.tuerMeshe.set(schluessel, m); }
      const pivot = new THREE.Group();
      pivot.add(m.clone());
      const modWing = ((d.gy % WING_PITCH) + WING_PITCH) % WING_PITCH;
      const doppelZweite = (d.kind === 'eingang' && (d.gy === 1 || d.gy === 10)) || (d.kind === 'duschen' && modWing === 1);
      pivot.position.set(d.gx + (d.kind === 'schleuse' && !feste ? 0.1 : 0), 0, d.gy + (doppelZweite ? 1 : 0));
      const basis = doppelZweite ? Math.PI / 2 : d.axis === 'x' ? -Math.PI / 2 : 0;
      pivot.rotation.y = basis;
      this.scene.add(pivot);
      this.tueren.push({ door: d, pivot, p: 0, ziel: 0, basis, dir: doppelZweite ? -1 : 1, halte: 0 });
    }

    // warme Lampen in Nordzellen (höchstens 4), Flutlichter und max. 5 kalte Innenlichter → Summe <= 13 PointLights
    for (const l of lampen.slice(0, 4)) {
      const p = new THREE.PointLight('#ffb75e', 4.5, 4.2, 1.6);
      p.position.set(l.x, l.y, l.z);
      this.scene.add(p);
      this.lichtListe.push(p);
      this.lampen.push({ licht: p, basis: 4.5 });
    }
    // Flutlichter auf den Torpfeilern: leuchten nur nachts, strahlen nach innen in den Hof
    for (const m of this.flutFlaechen) { this.scene.remove(m); m.geometry.dispose(); }
    this.flutFlaechen = [];
    this.flutLichter = [];
    for (const gy of [TOR_Y - 0.2, TOR_Y + TOR_W + 0.2]) {
      for (const dz of [-0.17, 0.17]) {
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.2), this.flutGlanz);
        f.position.set(L.mauer.x0 + 0.28, 3.3, gy + dz);
        this.scene.add(f);
        this.flutFlaechen.push(f);
      }
      const p = new THREE.PointLight('#fff0c8', 14, 16, 1.4);
      p.position.set(L.mauer.x0 + 1.2, 3.2, gy);
      this.scene.add(p);
      this.lichtListe.push(p);
      this.lampen.push({ licht: p, basis: 14 });
      this.flutLichter.push(p);
    }

    // Lampenmasten rund ums Gelände (glatte Masten, nicht kletterbar): Leuchtflächen + Lichtkegel am Boden für alle,
    // ein echtes Punktlicht nur für die Masten mit variant 1 (Budget: warm 4 + Tor 2 + Masten 2 + innen 5 = 13).
    for (const m of this.mastFlaechen) { this.scene.remove(m); m.traverse((o) => (o as THREE.Mesh).geometry?.dispose()); }
    this.mastFlaechen = [];
    for (const pr of L.props.filter((x) => x.kind === 'lampenmast')) {
      const mx = (pr.rect.x0 + pr.rect.x1) / 2, mz = (pr.rect.y0 + pr.rect.y1) / 2;
      const rot = ((pr.rot ?? 0) % 4 + 4) % 4;
      const dx = rot === 1 ? 1 : rot === 3 ? -1 : 0, dz = rot === 0 ? 1 : rot === 2 ? -1 : 0;
      // Leuchtflächen des Strahlers: zwei Linsen vorn am geneigten Gehäuse (nachts hell)
      const kopf = new THREE.Group();
      kopf.position.set(mx + dx * 0.22, 3.68, mz + dz * 0.22);
      kopf.rotation.order = 'YXZ';
      kopf.rotation.y = Math.atan2(dx, dz);
      kopf.rotation.x = 0.48;
      for (const sx of [-0.26, 0.26]) {
        const linse = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.02), this.flutGlanz);
        linse.position.set(sx, 0, 0.075);
        kopf.add(linse);
      }
      this.scene.add(kopf);
      this.mastFlaechen.push(kopf);
      const kegel = new THREE.Mesh(new THREE.CircleGeometry(2.8, 24), this.kegelMat);
      kegel.rotation.x = -Math.PI / 2;
      kegel.position.set(mx + dx * 1.9, 0.04, mz + dz * 1.9);
      kegel.renderOrder = 1;
      this.scene.add(kegel);
      this.mastFlaechen.push(kegel);
      if (pr.variant === 1) {
        const p = new THREE.PointLight('#fff0c8', 12, 15, 1.4);
        p.position.set(mx + dx * 1.0, 3.3, mz + dz * 1.0);
        this.scene.add(p);
        this.lichtListe.push(p);
        this.lampen.push({ licht: p, basis: 12 });
        this.flutLichter.push(p);
      }
    }
    // kaltes Innenlicht: bis zu 2 Zellengänge + Nordwest-Trakt + Küche/Kantine + Wäscherei/Lager
    const innen: [number, number][] = [];
    for (let w = 0; w < Math.min(2, L.wings); w++) innen.push([CELL_X0 + 9, w * WING_PITCH + 1]);
    innen.push([-14, -19], [7, -13], [-14, 21]);
    for (const [x, z] of innen) {
      const p = new THREE.PointLight('#a9d6ff', 4.5, 11, 1.5);
      p.position.set(x, 1.5, z);
      this.scene.add(p);
      this.lichtListe.push(p);
      this.lampen.push({ licht: p, basis: 4.5 });
    }

    // Sonne/Schatten über das ganze Gelände
    const b = L.mauer;
    this.ziel.set((b.x0 + b.x1) / 2, 0, (b.y0 + b.y1) / 2);
    const r = Math.hypot(g.x1 - g.x0, g.y1 - g.y0) / 2;
    const sc = this.sonne.shadow.camera;
    sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = 120;
    sc.updateProjectionMatrix();
    this.rasen.position.x = this.ziel.x;
    this.rasen.position.z = this.ziel.z;
    this.letzteMinute = -1;
    if (this.stunde >= 0) this.stundeSetzen(this.stunde);
    else this.stromAnwenden();
  }

  private stundeSetzen(h: number): void {
    this.stunde = h;
    const min = Math.floor(h * 60);
    if (min === this.letzteMinute) return;
    this.letzteMinute = min;
    setzeTageszeit(
      { scene: this.scene, sonne: this.sonne, hemi: this.hemi, gras: this.grasMat, renderer: this.renderer, lampen: this.lampen, vignette: document.getElementById('vignette'), ziel: this.ziel },
      h,
    );
    this.stromAnwenden();
  }

  private stromAnwenden(): void {
    if (this.lastState?.power === false) {
      for (const l of this.lampen) { l.licht.intensity = 0; l.licht.visible = false; }
      this.flutGlanz.color.set('#2c3034');
      this.kegelMat.opacity = 0;
      return;
    }
    // Leuchtflächen der Flutlichter: nachts hell, tags dunkel
    const an = this.flutLichter.some((l) => l.visible && l.intensity > 7);
    this.flutGlanz.color.set(an ? '#fff2b8' : '#2c3034');
    this.kegelMat.opacity = an ? 0.22 : 0;
  }

  // ---------- Zustand aus der Simulation ----------

  setState(s: WorldState & { hour?: number }): void {
    this.lastState = s;
    const cells = cellsForBeds(s.beds);
    const tables = tablesForLevel(s.kantineLevel);
    const showers = Math.min(MAX_SHOWERS, s.showerPlaces ?? 2);
    const f = s.furnish;
    const gens = Math.min(MAX_GENERATORS, s.generators);
    const tanks = Math.min(MAX_TANKS, s.tanks);
    const comp = s.computers ?? 0;
    const counters = s.counters ?? 1;
    const powerKey = s.power !== false ? 1 : 0;
    const bCells = s.activeCellBuilds?.length ?? 0;
    const bBlock = s.activeBlockBuild ? 1 : 0;
    const condKey = Object.keys(s.condition).sort().map((k) => {
      const v = s.condition[k];
      return `${k}:${v <= 0 ? 0 : v >= 2 ? 2 : 1}`;
    }).join(',');
    const key = `${cells}|${Math.min(tables, MAX_TABLES)}|${s.blocks}|${showers}|${f.bed}|${f.shelf}|${f.tv}|${s.cellUp ? s.cellUp.map((c) => `${c.bed}${c.shelf ? 1 : 0}${c.tv ? 1 : 0}`).join('') : ''}|${s.baths ? JSON.stringify(s.baths) : ''}|${gens}|${tanks}|${s.hof.sitz}${s.hof.basket}${s.hof.gym}|${s.bibliothek}|${comp}|${counters}|${powerKey}|${bCells}|${bBlock}|${condKey}`;
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.layout = buildLayout(cells, tables, { blocks: s.blocks, showers, furnish: f, cellUp: s.cellUp, baths: s.baths, generators: gens, tanks, hof: s.hof, bibliothek: s.bibliothek, computers: comp, counters });
      this.crowd.setLayout(this.layout);
      this.patrol.setLayout(this.layout);
      this.baueSzene();
    }
    this.crowd.setSchedule({ meal: s.meal && !s.riot, night: s.night && !s.riot, shower: s.shower && !s.riot, riot: s.riot, phase: s.phase });
    this.patrol.setHofDuty(s.phase === 'freizeit' && s.hof.sitz && !s.riot);
    this.patrol.sync(Math.min(s.guards, MAX_WACHEN_3D));
    this.crowd.sync(Math.min(s.prisoners, MAX_FIGUREN_3D), this.firstState);
    this.firstState = false;
    if (s.hour !== undefined) this.stundeSetzen(s.hour);
    this.stromAnwenden();
    this.crowd.setIntake(counters, s.serviceSeconds ?? 60);
    this.beamteAbgleichen(counters);
    this.koecheAbgleichen(Math.min(s.cooks, MAX_KOECHE_3D));
  }

  private personalStellen(): void {
    const stelle = (k: Kleidung, x: number, y: number, blick: keyof typeof DREHUNG) => {
      const a = this.neueFigur(k);
      a.fig.setze(x, y, 0, DREHUNG[blick]);
      a.winkel = DREHUNG[blick];
      this.personal.push(a);
    };
    stelle(kleidungFuer('beamter', 201, 1), -8.2, 4.15, 'SW'); // Abgabe in der Umkleide
    stelle(arztKleidung(), -18.45, -13.0, 'NE'); // Krankenstation neben der Liege
    stelle(kleidungFuer('beamter', 203, 2), -5.2, 8.15, 'SW'); // Rückgabe-Schalter
    stelle(kleidungFuer('beamter', 204, 3), -21.45, -23.95, 'NE'); // Büro am Schreibtisch
    this.personal[3]?.fig.sitze(true);
  }

  private neueFigur(k: Kleidung): Ansicht {
    const fig = new FigurAgent(this.vorlage, k);
    this.scene.add(fig.root);
    return { fig, winkel: 0 };
  }

  private entferne(a: Ansicht): void {
    this.scene.remove(a.fig.root);
    a.fig.dispose();
  }

  /** Verwaltungsangestellte hinter den Schaltern (so viele wie besetzte Schalter) */
  private beamteAbgleichen(n: number): void {
    const soll = Math.max(1, Math.min(MAX_SCHALTER, n));
    while (this.beamte.length > soll) this.entferne(this.beamte.pop()!);
    while (this.beamte.length < soll) {
      const i = this.beamte.length;
      const a = this.neueFigur(kleidungFuer('beamter', 200 + i, i));
      a.fig.setze(SCHALTER_X0 + i * SCHALTER_PITCH, SCHALTER_STAFF_Y, 0, 0);
      a.winkel = 0;
      this.beamte.push(a);
    }
  }

  private koecheAbgleichen(n: number): void {
    while (this.koeche.length > n) this.entferne(this.koeche.pop()!);
    while (this.koeche.length < n) {
      const i = this.koeche.length;
      const k: Kleidung = { ...kleidungFuer('beamter', 100 + i, i), oberteil: '#f2f1ec', hose: '#d2d0c8', hals: null, kopf: 'kochmuetze', kopfFarbe: '#3f2a1b' };
      const a = this.neueFigur(k);
      const spot = this.layout.cookSpots[i];
      if (!spot) { this.entferne(a); break; }
      a.fig.setze(spot.x, spot.y, 0, 0);
      a.winkel = 0;
      this.koeche.push(a);
    }
  }

  get info() {
    return { cells: this.layout.cellCount, wings: this.layout.wings };
  }

  // ---------- Frame ----------

  tick(dt: number): void {
    const streik = !!this.lastState?.strike;
    this.zaehler += dt;
    this.tastenPan(dt);
    this.crowd.update(dt);
    if (!streik) this.patrol.update(dt);
    this.fahrzeugeAktualisieren(dt);
    this.tuerenAktualisieren(dt);
    this.figurenAktualisieren(dt);
    if (!streik) {
      for (const k of this.koeche) k.fig.animiere(dt, false);
      for (const b of this.beamte) b.fig.animiere(dt, false);
    }
    for (const a of this.personal) a.fig.animiere(dt, false);
    const f = 1 - Math.exp(-12 * dt);
    this.zoomAktuell += (this.zoom - this.zoomAktuell) * f;
    if (Math.abs(this.zoom - this.zoomAktuell) < 0.001) this.zoomAktuell = this.zoom;
    this.pan.lerp(this.panZiel, f);
    if (this.pan.distanceToSquared(this.panZiel) < 1e-6) this.pan.copy(this.panZiel);
    this.kameraSetzen();
    this.renderer.render(this.scene, this.kamera);
    this.overlaysAktualisieren();
  }

  /** Soll die Tür offen sein? Schleusentore: nach der Schleusensteuerung der Figuren; sonst Tagesphase und Quer-Annäherung */
  private tuerOffen(d: Door, s: WorldState): boolean {
    if (d.kind === 'schleuse') return this.crowd.gateOpen(d.gate);
    if (s.riot) return true;
    const ph = s.phase;
    let byPhase = false;
    switch (d.kind) {
      case 'zelle': byPhase = ph !== 'einschluss' && ph !== 'nachtruhe'; break;
      case 'kantine': byPhase = ph === 'essen'; break;
      case 'duschen': byPhase = ph === 'duschen'; break;
      case 'hof': byPhase = ph === 'freizeit' && s.hof.sitz; break;
      case 'bibliothek': byPhase = (ph === 'freizeit' || ph === 'freizeitInnen') && s.bibliothek > 0; break;
      case 'tor': byPhase = this.fleet.vehicles.some(nearGate); break;
    }
    if (byPhase) return true;
    return this.crowd.anyoneCrossingDoor(d.cx, d.cy, d.axis);
  }

  private tuerenAktualisieren(dt: number): void {
    for (const d of this.tueren) d.halte = Math.max(0, d.halte - dt);
    this.tuerTakt += dt;
    const s = this.lastState;
    if (s && this.tuerTakt >= 0.25) {
      this.tuerTakt = 0;
      const wants = this.tueren.map((d) => (d.door.kind === 'schleuse' && d.door.fest ? false : this.tuerOffen(d.door, s)));
      for (let i = 0; i < this.tueren.length; i++) {
        const d = this.tueren[i];
        // Schleuse: nur ein Flügel (ungerade Kachel) gleitet auf, der andere ist festes Gitter
        if (d.door.kind === 'schleuse' && d.door.fest) {
          d.ziel = 0;
          continue;
        }
        let willOffen = wants[i];
        if (d.door.kind === 'eingang' || d.door.kind === 'duschen') {
          for (let j = 0; j < this.tueren.length; j++) {
            if (j === i || !wants[j]) continue;
            const other = this.tueren[j].door;
            if (other.kind === d.door.kind && other.gx === d.door.gx && Math.abs(other.gy - d.door.gy) <= 1) {
              willOffen = true;
              break;
            }
          }
        }
        if (willOffen) {
          d.ziel = 1;
          d.halte = d.door.kind === 'tor' ? 2.5 : d.door.kind === 'schleuse' ? 0 : 1.8;
        } else if (d.halte <= 0) {
          d.ziel = 0;
        }
      }
    }
    for (const d of this.tueren) {
      if (d.p === d.ziel) continue;
      d.p += Math.sign(d.ziel - d.p) * Math.min(Math.abs(d.ziel - d.p), dt * (d.door.kind === 'tor' ? 0.9 : 2.5));
      if (d.door.kind === 'tor') {
        // Schiebetor: die Zaunflügel gleiten gerade am Zaun entlang (obere Hälfte nach Norden, untere nach Süden)
        const nord = d.door.gy < TOR_Y + TOR_W / 2;
        d.pivot.position.z = d.door.gy + (nord ? -1 : 1) * 2 * d.p;
        d.pivot.position.x = d.door.gx + 0.14;
      } else if (d.door.kind === 'schleuse') {
        // Schiebetür: das Gitterblatt gleitet seitlich neben die Wand (gerade Kachel nach vorn, ungerade zurück)
        // Das bewegliche Gitter gleitet vor dem festen Gitter entlang (Doppeltür aus einem Stück)
        d.pivot.position.set(d.door.gx + 0.1, 0, d.door.gy + (d.door.gleit ?? -1) * d.p);
      } else d.pivot.rotation.y = d.basis + d.dir * d.p * (Math.PI / 2) * 0.95;
    }
  }

  private drehen(a: Ansicht, ziel: number, dt: number): void {
    let d = ziel - a.winkel;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    a.winkel += Math.abs(d) < 0.01 ? d : d * Math.min(1, dt * 14);
    a.fig.body.rotation.y = a.winkel;
  }

  private figurenAktualisieren(dt: number): void {
    const persons = this.crowd.persons;
    const gehende = this.crowd.leaving;
    // Figuren hängen an der festen uid der Person: beim Nachrücken im Array oder beim Wechsel
    // in die Entlassung bleibt dieselbe Figur mit demselben Aussehen erhalten
    const aktiv = new Set<number>();
    for (const p of persons) if (p.id < MAX_FIGUREN_3D) aktiv.add(p.uid);
    for (const p of gehende) aktiv.add(p.uid);
    for (const [uid, a] of this.personen) {
      if (!aktiv.has(uid)) { this.entferne(a); this.personen.delete(uid); }
    }
    const figurFuer = (p: Person): Ansicht => {
      let a = this.personen.get(p.uid);
      if (a && !!a.zivil !== p.zivil) { this.entferne(a); a = undefined; }
      if (!a) {
        a = this.neueFigur(p.zivil ? zivilFuer(p.uid) : kleidungFuer('haeftling', p.uid, p.uid % 5));
        a.zivil = p.zivil;
        this.personen.set(p.uid, a);
      }
      return a;
    };
    const nacht = !!this.lastState?.night;
    for (const p of persons) {
      if (p.id >= MAX_FIGUREN_3D) continue;
      const a = figurFuer(p);
      if (p.delay > 0) { a.fig.root.visible = false; continue; }
      a.fig.root.visible = true;
      const cell = this.layout.cells[Math.min(p.cell, this.layout.cells.length - 1)];
      const knoten = !p.moving && p.loc.kind === 'zelle' ? p.loc.node : -1;
      const oben = knoten === 3;
      const unten = knoten === 2 && nacht;
      const liegt = oben || unten;
      const nord = cell?.side === 'n';
      a.fig.liege(liegt, nord);
      // Zwei Varianten: angezogen auf der Decke oder nachts unter der Decke
      a.fig.decke(liegt && nacht && p.uid % 2 === 0, nord, ['#5d6670', '#6b5a48', '#4d6a5a'][p.uid % 3]);
      let hoehe = (p.z / BUNK_LIFT_PX) * OBERES_BETT_HOEHE;
      let px = p.x, py = p.y;
      if (liegt && cell) {
        // ins Bett legen: die Figur steht mit den Füßen am Ursprung, also Füße ans Fußende (Kopf zur Rückwand)
        const r = cell.beds[0].rect;
        px = (r.x0 + r.x1) / 2;
        py = nord ? r.y1 - 0.35 : r.y0 + 0.35;
        hoehe = oben ? BETT_OBEN : BETT_UNTEN;
      }
      // Sitzen: Kantine, Lesestühle (die beiden letzten Lese-Plätze sind Stehplätze am Regal), Hof-Tribünen (Plätze 0–8 sitzen, ab 9 Stehplätze)
      const sitzt = !liegt && !p.moving && (
        p.loc.kind === 'kantine' ||
        (p.loc.kind === 'bib' && p.loc.spot !== 8 && p.loc.spot !== 9) ||
        (p.loc.kind === 'hof' && p.loc.zone === 'sitz' && p.loc.spot < 9));
      a.fig.sitze(sitzt);
      a.fig.setze(px, py, hoehe);
      a.barX = px;
      a.barY = py;
      a.barH = (liegt ? 0.58 : sitzt ? 1.05 : 1.35) + hoehe;
      if (!liegt) this.drehen(a, DREHUNG[p.dir], dt);
      a.fig.animiere(dt, p.moving);
    }
    // Entlassene auf dem Weg zum Ausgang
    for (const p of gehende) {
      const a = figurFuer(p);
      a.fig.root.visible = true;
      a.fig.liege(false, false);
      a.fig.sitze(false);
      a.fig.decke(false, false, '#5d6670');
      a.fig.setze(p.x, p.y, (p.z / BUNK_LIFT_PX) * OBERES_BETT_HOEHE);
      this.drehen(a, DREHUNG[p.dir], dt);
      a.fig.animiere(dt, p.moving);
    }
    const guards = this.patrol.guards;
    const gear = this.lastState?.guardGear ?? 0;
    const streik = !!this.lastState?.strike;
    while (this.wachen.length > guards.length) this.entferne(this.wachen.pop()!);
    for (let i = 0; i < guards.length; i++) {
      if (!this.wachen[i]) this.wachen[i] = this.neueFigur(kleidungFuer('wache', 20 + i, i % 3));
      const g = guards[i];
      const a = this.wachen[i];
      a.fig.setzeAusruestung(gear);
      a.fig.setze(g.x, g.y, 0);
      this.drehen(a, DREHUNG[g.dir], dt);
      a.fig.animiere(dt, g.moving && !streik);
    }
  }

  private fahrzeugeAktualisieren(dt: number): void {
    for (const passengers of this.crowd.takeVehicles()) this.fleet.spawn(vehicleKindFor(passengers));
    this.fleet.update(dt);
    for (const v of this.fleet.vehicles) {
      let o = this.fahrzeuge.get(v.id);
      if (!o) {
        const vorlage = this.fahrzeugTyp(v.kind);
        if (!vorlage) continue;
        o = vorlage.clone();
        this.scene.add(o);
        this.fahrzeuge.set(v.id, o);
      }
      o.position.set(v.x, 0, v.y);
      o.rotation.y = v.heading;
    }
    for (const [id, o] of this.fahrzeuge) {
      if (!this.fleet.vehicles.some((v) => v.id === id)) { this.scene.remove(o); this.fahrzeuge.delete(id); }
    }
  }

  /** Vorlage (gemeinsame Geometrie) für ein Fahrzeug; Bus gelb → grau */
  private fahrzeugTyp(kind: 'bus' | 'polizeiauto'): THREE.Mesh | null {
    if (!this.fahrzeugTypen.has(kind)) {
      const gelb = (c: THREE.Color) => (c.r > 0.55 && c.g > 0.3 && c.b < 0.12 ? new THREE.Color('#cfd3d4') : c);
      const m = kind === 'bus'
        ? fahrzeugMesh(this.vorlage, 'yellow-school-bus', 0.62, 0, gelb)
        : fahrzeugMesh(this.vorlage, 'police-cruiser', 0.5, 0);
      this.fahrzeugTypen.set(kind, m);
    }
    return this.fahrzeugTypen.get(kind) ?? null;
  }

  // ---------- Kamera ----------

  private ppu(): number {
    return (PX_PRO_EINHEIT * this.zoomAktuell) / this.dpr; // CSS-Pixel pro Kachel-Einheit
  }

  private kameraSetzen(): void {
    const sicht = { w: this.cssW / this.ppu(), h: this.cssH / this.ppu() };
    const k = this.kamera;
    k.left = -sicht.w / 2; k.right = sicht.w / 2; k.top = sicht.h / 2; k.bottom = -sicht.h / 2;
    k.updateProjectionMatrix();
    const z = this.pan;
    const d = 80;
    k.position.set(z.x + d * Math.cos(ELEV) * Math.SQRT1_2, z.y + d * Math.sin(ELEV), z.z + d * Math.cos(ELEV) * Math.SQRT1_2);
    k.lookAt(z);
  }

  private resize(): void {
    this.dpr = window.devicePixelRatio || 1;
    this.cssW = Math.max(1, this.host.clientWidth);
    this.cssH = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(this.cssW, this.cssH);
  }

  /** Inhalt um (dx, dy) CSS-Pixel auf dem Bildschirm verschieben (Ziehen) */
  private panBy(dx: number, dy: number): void {
    const u = this.ppu();
    const k = 1 / Math.sin(ELEV);
    // Bildschirm → Boden: rechts = (+1,0,-1)/√2, runter = (+1,0,+1)/√2, gestreckt um 1/sin(elev)
    this.pan.x -= ((dx / u) - (dy / u) * k) * Math.SQRT1_2;
    this.pan.z -= ((-dx / u) - (dy / u) * k) * Math.SQRT1_2;
    const g = this.layout.ground;
    this.pan.x = Math.max(g.x0, Math.min(g.x1, this.pan.x));
    this.pan.z = Math.max(g.y0, Math.min(g.y1, this.pan.z));
    this.panZiel.copy(this.pan);
  }

  recenter(): void {
    const b = this.layout.mauer;
    this.panZiel.set((b.x0 + b.x1) / 2, 0, (b.y0 + b.y1) / 2);
  }

  zoomBy(step: number): void {
    this.zoomIdx = Math.max(0, Math.min(ZOOM_STUFEN.length - 1, this.zoomIdx + step));
  }

  get zoom(): number {
    return ZOOM_STUFEN[this.zoomIdx];
  }

  // ---------- Eingabe ----------

  private eingabe(canvas: HTMLCanvasElement): void {
    let down: { x: number; y: number } | null = null;
    let dragged = false;
    let last = { x: 0, y: 0 };
    canvas.style.cursor = 'grab';
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      down = { x: e.offsetX, y: e.offsetY };
      last = down;
      dragged = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = { x: e.offsetX, y: e.offsetY };
      if (down) {
        if (!dragged && Math.hypot(p.x - down.x, p.y - down.y) > 6) dragged = true;
        if (dragged) {
          this.panBy(p.x - last.x, p.y - last.y);
          canvas.style.cursor = 'grabbing';
          this.hooks.onHover?.(null, 0, 0);
        }
        last = p;
      } else {
        this.setHover(this.raumBei(p.x, p.y), e.offsetX, e.offsetY);
      }
    });
    const ende = (e: PointerEvent) => {
      if (!down) return;
      if (!dragged && e.type === 'pointerup' && e.button === 0) this.hooks.onRoomClick(this.raumBei(e.offsetX, e.offsetY));
      down = null;
      dragged = false;
      this.setHover(this.raumBei(e.offsetX, e.offsetY), e.offsetX, e.offsetY);
    };
    canvas.addEventListener('pointerup', ende);
    canvas.addEventListener('pointercancel', ende);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerleave', () => {
      if (down) return;
      this.setHover(null, 0, 0);
    });
    let acc = 0;
    let wann = 0;
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      acc += e.deltaY * (e.deltaMode === 1 ? 33 : 1);
      const jetzt = performance.now();
      if (Math.abs(acc) < 60 || jetzt - wann < 120) return;
      this.zoomBy(acc < 0 ? 1 : -1);
      acc = 0;
      wann = jetzt;
    }, { passive: false });
    addEventListener('keydown', (e) => {
      if (!this.tastenAktiv(e)) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) { this.tasten.add(k); e.preventDefault(); }
      else if (k === '+' || k === '=') this.zoomBy(1);
      else if (k === '-') this.zoomBy(-1);
      else if (k === 'home' || k === '0') this.recenter();
    });
    addEventListener('keyup', (e) => this.tasten.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.tasten.clear());
  }

  private tastenAktiv(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return false;
    return !document.querySelector('dialog[open]');
  }

  private tastenPan(dt: number): void {
    if (!this.tasten.size) return;
    const v = (700 / this.dpr) * dt;
    const k = this.tasten;
    const dx = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
    const dy = (k.has('arrowdown') || k.has('s') ? 1 : 0) - (k.has('arrowup') || k.has('w') ? 1 : 0);
    if (dx || dy) this.panBy(-dx * v, -dy * v);
  }

  private ray = new THREE.Raycaster();
  /** Welcher Raum oder Bauslot liegt unter dem Zeiger? (Bodenebene y = 0, inkl. Rohbau-Zellen, Slots und Funktionsräume) */
  private raumBei(sx: number, sy: number): Room | null {
    const ndc = new THREE.Vector2((sx / this.cssW) * 2 - 1, -(sy / this.cssH) * 2 + 1);
    this.ray.setFromCamera(ndc, this.kamera);
    const ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(ebene, hit)) return null;
    const gx = Math.floor(hit.x), gy = Math.floor(hit.z);
    const slots = bauSlotsFuer(this.layout, this.lastState?.activeCellBuilds?.length ?? 0);
    const blockSlot = slots.find((s) => s.kind === 'block');
    if (blockSlot) {
      const r = blockSlot.rect;
      if (gx >= r.x0 && gx < r.x1 && gy >= r.y0 && gy < r.y1) {
        return { id: 'slot-block', type: 'zelle', name: 'Neuer Zellenblock', upgrade: 'block', rects: [{ ...r }], group: 'slot-block' };
      }
    }
    const room = this.layout.roomAt(gx, gy);
    if (!room) {
      if (istRohbauZelle(this.layout, gx, gy)) {
        const r = freieZellenBuchten(this.layout, 256).find((b) => gx >= b.x0 && gx < b.x1 && gy >= b.y0 && gy < b.y1);
        if (r) {
          return { id: 'slot-zelle', type: 'zelle', name: 'Freier Bauplatz: Zelle', upgrade: 'zellen', rects: [{ ...r }], group: 'slot-zelle' };
        }
        return null;
      }
      return null;
    }
    return room.type === 'flur' || room.type === 'schleuse' ? null : room;
  }

  private aktualisiereHoverRahmen(room: Room | null): void {
    if (this.hoverRahmen) {
      this.scene.remove(this.hoverRahmen);
      this.hoverRahmen.geometry.dispose();
      (this.hoverRahmen.material as THREE.Material).dispose();
      this.hoverRahmen = null;
    }
    if (!room || room.rects.length === 0) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of room.rects) {
      x0 = Math.min(x0, r.x0);
      y0 = Math.min(y0, r.y0);
      x1 = Math.max(x1, r.x1);
      y1 = Math.max(y1, r.y1);
    }
    const pts = [
      new THREE.Vector3(x0, 0.07, y0),
      new THREE.Vector3(x1, 0.07, y0),
      new THREE.Vector3(x1, 0.07, y1),
      new THREE.Vector3(x0, 0.07, y1),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: '#f9c22b' });
    this.hoverRahmen = new THREE.LineLoop(geo, mat);
    this.scene.add(this.hoverRahmen);
  }

  private setHover(room: Room | null, x: number, y: number): void {
    const klickbar = !!(room && (room.upgrade || room.staff || room.type === 'kueche' || room.type === 'duschen'));
    const geaendert = room?.id !== this.hover?.id
      || room?.rects[0]?.x0 !== this.hover?.rects[0]?.x0
      || room?.rects[0]?.y0 !== this.hover?.rects[0]?.y0;
    if (geaendert) {
      this.hover = room;
      this.renderer.domElement.style.cursor = klickbar ? 'pointer' : 'grab';
      this.aktualisiereHoverRahmen(klickbar ? room : null);
    }
    this.hooks.onHover?.(room, x, y);
  }

  /** Rechnet Weltkoordinaten (gx, gy, Höhe) in CSS-Pixel auf dem World-Canvas um */
  weltZuBildschirm(gx: number, gy: number, h = 0): { x: number; y: number } {
    const v = new THREE.Vector3(gx, h, gy).project(this.kamera);
    return { x: ((v.x + 1) / 2) * this.cssW, y: ((1 - v.y) / 2) * this.cssH };
  }

  /** Bildschirmposition eines Raumtyps oder des freien Block-Bauslots (für Geld-Popups) */
  raumBildschirmPos(target: Room['type'] | 'slot-block'): { x: number; y: number } | null {
    if (target === 'slot-block') {
      const slot = bauSlotsFuer(this.layout).find((s) => s.kind === 'block');
      if (!slot) return null;
      return this.weltZuBildschirm((slot.rect.x0 + slot.rect.x1) / 2, (slot.rect.y0 + slot.rect.y1) / 2, 0.9);
    }
    const r = this.layout.rooms.find((x) => x.type === target);
    if (!r || r.rects.length === 0) return null;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of r.rects) {
      x0 = Math.min(x0, q.x0);
      y0 = Math.min(y0, q.y0);
      x1 = Math.max(x1, q.x1);
      y1 = Math.max(y1, q.y1);
    }
    return this.weltZuBildschirm((x0 + x1) / 2, (y0 + y1) / 2, 0.9);
  }

  private overlaysAktualisieren(): void {
    const host = this.overlayHost;
    if (!host) return;
    const cellBuilds = this.lastState?.activeCellBuilds ?? [];
    const blockBuild = this.lastState?.activeBlockBuild ?? null;
    const slots = bauSlotsFuer(this.layout, cellBuilds.length);
    const slotIds = new Set(slots.map((s) => s.id));
    for (const [id, el] of this.slotEls) {
      if (!slotIds.has(id)) {
        el.remove();
        this.slotEls.delete(id);
      }
    }
    for (const slot of slots) {
      let el = this.slotEls.get(slot.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'slot-label';
        host.append(el);
        this.slotEls.set(slot.id, el);
      }
      const build = slot.kind === 'zelle-bau'
        ? cellBuilds[Number(slot.id.slice('slot-zelle-bau-'.length))] ?? null
        : slot.kind === 'block'
          ? blockBuild
          : null;
      if (build) {
        el.className = 'slot-label building';
        const rem = Math.max(0, Math.ceil(build.remaining));
        const pct = build.total > 0 ? Math.max(0, Math.min(100, Math.round((1 - build.remaining / build.total) * 100))) : 100;
        const label = slot.kind === 'zelle-bau' ? 'BAUT ZELLE' : 'BAUT BLOCK';
        const txt = `${label} · ${rem}s`;
        const key = `${txt}|${pct}`;
        if (el.dataset.key !== key) {
          el.dataset.key = key;
          el.innerHTML = `${txt}<i style="width:${pct}%"></i>`;
        }
      } else {
        el.className = 'slot-label';
        const txt = `+ ${slot.label}`;
        if (el.dataset.key !== txt) {
          el.dataset.key = txt;
          el.textContent = txt;
        }
      }
      const r = slot.rect;
      const pt = this.weltZuBildschirm((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2, 0.25);
      const off = pt.x < -60 || pt.x > this.cssW + 60 || pt.y < -30 || pt.y > this.cssH + 30;
      el.hidden = off;
      if (!off) {
        el.style.left = `${pt.x}px`;
        el.style.top = `${pt.y}px`;
      }
    }

    const s = this.lastState;
    if (this.zoomAktuell < 1.5 || !s) {
      if (this.figBarEls.size > 0) {
        for (const el of this.figBarEls.values()) el.remove();
        this.figBarEls.clear();
      }
      return;
    }
    const aktiv = new Set<number>();
    const belastung = Math.min(100, Math.max(s.hunger, s.dirt, s.stress ?? 0));
    for (const p of this.crowd.persons) {
      if (p.id >= MAX_FIGUREN_3D || p.delay > 0) continue;
      aktiv.add(p.uid);
      let el = this.figBarEls.get(p.uid);
      if (!el) {
        el = document.createElement('div');
        el.className = 'fig-bar';
        el.append(document.createElement('i'));
        host.append(el);
        this.figBarEls.set(p.uid, el);
      }
      const pct = Math.max(8, Math.min(100, Math.round(100 - belastung + ((p.uid % 11) - 5))));
      const col = s.riot || pct < 30 ? '#e83b3b' : pct < 60 ? '#f9c22b' : '#63c74d';
      const fill = el.firstElementChild as HTMLElement;
      fill.style.width = `${pct}%`;
      fill.style.background = col;
      const a = this.personen.get(p.uid);
      const bx = a?.barX ?? p.x;
      const by = a?.barY ?? p.y;
      const bh = a?.barH ?? (1.35 + (p.z / BUNK_LIFT_PX) * OBERES_BETT_HOEHE);
      const pt = this.weltZuBildschirm(bx, by, bh);
      const off = pt.x < -20 || pt.x > this.cssW + 20 || pt.y < -20 || pt.y > this.cssH + 20;
      el.hidden = off;
      if (!off) {
        el.style.left = `${pt.x}px`;
        el.style.top = `${pt.y}px`;
      }
    }
    for (const [uid, el] of this.figBarEls) {
      if (!aktiv.has(uid)) {
        el.remove();
        this.figBarEls.delete(uid);
      }
    }
  }

  /** Nur für Entwicklung/Screenshots */
  debug() {
    return { layout: this.layout, crowd: this.crowd, state: this.lastState, renderer: this.renderer, zoom: this.zoom };
  }
}
