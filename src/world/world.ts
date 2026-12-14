/**
 * Die Pixelwelt (PixiJS). Zeichnet, was die Simulation sagt – mehr nicht.
 *
 *  - isometrisches Raster, Kachel 64×32, Tiefensortierung per zIndex
 *  - Kamera: ziehen = verschieben, Mausrad/+/- = zoomen (nur ganzzahlig, Nearest Neighbor)
 *  - Zellenblock wächst mit den Betten der Simulation, Männchen laufen vom Tor in ihre Zellen
 *  - Klick auf einen Raum meldet ihn an die UI (öffnet dort das Upgrade-Panel)
 *
 * Die Welt liest nur `beds` und `prisoners` aus der Simulation (`setState`) und schreibt nie zurück.
 */
import { Application, Container, Rectangle, Sprite, Texture, TextureSource } from 'pixi.js';
import { packAtlas, framesFromGrid, type Frames } from './atlas';
import { FLOOR_KINDS, FLOOR_VARIANTS, doorAlongX, doorAlongY, floorTile, post, prop, wallAlongX, wallAlongY, zaunAlongX, zaunAlongY, zaunPost, type Art, type FloorKind } from './blocks';
import { Fleet, VEHICLE_LEN, vehicleKindFor, type Vehicle, type VehicleKind } from './vehicles';
import { Camera, defaultZoom } from './camera';
import { Crowd, Patrol, type Guard, type Person } from './crowd';
import {
  BUBBLE,
  FIG_ANCHOR,
  FIG_H,
  FIG_W,
  FRAME_COUNT,
  SHADOW,
  SHEET_COLS,
  appearanceKey,
  drawAngryBubble,
  drawDirtBubble,
  drawHungerBubble,
  drawShadow,
  drawSheet,
  randomAppearance,
  type Appearance,
} from './figures';
import { DIRS, TILE_W, UNITS, gridToWorld, worldToGrid } from './iso';
import {
  ALL_FURNISH,
  type Furnish,
  MAX_GENERATORS,
  MAX_SHOWERS,
  MAX_TABLES,
  MAX_TANKS,
  buildLayout,
  bunkDepth,
  PLATZ,
  STRASSE,
  type Door,
  cellsForBeds,
  propDepth,
  tablesForLevel,
  wallDepth,
  type Layout,
  type Room,
} from './layout';
import { C, toNumber } from './palette';

/** Mehr Figuren zeichnet die Welt nicht (die Zahl in der Leiste stimmt trotzdem) */
export const MAX_FIGURES = 300;
/** Die Welt rechnet und zeichnet höchstens so oft pro Sekunde (spart Strom, die Simulation läuft unabhängig davon) */
export const MAX_FPS = 30;

export interface WorldHooks {
  /** Klick auf einen Raum (oder ins Leere → null) */
  onRoomClick(room: Room | null): void;
  /** Zeiger über einem Raum (null = keiner). x/y in CSS-Pixeln relativ zur Welt. */
  onHover?(room: Room | null, x: number, y: number): void;
}

export interface WorldState {
  /** Betten insgesamt (bestimmt die Zahl der Zellen) */
  beds: number;
  /** Häftlinge (ganze Zahl) */
  prisoners: number;
  /** Ausbaustufe der Kantine (bestimmt die Zahl der Tische) */
  kantineLevel: number;
  /** Angestellte Köche */
  cooks: number;
  /** Hunger im Block 0–100 (so viel Prozent der Figuren zeigen die Hunger-Blase) */
  hunger: number;
  /** Dreck 0–100 (so viel Prozent zeigen die Dreck-Blase, wenn sie keinen Hunger zeigen) */
  dirt: number;
  /** Gebaute Zellenblöcke (je Block ein Gang mit Duschraum) */
  blocks: number;
  /** Duschplätze je Block */
  showerPlaces: number;
  /** Stufe „Bequemere Zellen“ */
  /** Ausstattung der Zellen */
  furnish: Furnish;
  /** Sichtbare Generatoren (1 + Ausbaustufe) und Tanks/Pumpen (1 + Ausbaustufe) */
  generators: number;
  tanks: number;
  /** Duschzeit */
  shower: boolean;
  /** Riot läuft */
  riot: boolean;
  /** Angestellte Wachen */
  guards: number;
  /** Stufe der Schutzausrüstung der Wachen (0–3) */
  guardGear: number;
  /** Essenszeit (und die Kantine gibt etwas aus) */
  meal: boolean;
  /** Nachtruhe */
  night: boolean;
  /** Tagesphase aus dem Tagesplan (steuert Türen und Freizeit) */
  phase: string;
  /** Hof: false = Ruine; sitz = Hof renoviert; basket / gym = ausgebaut */
  hof: { sitz: boolean; basket: boolean; gym: boolean };
  /** Bibliothek: 0 = Ruine, 1 = renoviert, 2 = ausgebaut */
  bibliothek: number;
  /** Zustand der Räume je Raumtyp: -1 Ruine, 0 ranzig … 3 top */
  condition: Record<string, number>;
  /** Uhrzeit in Stunden (0–24, mit Bruchteil) – nur die 3D-Welt nutzt sie für das Tageslicht */
  hour?: number;
}

/** Bodensorten ohne Zustand (nur eine Stufe) */
const PLAIN_FLOORS = new Set<FloorKind>(['draussen', 'gras', 'strasse', 'platz', 'ruine']);
const DEFAULT_STATE: WorldState = {
  beds: 4, prisoners: 0, kantineLevel: 0, cooks: 0, hunger: 0, dirt: 0, blocks: 1, showerPlaces: 2,
  furnish: { bed: 0, shelf: false, tv: false }, generators: 1, tanks: 1, shower: false, riot: false, guards: 0, guardGear: 0,
  meal: false, night: false, phase: 'einschluss', hof: { sitz: false, basket: false, gym: false }, bibliothek: 0, condition: {},
};
const zFor = (kind: FloorKind, z: number) => (PLAIN_FLOORS.has(kind) ? 3 : Math.max(0, Math.min(3, z)));

/** Ab so viel Hunger erscheinen die ersten Blasen (darunter bleibt das Bild ruhig) */
const HUNGER_BUBBLE_MIN = 10;
/** So viele Köche stehen höchstens sichtbar hinter der Ausgabe */
const MAX_COOK_FIGURES = 5;

interface PersonView {
  root: Container;
  body: Sprite;
  shadow: Sprite;
  bubble?: Sprite;
  /** Alle Frames dieser Figur (Zeilen = Richtungen, Spalten = Frames) */
  frames: Texture[][];
}


export class World {
  readonly cam = new Camera();
  private app!: Application;
  private host!: HTMLElement;
  private stage = new Container();
  private groundLayer = new Container();
  private objectLayer = new Container();
  private layout: Layout = buildLayout(1);
  private crowd = new Crowd(this.layout);
  private statics: Frames = {};
  private floorSprites = new Map<string, { sprite: Sprite; kind: FloorKind; variant: number; z: number }[]>();
  private doorSprites: { door: Door; sprite: Sprite; open: boolean }[] = [];
  private fleet = new Fleet();
  private vehicleViews = new Map<number, Sprite>();
  private doorClock = 0;
  private staticSprites: Sprite[] = [];
  private views = new Map<number, PersonView>();
  private cookViews: PersonView[] = [];
  private layoutKey = '';
  private dirtTex!: Texture;
  private angryTex!: Texture;
  private patrol = new Patrol(this.layout);
  private guardViews: PersonView[] = [];
  private guardGear = 0;
  /** Höchstens so viele Wachen laufen sichtbar herum */
  static readonly MAX_GUARD_FIGURES = 12;
  private bubbleTex!: Texture;
  private sheets = new Map<string, Texture[][]>();
  private shadowTex!: Texture;
  private hovered: Room | null = null;
  private firstState = true;
  private keys = new Set<string>();
  private lastState: WorldState | null = null;
  private condition: Record<string, number> = {};
  private get state(): WorldState {
    return this.lastState ?? DEFAULT_STATE;
  }
  private dpr = 1;
  private hooks: WorldHooks;

  private constructor(hooks: WorldHooks) {
    this.hooks = hooks;
  }

  static async create(host: HTMLElement, hooks: WorldHooks): Promise<World> {
    const w = new World(hooks);
    await w.init(host);
    return w;
  }

  private async init(host: HTMLElement): Promise<void> {
    this.host = host;
    TextureSource.defaultOptions.scaleMode = 'nearest';
    this.app = new Application();
    await this.app.init({
      width: 16,
      height: 16,
      resolution: 1,
      autoDensity: false,
      antialias: false,
      roundPixels: true,
      backgroundColor: toNumber(C.b0),
      preference: 'webgl',
    });
    const canvas = this.app.canvas;
    canvas.style.display = 'block';
    canvas.style.touchAction = 'none';
    host.append(canvas);

    this.objectLayer.sortableChildren = true;
    this.stage.addChild(this.groundLayer, this.objectLayer);
    this.app.stage.addChild(this.stage);

    this.buildStaticArt();
    this.rebuild();

    this.resize();
    this.cam.zoom = defaultZoom(this.cam.viewW);
    this.recenter();
    this.applyCamera();

    new ResizeObserver(() => this.resize()).observe(host);
    addEventListener('resize', () => this.resize());
    this.bindInput(canvas);
    this.app.ticker.maxFPS = MAX_FPS;
    this.app.ticker.add((t) => this.tick(t.deltaMS / 1000));
  }

  // ---------- Grafik vorbereiten ----------

  private buildStaticArt(): void {
    const items: Record<string, import('./pixels').PixelGrid> = {};
    for (const kind of FLOOR_KINDS) {
      for (let v = 0; v < FLOOR_VARIANTS; v++) {
        for (const z of PLAIN_FLOORS.has(kind) ? [3] : [0, 1, 2, 3]) {
          items[`floor:${kind}:${v}:0:${z}`] = floorTile(kind, v, false, z);
          items[`floor:${kind}:${v}:1:${z}`] = floorTile(kind, v, true, z);
        }
      }
    }
    for (let z = 0; z < 4; z++) {
      this.artOffsets[`wallX:${z}`] = wallAlongX(z);
      this.artOffsets[`wallY:${z}`] = wallAlongY(z);
      this.artOffsets[`post:${z}`] = post(z);
      items[`wallX:${z}`] = this.artOffsets[`wallX:${z}`].grid;
      items[`wallY:${z}`] = this.artOffsets[`wallY:${z}`].grid;
      items[`post:${z}`] = this.artOffsets[`post:${z}`].grid;
    }
    const extra: Record<string, Art> = {
      zaunX: zaunAlongX(),
      zaunY: zaunAlongY(),
      zaunPost: zaunPost(),
      doorX0: doorAlongX(false),
      doorX1: doorAlongX(true),
      doorY0: doorAlongY(false),
      doorY1: doorAlongY(true),
    };
    for (const [k, art] of Object.entries(extra)) {
      this.artOffsets[k] = art;
      items[k] = art.grid;
    }
    // Möbel: alle Sorten stehen schon im Layout mit einem Zellenpaar (Nord- und Südzelle sind gespiegelt)
    const full = { sitz: true, basket: true, gym: true };
    const allProps = [
      ...ALL_FURNISH.flatMap((furnish) =>
        buildLayout(2, MAX_TABLES, { showers: MAX_SHOWERS, furnish, generators: MAX_GENERATORS, tanks: MAX_TANKS, hof: full, bibliothek: 2 }).props,
      ),
      // Ruinen (Schutt) und Fahrzeuge
      ...buildLayout(2).props,
      ...(['bus', 'polizeiauto'] as VehicleKind[]).map((kind) => ({
        kind,
        rect: { x0: 0, y0: 0, x1: 2, y1: VEHICLE_LEN[kind] },
        room: 'fahrzeug',
        flip: undefined as boolean | undefined,
        variant: undefined as number | undefined,
      })),
    ];
    for (const p of allProps) {
      const k = this.propKey(p.kind, p.rect, p.flip, p.variant);
      if (!items[k]) {
        const art = prop(p.kind, p.rect, p.flip, p.variant);
        this.artOffsets[k] = art;
        items[k] = art.grid;
      }
    }
    this.statics = packAtlas(items);
    this.shadowTex = framesFromGrid(drawShadow(), { s: new Rectangle(0, 0, SHADOW.w, SHADOW.h) }).s;
    this.bubbleTex = framesFromGrid(drawHungerBubble(), { b: new Rectangle(0, 0, BUBBLE.w, BUBBLE.h) }).b;
    this.dirtTex = framesFromGrid(drawDirtBubble(), { b: new Rectangle(0, 0, BUBBLE.w, BUBBLE.h) }).b;
    this.angryTex = framesFromGrid(drawAngryBubble(), { b: new Rectangle(0, 0, BUBBLE.w, BUBBLE.h) }).b;
  }

  private artOffsets: Record<string, Art> = {};

  private propKey(kind: string, r: { x0: number; y0: number; x1: number; y1: number }, flip = false, variant = 0): string {
    return `prop:${kind}${flip ? ':flip' : ''}:v${variant}:${Math.round((r.x1 - r.x0) * UNITS)}x${Math.round((r.y1 - r.y0) * UNITS)}`;
  }

  /** Alle Frames einer Erscheinung (Zeilen = Richtungen, Spalten = Stehen 0–1, Laufen 0–3) */
  private sheetFor(a: Appearance): Texture[][] {
    const key = appearanceKey(a);
    let rows = this.sheets.get(key);
    if (rows) return rows;
    const grid = drawSheet(a);
    const rects: Record<string, Rectangle> = {};
    for (let r = 0; r < DIRS.length; r++) {
      for (let c = 0; c < SHEET_COLS; c++) rects[`${r}:${c}`] = new Rectangle(c * FIG_W, r * FIG_H, FIG_W, FIG_H);
    }
    const frames = framesFromGrid(grid, rects);
    rows = DIRS.map((_, r) => Array.from({ length: SHEET_COLS }, (_, c) => frames[`${r}:${c}`]));
    this.sheets.set(key, rows);
    return rows;
  }

  // ---------- Aufbau der Szene ----------

  /** Räumt die feste Szene ab und baut sie aus dem Layout neu auf (passiert nur beim Zellen-Anbau). */
  private rebuild(): void {
    for (const s of this.staticSprites) s.destroy();
    this.staticSprites = [];
    this.doorSprites = [];
    this.groundLayer.removeChildren().forEach((c) => c.destroy());
    this.floorSprites.clear();
    const L = this.layout;
    const cond = this.condition;
    const room0 = (type: string) => cond[type] ?? 3;

    // Boden: Gelände (Gras) um die Mauer, Straße vor dem Tor, innen Beton, dazu die Räume
    const g = L.ground;
    const m = L.mauer;
    const onRoad = (gx: number, gy: number) => gx >= STRASSE.x0 && gx < STRASSE.x1 && gy >= STRASSE.y0 && gy < STRASSE.y1;
    const insideMauer = (gx: number, gy: number) => gx >= m.x0 && gx < m.x1 && gy >= m.y0 && gy < m.y1;
    for (let gy = g.y0; gy < g.y1; gy++) {
      for (let gx = g.x0; gx < g.x1; gx++) {
        const road = onRoad(gx, gy);
        // weit im Norden nur die Straße selbst zeichnen
        if (!road && gy < m.y0 - 10) continue;
        const room = L.roomAt(gx, gy);
        let kind: FloorKind;
        let z = 3;
        if (room) {
          const c = room0(room.type);
          kind = c < 0 ? 'ruine' : room.type;
          z = Math.max(0, c);
          if (room.type === 'hof' && this.state.hof.basket && gx >= PLATZ.x0 && gx < PLATZ.x1 && gy >= PLATZ.y0 && gy < PLATZ.y1) kind = 'platz';
        } else if (road) kind = 'strasse';
        else kind = insideMauer(gx, gy) ? 'draussen' : 'gras';
        let variant = ((gx * 7 + gy * 13) & 0x7fffffff) % FLOOR_VARIANTS;
        // Straße: ungerade Varianten haben die gestrichelte Mittellinie – nur in der Mitte, jede zweite Kachel
        if (kind === 'strasse') variant = gx === Math.floor((STRASSE.x0 + STRASSE.x1) / 2) && (gy & 1) === 0 ? 1 : 0;
        const zz = zFor(kind, z);
        const sprite = new Sprite(this.statics[`floor:${kind}:${variant}:0:${zz}`]);
        const p = gridToWorld(gx, gy);
        sprite.position.set(p.x - TILE_W / 2, p.y);
        this.groundLayer.addChild(sprite);
        const id = room?.id ?? 'draussen';
        if (!this.floorSprites.has(id)) this.floorSprites.set(id, []);
        this.floorSprites.get(id)!.push({ sprite, kind, variant, z: zz });
      }
    }

    // Wände, Zaun, Türen und Pfosten
    const place = (art: Art, key: string, ux: number, uy: number, depth: number) => {
      const s = new Sprite(this.statics[key]);
      s.position.set((ux - uy) * 2 - art.ox, ux + uy - art.oy);
      s.zIndex = depth;
      this.objectLayer.addChild(s);
      this.staticSprites.push(s);
      return s;
    };
    const T = 4;
    const wear = (e: { a?: string; b?: string }) => {
      const cs = [e.a, e.b].filter((t): t is string => !!t && t !== 'schleuse').map((t) => Math.max(0, room0(t)));
      return cs.length ? Math.min(...cs) : 3;
    };
    for (const e of L.wallEdges) {
      const z = wear(e);
      if (e.axis === 'y') {
        place(this.artOffsets[`wallX:${z}`], `wallX:${z}`, e.gx * UNITS + T / 2, e.gy * UNITS - T / 2, wallDepth(e));
      } else {
        place(this.artOffsets[`wallY:${z}`], `wallY:${z}`, e.gx * UNITS - T / 2, e.gy * UNITS + T / 2, wallDepth(e));
      }
    }
    for (const p of L.posts) {
      // Pfosten bekommen den Zustand des ranzigsten Raums ringsum; einfach: der des Nachbarraums
      const near = L.roomAt(p.gx, p.gy) ?? L.roomAt(p.gx - 1, p.gy - 1) ?? L.roomAt(p.gx - 1, p.gy) ?? L.roomAt(p.gx, p.gy - 1);
      const z = near && near.type !== 'schleuse' ? Math.max(0, room0(near.type)) : 3;
      place(this.artOffsets[`post:${z}`], `post:${z}`, p.gx * UNITS - T / 2, p.gy * UNITS - T / 2, (p.gx + p.gy) * UNITS);
    }
    for (const e of L.fenceEdges) {
      if (e.axis === 'y') place(this.artOffsets.zaunX, 'zaunX', e.gx * UNITS + T / 2, e.gy * UNITS - T / 2, wallDepth(e));
      else place(this.artOffsets.zaunY, 'zaunY', e.gx * UNITS - T / 2, e.gy * UNITS + T / 2, wallDepth(e));
    }
    for (const p of L.fencePosts) {
      place(this.artOffsets.zaunPost, 'zaunPost', p.gx * UNITS - T / 2, p.gy * UNITS - T / 2, (p.gx + p.gy) * UNITS);
    }
    for (const d of L.doors) {
      const key = d.axis === 'y' ? 'doorX0' : 'doorY0';
      const sprite =
        d.axis === 'y'
          ? place(this.artOffsets[key], key, d.gx * UNITS + T / 2, d.gy * UNITS - T / 2, wallDepth(d))
          : place(this.artOffsets[key], key, d.gx * UNITS - T / 2, d.gy * UNITS + T / 2, wallDepth(d));
      this.doorSprites.push({ door: d, sprite, open: false });
    }
    // Möbel
    for (const p of L.props) {
      const k = this.propKey(p.kind, p.rect, p.flip, p.variant);
      const art = this.artOffsets[k];
      place(art, k, p.rect.x0 * UNITS, p.rect.y0 * UNITS, propDepth(p));
    }

    this.crowd.setLayout(L);
    this.patrol.setLayout(L);
    this.setLimits();
  }

  /** Tür-Grafik setzen (zu/auf) und an die richtige Stelle rücken */
  private setDoor(d: { door: Door; sprite: Sprite; open: boolean }, open: boolean): void {
    d.open = open;
    const T = 4;
    const key = `door${d.door.axis === 'y' ? 'X' : 'Y'}${open ? 1 : 0}`;
    const art = this.artOffsets[key];
    const ux = d.door.axis === 'y' ? d.door.gx * UNITS + T / 2 : d.door.gx * UNITS - T / 2;
    const uy = d.door.axis === 'y' ? d.door.gy * UNITS - T / 2 : d.door.gy * UNITS + T / 2;
    d.sprite.texture = this.statics[key];
    d.sprite.position.set((ux - uy) * 2 - art.ox, ux + uy - art.oy);
  }

  /** Soll diese Tür jetzt offen sein? Nach Tagesphase – und solange jemand davor steht, bleibt sie auf. */
  private doorShouldBeOpen(d: Door, s: WorldState): boolean {
    if (s.riot) return true;
    const ph = s.phase;
    let byPhase = false;
    switch (d.kind) {
      case 'zelle': byPhase = ph !== 'einschluss' && ph !== 'nachtruhe'; break;
      case 'kantine': byPhase = ph === 'essen'; break;
      case 'duschen': byPhase = ph === 'duschen'; break;
      case 'hof': byPhase = ph === 'freizeit' && s.hof.sitz; break;
      case 'bibliothek': byPhase = (ph === 'freizeit' || ph === 'freizeitInnen') && s.bibliothek > 0; break;
      case 'tor': byPhase = this.fleet.vehicles.some((v) => v.state === 'halt'); break;
    }
    if (byPhase) return true;
    if (this.crowd.anyoneNear(d.cx, d.cy, 1.4)) return true;
    return this.patrol.guards.some((g) => Math.abs(g.x - d.cx) <= 1.4 && Math.abs(g.y - d.cy) <= 1.4);
  }

  private setLimits(): void {
    const b = this.layout.bounds;
    const a = gridToWorld(b.x0, b.y1);
    const c = gridToWorld(b.x1, b.y0);
    const top = gridToWorld(b.x0, b.y0);
    const bottom = gridToWorld(b.x1, b.y1);
    this.cam.setLimits({ x0: a.x - 160, x1: c.x + 160, y0: top.y - 120, y1: bottom.y + 120 });
  }

  /** Kamera auf die Mitte des Gebäudes (Weltpixel-Mitte aller vier Ecken des Grundrisses) */
  recenter(): void {
    const b = this.layout.bounds;
    const corners = [gridToWorld(b.x0, b.y0), gridToWorld(b.x1, b.y0), gridToWorld(b.x1, b.y1), gridToWorld(b.x0, b.y1)];
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    this.cam.centerOn((Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2);
  }

  // ---------- Zustand aus der Simulation ----------

  setState(s: WorldState): void {
    this.lastState = s;
    const cells = cellsForBeds(s.beds);
    const tables = tablesForLevel(s.kantineLevel);
    const showers = Math.min(MAX_SHOWERS, s.showerPlaces);
    const f = s.furnish;
    const gens = Math.min(MAX_GENERATORS, s.generators);
    const tanks = Math.min(MAX_TANKS, s.tanks);
    const condKey = Object.keys(s.condition).sort().map((k) => `${k}${s.condition[k]}`).join(',');
    const key = `${cells}|${tables}|${s.blocks}|${showers}|${f.bed}|${f.shelf}|${f.tv}|${gens}|${tanks}|${s.hof.sitz}${s.hof.basket}${s.hof.gym}|${s.bibliothek}|${condKey}`;
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.condition = s.condition;
      this.layout = buildLayout(cells, tables, { blocks: s.blocks, showers, furnish: f, generators: gens, tanks, hof: s.hof, bibliothek: s.bibliothek });
      this.rebuild();
    }
    // Beim Riot gibt es kein Essen, kein Duschen und keine Nachtruhe
    this.crowd.setSchedule({ meal: s.meal && !s.riot, night: s.night && !s.riot, shower: s.shower && !s.riot, riot: s.riot, phase: s.phase });
    // In der Freizeit gehen Wachen mit in den Hof (nur wenn er renoviert ist)
    this.patrol.setHofDuty(s.phase === 'freizeit' && s.hof.sitz && !s.riot);
    this.patrol.sync(Math.min(s.guards, World.MAX_GUARD_FIGURES));
    const gear = Math.max(0, Math.min(3, Math.floor(s.guardGear)));
    if (gear !== this.guardGear) {
      // Ausrüstung geändert: alle Wachen bekommen neue Figuren
      this.guardGear = gear;
      for (const v of this.guardViews) v.root.destroy({ children: true });
      this.guardViews = [];
    }
    this.crowd.sync(Math.min(s.prisoners, MAX_FIGURES), this.firstState);
    this.firstState = false;
    this.syncCooks(Math.min(s.cooks, MAX_COOK_FIGURES));
  }

  /** Köche stehen hinter der Essensausgabe und schauen zu den Tischen */
  private syncCooks(n: number): void {
    while (this.cookViews.length > n) this.cookViews.pop()!.root.destroy({ children: true });
    while (this.cookViews.length < n) {
      const i = this.cookViews.length;
      const v = this.makeView(randomAppearance(1000 + i * 7, 'koch'));
      const spot = this.layout.cookSpots[i];
      const w = gridToWorld(spot.x, spot.y);
      v.body.position.set(Math.round(w.x) - FIG_ANCHOR.x, Math.round(w.y) - FIG_ANCHOR.y);
      v.shadow.position.set(Math.round(w.x) - SHADOW.w / 2, Math.round(w.y) - SHADOW.h / 2 - 1);
      v.root.zIndex = (spot.x + spot.y) * UNITS + 0.5;
      this.cookViews.push(v);
    }
  }

  /** Lesbare Zahlen fürs Panel */
  get info() {
    return { cells: this.layout.cellCount, wings: this.layout.wings };
  }

  // ---------- Frame ----------

  private clockS = 0;

  tick(dt: number): void {
    this.clockS += dt;
    this.keyboardPan(dt);
    this.crowd.update(dt);
    this.patrol.update(dt);
    this.updateVehicles(dt);
    this.updateDoors(dt);
    this.updateViews();
    this.applyCamera();
  }

  /** Türen schalten (nicht jeden Frame: viermal pro Sekunde reicht) */
  private updateDoors(dt: number): void {
    this.doorClock += dt;
    if (this.doorClock < 0.25) return;
    this.doorClock = 0;
    const s = this.lastState;
    if (!s) return;
    for (const d of this.doorSprites) {
      const open = this.doorShouldBeOpen(d.door, s);
      if (open !== d.open) this.setDoor(d, open);
    }
  }

  /** Fahrzeuge: neue Ankünfte bringen ein Fahrzeug, das vorfährt und wieder wegfährt */
  private updateVehicles(dt: number): void {
    for (const passengers of this.crowd.takeVehicles()) this.fleet.spawn(vehicleKindFor(passengers));
    this.fleet.update(dt);
    for (const v of this.fleet.vehicles) {
      let sprite = this.vehicleViews.get(v.id);
      if (!sprite) {
        sprite = new Sprite(this.statics[this.vehicleKey(v)]);
        this.objectLayer.addChild(sprite);
        this.vehicleViews.set(v.id, sprite);
      }
      const art = this.artOffsets[this.vehicleKey(v)];
      sprite.position.set((v.x * UNITS - v.y * UNITS) * 2 - art.ox, v.x * UNITS + v.y * UNITS - art.oy);
      sprite.zIndex = propDepth({ rect: { x0: v.x, y0: v.y, x1: v.x + 2, y1: v.y + VEHICLE_LEN[v.kind] } });
    }
    for (const [id, sprite] of this.vehicleViews) {
      if (!this.fleet.vehicles.some((v) => v.id === id)) {
        sprite.destroy();
        this.vehicleViews.delete(id);
      }
    }
  }

  private vehicleKey(v: Vehicle): string {
    return this.propKey(v.kind, { x0: 0, y0: 0, x1: 2, y1: VEHICLE_LEN[v.kind] });
  }

  private updateViews(): void {
    const persons = this.crowd.persons;
    // überzählige Ansichten entfernen
    for (const [id, v] of this.views) {
      if (id >= persons.length) {
        v.root.destroy({ children: true });
        this.views.delete(id);
      }
    }
    for (const p of persons) {
      let v = this.views.get(p.id);
      if (!v) {
        v = this.createView(p);
        this.views.set(p.id, v);
      }
      if (p.delay > 0) {
        v.root.visible = false;
        continue;
      }
      v.root.visible = true;
      const w = gridToWorld(p.x, p.y);
      const px = Math.round(w.x);
      const py = Math.round(w.y) - Math.round(p.z); // oben im Hochbett: z Pixel über dem Boden
      v.body.position.set(px - FIG_ANCHOR.x, py - FIG_ANCHOR.y);
      v.shadow.position.set(px - SHADOW.w / 2, py - SHADOW.h / 2 - 1);
      const rows = v.frames;
      const row = DIRS.indexOf(p.dir);
      const col = p.moving ? FRAME_COUNT.stand + (Math.floor(p.anim * 8) % FRAME_COUNT.walk) : Math.floor(p.anim / 0.9) % FRAME_COUNT.stand;
      v.body.texture = rows[row][col];
      v.root.zIndex = this.depthOf(p);
      // Stimmungs-Blasen: ein fester Teil der Figuren (je nach Hunger/Dreck), nicht beim Essen/Duschen
      const s = this.lastState;
      const angry = !!s && s.riot;
      const hungry = !angry && !!s && s.hunger >= HUNGER_BUBBLE_MIN && (p.id * 37) % 100 < s.hunger && p.loc.kind !== 'kantine' && p.dest?.kind !== 'kantine';
      const dirty = !hungry && !!s && s.dirt >= HUNGER_BUBBLE_MIN && (p.id * 53 + 17) % 100 < s.dirt && p.loc.kind !== 'dusche' && p.dest?.kind !== 'dusche';
      if ((angry || hungry || dirty) && !v.bubble) {
        v.bubble = new Sprite(this.bubbleTex);
        v.root.addChild(v.bubble);
      }
      if (v.bubble) {
        v.bubble.visible = angry || hungry || dirty;
        v.bubble.texture = angry ? this.angryTex : dirty ? this.dirtTex : this.bubbleTex;
        v.bubble.position.set(px - 2, py - 42 - BUBBLE.h);
      }
    }
    // Wachen: laufen ihre Runde
    const guards = this.patrol.guards;
    while (this.guardViews.length > guards.length) this.guardViews.pop()!.root.destroy({ children: true });
    for (let i = 0; i < guards.length; i++) {
      if (!this.guardViews[i]) this.guardViews[i] = this.makeView({ ...randomAppearance(2000 + i * 11, 'wache'), gear: this.guardGear });
      this.placeFigure(this.guardViews[i], guards[i]);
    }
    // Köche: nur atmen (blicken Richtung Tische)
    for (let i = 0; i < this.cookViews.length; i++) {
      const v = this.cookViews[i];
      v.body.texture = v.frames[DIRS.indexOf('SW')][Math.floor((this.clockS + i * 0.4) / 0.9) % FRAME_COUNT.stand];
    }
  }

  private placeFigure(v: PersonView, g: Guard): void {
    const w = gridToWorld(g.x, g.y);
    const px = Math.round(w.x);
    const py = Math.round(w.y);
    v.body.position.set(px - FIG_ANCHOR.x, py - FIG_ANCHOR.y);
    v.shadow.position.set(px - SHADOW.w / 2, py - SHADOW.h / 2 - 1);
    const col = g.moving ? FRAME_COUNT.stand + (Math.floor(g.anim * 8) % FRAME_COUNT.walk) : Math.floor(g.anim / 0.9) % FRAME_COUNT.stand;
    v.body.texture = v.frames[DIRS.indexOf(g.dir)][col];
    v.root.zIndex = (g.x + g.y) * UNITS + 0.5;
  }

  private appearanceOf(p: Person): Appearance {
    return randomAppearance(p.id, 'haeftling');
  }

  private createView(p: Person): PersonView {
    return this.makeView(this.appearanceOf(p));
  }

  private makeView(a: Appearance): PersonView {
    const root = new Container();
    const shadow = new Sprite(this.shadowTex);
    shadow.alpha = SHADOW.alpha;
    const frames = this.sheetFor(a);
    const body = new Sprite(frames[0][0]);
    root.addChild(shadow, body);
    this.objectLayer.addChild(root);
    return { root, body, shadow, frames };
  }

  /** Tiefe einer Figur (Einheiten wie bei Wänden). Auf einem Bett steht sie über dem Bett. */
  private depthOf(p: Person): number {
    const base = (p.x + p.y) * UNITS;
    const c = this.layout.cells[Math.min(p.cell, this.layout.cells.length - 1)];
    for (const b of c.beds) {
      const r = b.rect;
      if (p.z > 0.5 || (p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1)) {
        return Math.max(base, bunkDepth(r) + 1); // oben im Hochbett: über dem Möbel
      }
    }
    return base + 0.5;
  }

  // ---------- Ansicht & Kamera ----------

  private resize(): void {
    this.dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, this.host.clientWidth);
    const cssH = Math.max(1, this.host.clientHeight);
    // Leinwand in echten Bildschirmpixeln; CSS-Größe so, dass genau 1 Leinwandpixel = 1 Bildschirmpixel ist
    const w = Math.max(1, Math.round(cssW * this.dpr));
    const h = Math.max(1, Math.round(cssH * this.dpr));
    this.app.renderer.resize(w, h);
    const c = this.app.canvas;
    c.style.width = `${w / this.dpr}px`;
    c.style.height = `${h / this.dpr}px`;
    this.cam.setView(w, h);
    this.applyCamera();
  }

  private applyCamera(): void {
    const o = this.cam.offset();
    this.stage.scale.set(this.cam.zoom);
    this.stage.position.set(o.x, o.y);
  }

  zoomBy(step: number, ax?: number, ay?: number): void {
    this.cam.zoomTo(this.cam.zoom + step, ax, ay);
    this.applyCamera();
  }

  get zoom(): number {
    return this.cam.zoom;
  }

  // ---------- Eingabe ----------

  private bindInput(canvas: HTMLCanvasElement): void {
    let down: { x: number; y: number; id: number } | null = null;
    let dragged = false;
    let last = { x: 0, y: 0 };
    const dev = (e: PointerEvent | WheelEvent) => ({ x: (e.offsetX ?? 0) * this.dpr, y: (e.offsetY ?? 0) * this.dpr });

    canvas.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      canvas.setPointerCapture(e.pointerId);
      down = { ...dev(e), id: e.pointerId };
      last = down;
      dragged = false;
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = dev(e);
      if (down) {
        if (!dragged && Math.hypot(p.x - down.x, p.y - down.y) > 6 * this.dpr) dragged = true;
        if (dragged) {
          this.cam.panScreen(p.x - last.x, p.y - last.y);
          canvas.style.cursor = 'grabbing';
          this.hooks.onHover?.(null, 0, 0);
        }
        last = p;
      } else {
        this.setHover(this.roomAtScreen(p.x, p.y));
        this.hooks.onHover?.(this.hovered, e.offsetX, e.offsetY);
      }
    });
    const end = (e: PointerEvent) => {
      if (!down) return;
      const p = dev(e);
      if (!dragged && e.type === 'pointerup' && e.button === 0) this.hooks.onRoomClick(this.roomAtScreen(p.x, p.y));
      down = null;
      dragged = false;
      this.setHover(this.roomAtScreen(p.x, p.y));
      this.hooks.onHover?.(this.hovered, e.offsetX, e.offsetY);
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerleave', () => {
      if (down) return;
      this.setHover(null);
      this.hooks.onHover?.(null, 0, 0);
    });
    // Mausrad: eine Raste = eine Zoomstufe. Trackpads liefern viele kleine Werte → sammeln,
    // sonst rast der Zoom durch alle Stufen.
    let wheelAcc = 0;
    let wheelAt = 0;
    canvas.addEventListener(
      'wheel',
      (e) => {
        e.preventDefault();
        const unit = e.deltaMode === 1 ? 33 : 1; // Zeilen → Pixel
        wheelAcc += e.deltaY * unit;
        const now = performance.now();
        if (Math.abs(wheelAcc) < 60 || now - wheelAt < 120) return;
        const p = dev(e);
        this.zoomBy(wheelAcc < 0 ? 1 : -1, p.x, p.y);
        wheelAcc = 0;
        wheelAt = now;
      },
      { passive: false },
    );

    addEventListener('keydown', (e) => {
      if (!this.keysActive(e)) return;
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k)) {
        this.keys.add(k);
        e.preventDefault();
      } else if (k === '+' || k === '=') this.zoomBy(1);
      else if (k === '-') this.zoomBy(-1);
      else if (k === 'home' || k === '0') {
        this.recenter();
      }
    });
    addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    addEventListener('blur', () => this.keys.clear());
  }

  private keysActive(e: KeyboardEvent): boolean {
    const t = e.target as HTMLElement | null;
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT')) return false;
    return !document.querySelector('dialog[open]');
  }

  private keyboardPan(dt: number): void {
    if (this.keys.size === 0) return;
    const v = (700 * dt) / this.cam.zoom; // Weltpixel pro Frame
    const k = this.keys;
    const dx = (k.has('arrowright') || k.has('d') ? 1 : 0) - (k.has('arrowleft') || k.has('a') ? 1 : 0);
    const dy = (k.has('arrowdown') || k.has('s') ? 1 : 0) - (k.has('arrowup') || k.has('w') ? 1 : 0);
    if (dx || dy) this.cam.panWorld(dx * v, dy * v);
  }

  /** Welcher Raum liegt unter dem Zeiger? (Bildschirmpixel → Kachel; ohne Fluren) */
  private roomAtScreen(sx: number, sy: number): Room | null {
    const w = this.cam.screenToWorld(sx, sy);
    // Wände haben Höhe: Zeiger auf einer Wand zählt zur Kachel dahinter → ein paar Pixel nach unten schätzen
    const g = worldToGrid(w.x, w.y + 8);
    const room = this.layout.roomAt(g.gx, g.gy);
    return room && (room.upgrade || room.staff) ? room : null;
  }

  private setHover(room: Room | null): void {
    if (room?.id === this.hovered?.id) return;
    this.paintFloor(this.hovered, false);
    this.hovered = room;
    this.paintFloor(room, true);
    this.app.canvas.style.cursor = room ? 'pointer' : 'grab';
  }

  private paintFloor(room: Room | null, hover: boolean): void {
    if (!room) return;
    for (const f of this.floorSprites.get(room.id) ?? []) {
      f.sprite.texture = this.statics[`floor:${f.kind}:${f.variant}:${hover ? 1 : 0}:${f.z}`];
    }
  }

  // ---------- Hilfen für Tests/Screenshots ----------

  /** Nur für die Entwicklung (window.__world im Dev-Modus) */
  debug() {
    return { cam: this.cam, crowd: this.crowd, layout: this.layout, state: this.lastState };
  }
}
