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
import { FLOOR_KINDS, FLOOR_VARIANTS, floorTile, post, prop, wallAlongX, wallAlongY, type Art, type FloorKind } from './blocks';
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
}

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
  private floorSprites = new Map<string, { sprite: Sprite; kind: FloorKind; variant: number }[]>();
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
        items[`floor:${kind}:${v}:0`] = floorTile(kind, v, false);
        items[`floor:${kind}:${v}:1`] = floorTile(kind, v, true);
      }
    }
    this.artOffsets.wallX = wallAlongX();
    this.artOffsets.wallY = wallAlongY();
    this.artOffsets.post = post();
    items.wallX = this.artOffsets.wallX.grid;
    items.wallY = this.artOffsets.wallY.grid;
    items.post = this.artOffsets.post.grid;
    // Möbel: alle Sorten stehen schon im Layout mit einem Zellenpaar (Nord- und Südzelle sind gespiegelt)
    const allProps = ALL_FURNISH.flatMap((furnish) =>
      buildLayout(2, MAX_TABLES, { showers: MAX_SHOWERS, furnish, generators: MAX_GENERATORS, tanks: MAX_TANKS }).props,
    );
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
    this.groundLayer.removeChildren().forEach((c) => c.destroy());
    this.floorSprites.clear();
    const L = this.layout;

    // Boden: Räume + ein Streifen Gelände drumherum (und die Zufahrt zum Tor)
    const ring = 4;
    const x0 = Math.min(L.bounds.x0, -16) - ring;
    const x1 = L.bounds.x1 + ring;
    const y0 = L.bounds.y0 - ring;
    const y1 = L.bounds.y1 + ring;
    for (let gy = y0; gy < y1; gy++) {
      for (let gx = x0; gx < x1; gx++) {
        const room = L.roomAt(gx, gy);
        const kind: FloorKind = room ? room.type : 'draussen';
        // Gelände nur in Rahmen-Nähe der Gebäude zeichnen, Zufahrt immer
        if (!room && !nearBuilding(L, gx, gy, ring) && !(gy >= -1 && gy < 3 && gx < 0)) continue;
        const variant = ((gx * 7 + gy * 13) & 0x7fffffff) % FLOOR_VARIANTS;
        const sprite = new Sprite(this.statics[`floor:${kind}:${variant}:0`]);
        const p = gridToWorld(gx, gy);
        sprite.position.set(p.x - TILE_W / 2, p.y);
        this.groundLayer.addChild(sprite);
        const id = room?.id ?? 'draussen';
        if (!this.floorSprites.has(id)) this.floorSprites.set(id, []);
        this.floorSprites.get(id)!.push({ sprite, kind, variant });
      }
    }

    // Wände und Pfosten
    const place = (art: Art, key: string, ux: number, uy: number, depth: number) => {
      const s = new Sprite(this.statics[key]);
      s.position.set((ux - uy) * 2 - art.ox, ux + uy - art.oy);
      s.zIndex = depth;
      this.objectLayer.addChild(s);
      this.staticSprites.push(s);
    };
    const T = 4;
    for (const e of L.wallEdges) {
      if (e.axis === 'y') {
        place(this.artOffsets.wallX, 'wallX', e.gx * UNITS + T / 2, e.gy * UNITS - T / 2, wallDepth(e));
      } else {
        place(this.artOffsets.wallY, 'wallY', e.gx * UNITS - T / 2, e.gy * UNITS + T / 2, wallDepth(e));
      }
    }
    for (const p of L.posts) {
      place(this.artOffsets.post, 'post', p.gx * UNITS - T / 2, p.gy * UNITS - T / 2, (p.gx + p.gy) * UNITS);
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
    const key = `${cells}|${tables}|${s.blocks}|${showers}|${f.bed}|${f.shelf}|${f.tv}|${gens}|${tanks}`;
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.layout = buildLayout(cells, tables, { blocks: s.blocks, showers, furnish: f, generators: gens, tanks });
      this.rebuild();
    }
    // Beim Riot gibt es kein Essen, kein Duschen und keine Nachtruhe
    this.crowd.setSchedule({ meal: s.meal && !s.riot, night: s.night && !s.riot, shower: s.shower && !s.riot, riot: s.riot });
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
    this.updateViews();
    this.applyCamera();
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
      f.sprite.texture = this.statics[`floor:${f.kind}:${f.variant}:${hover ? 1 : 0}`];
    }
  }

  // ---------- Hilfen für Tests/Screenshots ----------

  /** Nur für die Entwicklung (window.__world im Dev-Modus) */
  debug() {
    return { cam: this.cam, crowd: this.crowd, layout: this.layout, state: this.lastState };
  }
}

/** Liegt (gx, gy) höchstens `ring` Kacheln neben einem Raum? */
function nearBuilding(L: Layout, gx: number, gy: number, ring: number): boolean {
  for (let dy = -ring; dy <= ring; dy++) {
    for (let dx = -ring; dx <= ring; dx++) {
      if (L.roomAt(gx + dx, gy + dy)) return true;
    }
  }
  return false;
}

