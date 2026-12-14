import { describe, expect, it } from 'vitest';
import { BALANCE } from '../game/balance';
import { FLOOR_KINDS, FLOOR_VARIANTS, MAT, floorTile, post, prop, propBoxes, wallAlongX, wallAlongY, WALL_H, WALL_T, type FloorKind } from './blocks';
import { Camera, defaultZoom } from './camera';
import { ARRIVAL_LEAD, Crowd, MAX_WALK_IN, Patrol, WALK_SPEED } from './crowd';
import { DIRS, gridToWorld, worldToGrid } from './iso';
import {
  FIG_H,
  FIG_W,
  FRAME_COUNT,
  SKIN_COUNT,
  BUBBLE,
  appearanceKey,
  drawFigure,
  drawAngryBubble,
  drawDirtBubble,
  drawHungerBubble,
  drawShadow,
  randomAppearance,
  type Appearance,
  type Role,
} from './figures';
import {
  BEDS_PER_CELL,
  BUNK_LIFT,
  GATE_X,
  ALL_FURNISH,
  MAX_SHOWERS,
  MAX_TABLES,
  PAIRS_PER_WING,
  SEATS_PER_TABLE,
  SPAWN,
  buildLayout,
  cellsForBeds,
  edgeKey,
  propDepth,
  tablesForLevel,
  wallDepth,
  type Furnish,
  type Layout,
} from './layout';

const FULL: Furnish = { bed: 2, shelf: true, tv: true };
import { C, PALETTE, ROLE_COLORS, paletteIndex } from './palette';
import { PixelGrid } from './pixels';

const ORANGE = C.haeftling;
const BLUE = C.wache;

describe('Palette', () => {
  it('hat genau 64 Farben, alle im Format #rrggbb', () => {
    expect(PALETTE).toHaveLength(64);
    for (const c of PALETTE) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });
  it('kennt die Rollen- und Betonfarben des Styleguides', () => {
    for (const c of Object.values(C)) expect(() => paletteIndex(c)).not.toThrow();
  });
  it('weist Farben außerhalb der Palette ab', () => {
    const g = new PixelGrid(2, 2);
    expect(() => g.set(0, 0, '#123456')).toThrow();
  });
});

describe('Isometrie', () => {
  it('rechnet Gitter ↔ Weltpixel hin und zurück (Kachel 64×32)', () => {
    expect(gridToWorld(1, 0)).toEqual({ x: 32, y: 16 });
    expect(gridToWorld(0, 1)).toEqual({ x: -32, y: 16 });
    const g = worldToGrid(gridToWorld(3.25, -2.5).x, gridToWorld(3.25, -2.5).y);
    expect(g.gx).toBeCloseTo(3.25);
    expect(g.gy).toBeCloseTo(-2.5);
  });
});

describe('Männchen-Generator', () => {
  const roles: Role[] = ['haeftling', 'wache', 'koch'];
  const sample = (role: Role): Appearance => ({ role, skin: 1, hairStyle: 'kurz', hair: 1 });

  function allFrames(a: Appearance) {
    const out: { dir: string; anim: string; f: number; g: PixelGrid }[] = [];
    for (const dir of DIRS) {
      for (const anim of ['stand', 'walk'] as const) {
        for (let f = 0; f < FRAME_COUNT[anim]; f++) out.push({ dir, anim, f, g: drawFigure(a, dir, anim, f) });
      }
    }
    return out;
  }

  it('zeichnet nur Palettenfarben (kein reines Schwarz) – für alle Rollen, Frisuren, Hauttöne', () => {
    for (const role of roles) {
      for (let skin = 0; skin < SKIN_COUNT; skin++) {
        for (const hairStyle of ['kahl', 'kurz', 'lang', 'stacheln'] as const) {
          for (const { g } of allFrames({ role, skin, hairStyle, hair: 3 })) {
            for (const c of g.usedColors()) {
              expect(PALETTE).toContain(c);
              expect(c).not.toBe('#000000');
            }
          }
        }
      }
    }
  });

  it('Rollenfarben sind exklusiv: Orange nur beim Häftling, Blau nur bei der Wache', () => {
    const used = (role: Role) => new Set(allFrames(sample(role)).flatMap(({ g }) => [...g.usedColors()]));
    expect(used('haeftling').has(ORANGE)).toBe(true);
    expect(used('haeftling').has(BLUE)).toBe(false);
    expect(used('wache').has(BLUE)).toBe(true);
    expect(used('wache').has(ORANGE)).toBe(false);
    expect(used('koch').has(ORANGE)).toBe(false);
    expect(used('koch').has(BLUE)).toBe(false);
    expect(used('koch').has('#ffffff')).toBe(true);
  });

  it('Schutzausrüstung: jede Stufe sieht anders aus, bleibt in der Palette und im Maß', () => {
    const keys = new Set<string>();
    for (const gear of [0, 1, 2, 3]) {
      const a = { ...sample('wache'), gear };
      keys.add(allFrames(a).map(({ g }) => g.data.join()).join('|'));
      for (const { g } of allFrames(a)) {
        for (const c of g.usedColors()) {
          expect(PALETTE).toContain(c);
          expect(c).not.toBe(ORANGE);
        }
        expect(g.w).toBe(24);
      }
    }
    expect(keys.size).toBe(4);
    // Ausrüstung gibt es nur bei Wachen
    const h0 = drawFigure(sample('haeftling'), 'SE', 'stand', 0).data.join();
    const h3 = drawFigure({ ...sample('haeftling'), gear: 3 }, 'SE', 'stand', 0).data.join();
    expect(h3).toBe(h0);
    expect(appearanceKey({ ...sample('wache'), gear: 2 })).not.toBe(appearanceKey(sample('wache')));
  });

  it('Figur ist ca. 20 × 40 px (Kochmütze ragt darüber hinaus), Standpunkt liegt im Sprite', () => {
    const box = (g: PixelGrid) => {
      let x0 = g.w, x1 = -1, y0 = g.h, y1 = -1;
      for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) if (g.get(x, y)) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      return { w: x1 - x0 + 1, h: y1 - y0 + 1 };
    };
    for (const role of ['haeftling', 'wache'] as Role[]) {
      for (const { g } of allFrames(sample(role))) {
        const b = box(g);
        expect(b.w).toBeLessThanOrEqual(22); // 20 + je 1 px Outline
        expect(b.h).toBeGreaterThanOrEqual(40);
        expect(b.h).toBeLessThanOrEqual(46); // 40 + Outline + Mütze/Stacheln
      }
    }
    const cook = box(drawFigure(sample('koch'), 'SE', 'stand', 0));
    const prisoner = box(drawFigure(sample('haeftling'), 'SE', 'stand', 0));
    expect(cook.h).toBeGreaterThan(prisoner.h + 5); // hohe Kochmütze = Silhouette
    expect(FIG_W).toBe(24);
    expect(FIG_H).toBeGreaterThan(cook.h);
  });

  it('erzeugt jede Richtung einzeln: links-unten ist nicht das Spiegelbild von rechts-unten', () => {
    const a = sample('haeftling');
    const se = drawFigure(a, 'SE', 'stand', 0);
    const sw = drawFigure(a, 'SW', 'stand', 0);
    let sameAsMirror = true;
    for (let y = 0; y < se.h; y++) for (let x = 0; x < se.w; x++) if (se.get(x, y) !== sw.get(se.w - 1 - x, y)) sameAsMirror = false;
    expect(sameAsMirror).toBe(false);
  });

  it('Licht kommt in jeder Richtung von links: linke Rumpfkante heller als rechte', () => {
    const lum = (hex: string) => parseInt(hex.slice(1, 3), 16) + parseInt(hex.slice(3, 5), 16) + parseInt(hex.slice(5, 7), 16);
    for (const dir of DIRS) {
      const g = drawFigure(sample('wache'), dir, 'stand', 0);
      const y = 30 + 6; // Mitte des Rumpfs
      const left = g.colorAt(6, y)!;
      const right = g.colorAt(17, y)!;
      expect(lum(left)).toBeGreaterThan(lum(right));
    }
  });

  it('Gehen hat 4, Stehen 2 Frames, und die Frames unterscheiden sich', () => {
    expect(FRAME_COUNT).toEqual({ stand: 2, walk: 4 });
    const a = sample('haeftling');
    const walk = [0, 1, 2, 3].map((f) => drawFigure(a, 'SE', 'walk', f).data.join());
    expect(new Set(walk).size).toBe(4);
    const stand = [0, 1].map((f) => drawFigure(a, 'SE', 'stand', f).data.join());
    expect(new Set(stand).size).toBe(2);
  });

  it('Zufallserscheinung ist reproduzierbar (gleicher Häftling, gleiches Aussehen)', () => {
    expect(randomAppearance(17, 'haeftling')).toEqual(randomAppearance(17, 'haeftling'));
    const set = new Set(Array.from({ length: 40 }, (_, i) => JSON.stringify(randomAppearance(i, 'haeftling'))));
    expect(set.size).toBeGreaterThan(15);
  });

  it('Schlagschatten: flache Ellipse, 20 × 8 px', () => {
    const s = drawShadow();
    expect([s.w, s.h]).toEqual([20, 8]);
    expect([...s.usedColors()]).toEqual([C.b0]);
  });
});

describe('Bausteine (Boden, Wände, Möbel)', () => {
  const kinds: FloorKind[] = FLOOR_KINDS;
  const luminance = (hex: string) => 0.299 * parseInt(hex.slice(1, 3), 16) + 0.587 * parseInt(hex.slice(3, 5), 16) + 0.114 * parseInt(hex.slice(5, 7), 16);

  const everything = () => {
    const grids: { name: string; g: PixelGrid }[] = [];
    for (const k of kinds) for (let v = 0; v < FLOOR_VARIANTS; v++) for (const h of [false, true]) grids.push({ name: `boden ${k}`, g: floorTile(k, v, h) });
    grids.push({ name: 'wand x', g: wallAlongX().grid }, { name: 'wand y', g: wallAlongY().grid }, { name: 'pfosten', g: post().grid });
    for (const furnish of ALL_FURNISH) {
      for (const p of buildLayout(2, MAX_TABLES, { showers: MAX_SHOWERS, furnish }).props) {
        grids.push({ name: `möbel ${p.kind} v${p.variant ?? 0}`, g: prop(p.kind, p.rect, p.flip, p.variant).grid });
      }
    }
    return grids;
  };

  it('nutzen nur Palettenfarben und keine Rollenfarben', () => {
    for (const { name, g } of everything()) {
      for (const c of g.usedColors()) {
        expect(PALETTE, name).toContain(c);
        expect(ROLE_COLORS as readonly string[], `${name}: ${c}`).not.toContain(c);
      }
    }
  });

  it('Bodenkacheln 64×32 schließen nahtlos aneinander (keine Lücken im Raster)', () => {
    const t = floorTile('flur', 0);
    expect([t.w, t.h]).toEqual([64, 32]);
    expect(t.get(31, 0)).not.toBe(0); // obere Spitze: 2 px breit
    expect(t.get(32, 0)).not.toBe(0);
    expect(t.get(30, 0)).toBe(0);
    expect(t.get(0, 0)).toBe(0); // Ecken sind leer
    // 5×5 Kacheln nebeneinander gelegt: der Innenbereich muss lückenlos gefüllt sein
    const area = new PixelGrid(64 * 6, 32 * 6);
    for (let gy = 0; gy < 5; gy++) {
      for (let gx = 0; gx < 5; gx++) area.blit(t, 192 + (gx - gy) * 32 - 32, (gx + gy) * 16);
    }
    // das Feld 5×5 ergibt eine große Raute (Spitze bei x=192, y=0); ein Rechteck in ihrer Mitte muss voll sein
    for (let y = 48; y < 112; y++) {
      for (let x = 160; x < 224; x++) expect(area.get(x, y), `Lücke bei ${x},${y}`).not.toBe(0);
    }
  });

  it('große Flächen: Böden und Wandseiten nur aus den dunklen/mittleren Tönen (≤ #7f708a)', () => {
    const limit = luminance(C.b3);
    for (const k of ['draussen', 'flur', 'zelle'] as FloorKind[]) {
      const t = floorTile(k, 0);
      const count = new Map<string, number>();
      for (const v of t.data) if (v) count.set(PALETTE[v - 1], (count.get(PALETTE[v - 1]) ?? 0) + 1);
      const [main] = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
      expect(luminance(main)).toBeLessThanOrEqual(limit);
    }
    const wall = wallAlongX().grid;
    expect(wall.usedColors().has(C.b3)).toBe(true); // linke Wandseite
    expect(wall.usedColors().has(C.b2)).toBe(true); // rechte Wandseite
  });

  it('keine weißen Wände', () => {
    expect(wallAlongX().grid.usedColors().has('#ffffff')).toBe(false);
    expect(wallAlongY().grid.usedColors().has('#ffffff')).toBe(false);
    expect(post().grid.usedColors().has('#ffffff')).toBe(false);
  });

  it('Wand ist 20 px hoch (Cutaway) und 8 px dick', () => {
    expect(WALL_H).toBe(20);
    const p = post();
    // Pfosten: 4×4 Einheiten → 16 px breit im Bild; Höhe = 20 + 8 (Grundraute) + Rand/Outline
    expect(p.grid.h).toBe(WALL_H + 8 + 2);
    expect(p.grid.w).toBe(16 + 2);
    const w = wallAlongX();
    // dünne Seite 4 Einheiten = 8 px: so weit liegt der Ursprung vom linken Rand weg (nur Rand 1 + 0)
    expect(w.ox).toBe(1 + 4 * 2);
  });
});

describe('Layout', () => {
  const sizes = [1, 2, 3, 4, 11, 12, 13, 24, 25, 61];

  it('rechnet Betten in Zellen um (2 Betten pro Zelle, mindestens 1 Zelle)', () => {
    expect(BEDS_PER_CELL).toBe(2);
    expect(cellsForBeds(4)).toBe(2);
    expect(cellsForBeds(5)).toBe(3);
    expect(cellsForBeds(0)).toBe(1);
  });

  it('wächst nur nach hinten: bestehende Zellen ändern nie ihren Platz', () => {
    for (let n = 1; n < 40; n++) {
      const a = buildLayout(n);
      const b = buildLayout(n + 1);
      expect(b.cells.slice(0, n)).toEqual(a.cells);
    }
  });

  it('baut Zellengänge: je 6 Zellenpaare (12 Zellen = ein Block) pro Gang', () => {
    expect(PAIRS_PER_WING * 2 * BEDS_PER_CELL).toBe(BALANCE.bettenProBlock);
    expect(buildLayout(12).wings).toBe(1);
    expect(buildLayout(13).wings).toBe(2);
    expect(buildLayout(2 * PAIRS_PER_WING * 3 + 1).wings).toBe(4);
    // ein gekaufter Block steht schon da, auch ohne Zellen – mit Gang und Duschen
    const L = buildLayout(4, 1, { blocks: 2 });
    expect(L.wings).toBe(2);
    expect(L.rooms.filter((r) => r.type === 'duschen')).toHaveLength(2);
  });

  it('Zellen-Ausstattung: jede Kombination ist in jeder Zelle sichtbar, nichts verschiebt sich', () => {
    const sig = (furnish: Furnish) =>
      buildLayout(6, 1, { furnish })
        .props.filter((p) => p.room === 'zelle-0')
        .map((p) => `${p.kind}:${p.variant ?? 0}`)
        .sort()
        .join(',');
    const seen = new Set<string>();
    for (const f of ALL_FURNISH) seen.add(sig(f));
    expect(seen.size).toBe(ALL_FURNISH.length);
    expect(buildLayout(6, 1, { furnish: FULL }).cells).toEqual(buildLayout(6, 1).cells);
    // das Regal steht in jeder Zelle, nicht auf einem Lauf-/Schlafpunkt
    const L = buildLayout(6, 1, { furnish: FULL });
    for (const c of L.cells) {
      const r = L.props.find((p) => p.kind === 'regal' && p.room === `zelle-${c.index}`)!;
      expect(r).toBeDefined();
      for (const pt of [c.hub, c.free, ...c.beds]) {
        const inside = pt.x > r.rect.x0 && pt.x < r.rect.x1 && pt.y > r.rect.y0 && pt.y < r.rect.y1;
        expect(inside).toBe(false);
      }
    }
  });

  it('Duschen: jeder Block hat einen Duschraum am Gangende, die Duschen stehen darin', () => {
    for (let n = 1; n <= MAX_SHOWERS; n++) {
      const L = buildLayout(40, 1, { showers: n });
      expect(L.showers).toHaveLength(L.wings);
      for (let w = 0; w < L.wings; w++) {
        expect(L.showers[w]).toHaveLength(n);
        for (const sp of L.showers[w]) expect(L.roomAt(sp.x, sp.y)?.id).toBe(`duschen-${w}`);
      }
    }
  });

  /** Kann man von draußen (Spawn) in jede Zelle laufen, ohne durch Wände zu gehen? */
  function reachable(L: Layout): Set<string> {
    const walls = new Set(L.wallEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)));
    const inside = (gx: number, gy: number) => !!L.roomAt(gx, gy);
    const start = [Math.floor(SPAWN.x), 1];
    const seen = new Set<string>([start.join()]);
    const queue = [start];
    // Spielfeld: Räume + ein Streifen Gelände draußen
    const ok = (gx: number, gy: number) => inside(gx, gy) || (gx >= -20 && gx <= 0 && gy >= -1 && gy <= 3);
    while (queue.length) {
      const [gx, gy] = queue.shift()!;
      const moves: [number, number, boolean][] = [
        [gx + 1, gy, walls.has(edgeKey(gx + 1, gy, 'x'))],
        [gx - 1, gy, walls.has(edgeKey(gx, gy, 'x'))],
        [gx, gy + 1, walls.has(edgeKey(gx, gy + 1, 'y'))],
        [gx, gy - 1, walls.has(edgeKey(gx, gy, 'y'))],
      ];
      for (const [nx, ny, wall] of moves) {
        if (wall || !ok(nx, ny) || seen.has(`${nx},${ny}`)) continue;
        seen.add(`${nx},${ny}`);
        queue.push([nx, ny]);
      }
    }
    return seen;
  }

  it('jede Zelle ist vom Tor aus erreichbar, Verwaltung nur über die Aufnahme', () => {
    for (const n of sizes) {
      const L = buildLayout(n);
      const seen = reachable(L);
      for (const c of L.cells) {
        expect(seen.has(`${Math.floor(c.free.x)},${Math.floor(c.free.y)}`), `Zelle ${c.index} bei ${n} Zellen`).toBe(true);
        for (const b of c.beds) expect(seen.has(`${Math.floor(b.x)},${Math.floor(b.y)}`)).toBe(true);
      }
      expect(seen.has('-5,-3')).toBe(true); // Verwaltung
      expect(seen.has('-10,-11')).toBe(true); // Kantine, hinterste Ecke
      expect(seen.has('-7,6')).toBe(true); // Wachraum
      for (let w = 0; w < L.wings; w++) for (const sp of L.showers[w]) expect(seen.has(`${Math.floor(sp.x)},${Math.floor(sp.y)}`)).toBe(true);
    }
  });

  it('Kantine: jeder Ausbau bringt einen sichtbaren Tisch (bis der Raum voll ist), Plätze liegen in der Kantine', () => {
    expect(tablesForLevel(0)).toBe(1);
    expect(tablesForLevel(1)).toBe(2);
    expect(tablesForLevel(99)).toBe(MAX_TABLES);
    for (let t = 1; t <= MAX_TABLES; t++) {
      const L = buildLayout(4, t);
      expect(L.props.filter((p) => p.kind === 'tisch' && p.room === 'kantine')).toHaveLength(t);
      expect(L.seats).toHaveLength(t * SEATS_PER_TABLE);
      for (const s of L.seats) expect(L.roomAt(s.x, s.y)?.type).toBe('kantine');
      for (const s of L.cookSpots) expect(L.roomAt(s.x, s.y)?.type).toBe('kantine');
      // Sitzplätze liegen nicht auf einem Tisch
      for (const s of L.seats) {
        for (const p of L.props.filter((p) => p.kind === 'tisch')) {
          const on = s.x > p.rect.x0 && s.x < p.rect.x1 && s.y > p.rect.y0 && s.y < p.rect.y1;
          expect(on).toBe(false);
        }
      }
    }
    // Neue Tische verschieben nichts: die Zellen bleiben, wo sie sind
    expect(buildLayout(10, 5).cells).toEqual(buildLayout(10, 1).cells);
  });

  it('das Tor ist offen, die übrige Westwand der Aufnahme nicht', () => {
    const L = buildLayout(2);
    const wall = (gy: number) => L.wallEdges.some((e) => e.axis === 'x' && e.gx === GATE_X && e.gy === gy);
    expect(wall(0)).toBe(false);
    expect(wall(1)).toBe(false);
    expect(wall(-1)).toBe(true);
    expect(wall(2)).toBe(true);
  });

  it('Räume überlappen nicht, jede Zelle hat ein Upgrade (Zellen bauen)', () => {
    const L = buildLayout(30);
    const owner = new Map<string, string>();
    for (const r of L.rooms) {
      for (const q of r.rects) {
        for (let gy = q.y0; gy < q.y1; gy++) {
          for (let gx = q.x0; gx < q.x1; gx++) {
            const k = `${gx},${gy}`;
            expect(owner.has(k), `${k} gehört ${owner.get(k)} und ${r.id}`).toBe(false);
            owner.set(k, r.id);
          }
        }
      }
    }
    for (const r of L.rooms.filter((r) => r.type === 'zelle')) expect(r.upgrade).toBe('zellen');
    expect(L.rooms.find((r) => r.id === 'aufnahme')!.upgrade).toBe('aufnahme');
    expect(L.rooms.find((r) => r.id === 'verwaltung')!.upgrade).toBe('vertrag');
    expect(L.rooms.find((r) => r.id === 'flur')!.upgrade).toBeUndefined();
  });

  it('kein Möbelstück ragt in eine Wand (auch nicht in Türöffnungen)', () => {
    for (const n of [2, 13, 30]) {
      const L = buildLayout(n, MAX_TABLES, { showers: MAX_SHOWERS, furnish: FULL });
      // Wände als Rechtecke in Einheiten (1 Kachel = 16), Pfosten inklusive
      const t = WALL_T / 2;
      const walls = L.wallEdges.map((e) =>
        e.axis === 'y'
          ? { x0: e.gx * 16 - t, x1: e.gx * 16 + 16 + t, y0: e.gy * 16 - t, y1: e.gy * 16 + t }
          : { x0: e.gx * 16 - t, x1: e.gx * 16 + t, y0: e.gy * 16 - t, y1: e.gy * 16 + 16 + t },
      );
      // Türen: die offenen Kanten blockieren zwar keine Wand, ein Möbelstück davor wäre aber im Weg
      for (const p of L.props) {
        for (const b of propBoxes(p.kind, p.rect, p.flip, p.variant)) {
          const r = { x0: p.rect.x0 * 16 + b.x0, x1: p.rect.x0 * 16 + b.x1, y0: p.rect.y0 * 16 + b.y0, y1: p.rect.y0 * 16 + b.y1 };
          for (const w of walls) {
            const overlap = r.x0 < w.x1 && r.x1 > w.x0 && r.y0 < w.y1 && r.y1 > w.y0;
            expect(overlap, `${p.kind} in ${p.room} berührt Wand ${JSON.stringify(w)}`).toBe(false);
          }
        }
      }
    }
  });

  it('Möbel stehen nicht in Türen (Verwaltung ↔ Aufnahme, Zellentüren)', () => {
    const L = buildLayout(6);
    const doors = [
      { x0: -5, x1: -3, y0: -1.2, y1: -0.8 }, // Verwaltung ↔ Aufnahme
      ...L.cells.map((c) => ({ x0: c.col, x1: c.col + 1, y0: c.laneY - 1.2, y1: c.laneY + 1.2 })),
    ];
    for (const p of L.props) {
      for (const d of doors) {
        const o = p.rect.x0 < d.x1 && p.rect.x1 > d.x0 && p.rect.y0 < d.y1 && p.rect.y1 > d.y0;
        // Zellentür-Streifen reicht bis in die Zelle: dort darf nur die freie Kachel liegen (kein Möbel)
        expect(o && p.kind !== 'hochbett' && p.kind !== 'klo' ? `${p.kind}@${p.room}` : 'ok').toBe('ok');
      }
    }
  });

  it('Möbel liegen auf dem 1/16-Raster (pixelgenau)', () => {
    for (const p of buildLayout(6, MAX_TABLES).props) {
      for (const v of [p.rect.x0, p.rect.y0, p.rect.x1, p.rect.y1]) expect(Math.abs((v * 16) % 1)).toBe(0);
    }
  });
});

describe('Crowd (Gewusel)', () => {
  /** Wird ein Schritt von (x0,y0) nach (x1,y1) durch eine Wand blockiert? */
  function crosses(L: Layout, x0: number, y0: number, x1: number, y1: number): boolean {
    const walls = new Set(L.wallEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)));
    const row = (y: number) => Math.floor(y - 1e-6);
    const col = (x: number) => Math.floor(x - 1e-6);
    if (Math.floor(x0) !== Math.floor(x1)) {
      const gx = Math.max(Math.floor(x0), Math.floor(x1));
      if (walls.has(edgeKey(gx, row(y0), 'x')) && walls.has(edgeKey(gx, row(y0) + 1, 'x'))) return true;
      if (walls.has(edgeKey(gx, row(y0), 'x')) && y0 % 1 !== 0) return true;
    }
    if (Math.floor(y0) !== Math.floor(y1)) {
      const gy = Math.max(Math.floor(y0), Math.floor(y1));
      if (walls.has(edgeKey(col(x0), gy, 'y')) && x0 % 1 !== 0) return true;
    }
    return false;
  }

  it('Schlafplätze, Mittelgang und Tür halten Abstand zu den Zellenwänden', () => {
    const L = buildLayout(24);
    for (const c of L.cells) {
      for (const pt of [c.beds[0], c.beds[1], c.hub, c.free]) {
        expect(pt.x - c.rect.x0, `Zelle ${c.index} links`).toBeGreaterThanOrEqual(0.5);
        expect(c.rect.x1 - pt.x, `Zelle ${c.index} rechts`).toBeGreaterThanOrEqual(0.5);
      }
    }
  });

  it('Möbel werden vor den Wänden dahinter (West/Nord) gezeichnet, nie darunter – auch das Hochbett mit seinen 2 Kacheln Länge', () => {
    const L = buildLayout(24);
    for (const p of L.props) {
      const r = p.rect;
      for (const e of L.wallEdges) {
        const west = e.axis === 'x' && e.gx === r.x0 && e.gy + 1 > r.y0 && e.gy < r.y1;
        const nord = e.axis === 'y' && e.gy === r.y0 && e.gx + 1 > r.x0 && e.gx < r.x1;
        if (west || nord) {
          expect(wallDepth(e), `${p.kind} in ${p.room} vor Wand ${e.axis}:${e.gx},${e.gy}`).toBeLessThan(propDepth(p));
        }
      }
    }
  });

  it('Möbel werden hinter den vorderen Wänden (Ost/Süd) gezeichnet, nie darüber', () => {
    const L = buildLayout(24);
    for (const p of L.props) {
      const r = p.rect;
      for (const e of L.wallEdges) {
        // Wand direkt an der Ostseite (Linie x = x1, läuft entlang y) bzw. Südseite (Linie y = y1, läuft entlang x)
        const ost = e.axis === 'x' && e.gx === r.x1 && e.gy + 1 > r.y0 && e.gy < r.y1;
        const sued = e.axis === 'y' && e.gy === r.y1 && e.gx + 1 > r.x0 && e.gx < r.x1;
        if (ost || sued) {
          expect(wallDepth(e), `${p.kind} in ${p.room} an Wand ${e.axis}:${e.gx},${e.gy}`).toBeGreaterThan(propDepth(p));
        }
      }
    }
  });

  it('Hochbett: unten steht man am Boden, oben genau auf der oberen Matratze', () => {
    const L = buildLayout(4);
    for (const c of L.cells) {
      expect(c.beds[0].z).toBe(0);
      expect(c.beds[1].z).toBe(BUNK_LIFT);
      expect(c.beds[0].rect).toEqual(c.beds[1].rect); // beide Schlafplätze gehören zu einem Möbel
      const boxes = propBoxes('hochbett', c.beds[0].rect, c.side === 's');
      const matratzen = boxes.filter((b) => b.mat === MAT.matratze).map((b) => b.z1);
      expect(Math.max(...matratzen)).toBe(BUNK_LIFT);
    }
  });

  it('Hochbett: oben/unten wechseln gleitet über die Leiter (Höhe nur zwischen 0 und BUNK_LIFT, kein Sprung)', () => {
    const L = buildLayout(2);
    const c = new Crowd(L);
    c.sync(2, true);
    const [unten, oben] = c.persons;
    expect(unten.z).toBe(0);
    expect(oben.z).toBe(BUNK_LIFT);
    // der obere läuft nach unten und wieder hoch: z ändert sich in kleinen Schritten
    oben.path = [{ x: L.cells[0].hub.x, y: L.cells[0].hub.y, z: 0 }];
    oben.dest = { kind: 'zelle', node: 2 };
    oben.wait = 0;
    let last = oben.z;
    let sawMiddle = false;
    for (let i = 0; i < 100 && oben.path.length > 0; i++) {
      c.update(0.05);
      expect(oben.z).toBeGreaterThanOrEqual(0);
      expect(oben.z).toBeLessThanOrEqual(BUNK_LIFT);
      expect(Math.abs(oben.z - last)).toBeLessThan(BUNK_LIFT / 2);
      if (oben.z > 1 && oben.z < BUNK_LIFT - 1) sawMiddle = true;
      last = oben.z;
    }
    expect(oben.z).toBe(0);
    expect(sawMiddle).toBe(true);
  });

  it('jede Möbelsorte (samt Spiegelung und Größe) kommt schon bei einem Zellenpaar vor – die Welt baut ihre Grafiken daraus', () => {
    const sorte = (p: { kind: string; flip?: boolean; rect: { x0: number; x1: number; y0: number; y1: number } }) =>
      `${p.kind}:${p.flip ? 'f' : ''}:${p.rect.x1 - p.rect.x0}x${p.rect.y1 - p.rect.y0}`;
    const klein = new Set(buildLayout(2).props.map(sorte));
    for (const n of [1, 2, 7, 30, 202]) {
      for (const p of buildLayout(n).props) expect(klein.has(sorte(p)), `${sorte(p)} bei ${n} Zellen`).toBe(true);
    }
  });

  it('Prüfhelfer: erkennt Wanddurchgang, lässt die Tür durch', () => {
    const L = buildLayout(2);
    // Nordzelle 0 (3 breit): Tür in der mittleren Spalte (Kachel x 1), Wand in Spalte 0 und 2
    expect(crosses(L, 0.5, -0.5, 0.5, 0.5)).toBe(true);
    expect(crosses(L, 2.5, -0.5, 2.5, 0.5)).toBe(true);
    expect(crosses(L, 1.5, -0.5, 1.5, 0.5)).toBe(false);
    // Zellenwand zwischen Zelle und Draußen
    expect(crosses(L, 0.5, -1.5, -0.5, -1.5)).toBe(true);
  });

  it('zeigt beim Laden alle Häftlinge schon an ihrem Bett, niemand läuft ein', () => {
    const L = buildLayout(2);
    const c = new Crowd(L);
    c.sync(4, true);
    expect(c.persons).toHaveLength(4);
    for (const p of c.persons) {
      expect(p.delay).toBe(0);
      expect(p.path).toHaveLength(0);
      expect(L.roomAt(p.x, p.y)?.type).toBe('zelle');
    }
    // Häftling 0 und 1 teilen sich Zelle 0, 2 und 3 Zelle 1
    expect(c.persons.map((p) => p.cell)).toEqual([0, 0, 1, 1]);
  });

  it('Neuzugang kommt am Tor an und läuft zu seinem Bett, ohne durch Wände zu gehen', () => {
    const L = buildLayout(26); // zwei Zellengänge
    const c = new Crowd(L);
    c.sync(24, true);
    c.sync(25); // ein Neuzugang für Zelle 12 (zweiter Gang)
    const p = c.persons[24];
    expect([p.x, p.y]).toEqual([SPAWN.x, SPAWN.y]);
    let t = 0;
    const bed = L.cells[12].beds[0];
    while (t < 120 && !(Math.abs(p.x - bed.x) < 1e-6 && Math.abs(p.y - bed.y) < 1e-6)) {
      const [x, y] = [p.x, p.y];
      c.update(0.05);
      t += 0.05;
      expect(crosses(L, x, y, p.x, p.y), `Schritt ${x},${y} → ${p.x},${p.y}`).toBe(false);
    }
    expect(t).toBeLessThan(120);
    // so lange wie die Strecke bei Schritttempo dauert (grob)
    const dist = Math.abs(bed.x - SPAWN.x) + Math.abs(bed.y - SPAWN.y);
    expect(t).toBeGreaterThanOrEqual(dist / WALK_SPEED - 0.5);
  });

  it('nach vielen Neuzugängen auf einmal (Offline-Zeit) laufen nur die letzten ein', () => {
    const L = buildLayout(30);
    const c = new Crowd(L);
    c.sync(2, true);
    c.sync(40);
    const walking = c.persons.filter((p) => p.path.length > 0);
    expect(walking).toHaveLength(MAX_WALK_IN);
    expect(c.persons.slice(2, 40 - MAX_WALK_IN).every((p) => p.path.length === 0)).toBe(true);
  });

  it('wuselt: nach einiger Zeit sind Figuren in Bewegung, bleiben aber in Zelle und Gang', () => {
    const L = buildLayout(12);
    const c = new Crowd(L);
    c.sync(24, true);
    let moved = 0;
    for (let i = 0; i < 20 * 60; i++) {
      const before = c.persons.map((p) => [p.x, p.y]);
      c.update(0.05);
      c.persons.forEach((p, k) => {
        if (p.x !== before[k][0] || p.y !== before[k][1]) moved++;
        expect(crosses(L, before[k][0], before[k][1], p.x, p.y)).toBe(false);
        const room = L.roomAt(p.x, p.y)?.type;
        expect(['zelle', 'flur']).toContain(room);
      });
    }
    expect(moved).toBeGreaterThan(200);
  });

  it('Verringert sich die Zahl in der Simulation (Neues Spiel), verschwinden die Figuren', () => {
    const c = new Crowd(buildLayout(4));
    c.sync(8, true);
    c.sync(0);
    expect(c.persons).toHaveLength(0);
  });

  it('Blickrichtung folgt der Laufrichtung', () => {
    const L = buildLayout(2);
    const c = new Crowd(L);
    c.sync(1, true);
    c.sync(2);
    const p = c.persons[1];
    c.update(0.1);
    for (let t = 0; t < ARRIVAL_LEAD; t += 0.25) c.update(0.25); // Fahrzeug fährt vor, dann steigt die Person aus
    c.update(0.5);
    expect(p.moving).toBe(true);
    expect(p.dir).toBe('SE'); // vom Tor nach Osten = +gx = rechts-unten
  });
});

describe('Tagesablauf (Kantine, Nachtruhe)', () => {
  const wallSets = new WeakMap<Layout, Set<string>>();
  function crossesWall(L: Layout, x0: number, y0: number, x1: number, y1: number): boolean {
    // Bewegungen sind achsenparallel; jede überschrittene Kachelkante darf keine Wand sein
    let walls = wallSets.get(L);
    if (!walls) wallSets.set(L, (walls = new Set(L.wallEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)))));
    if (Math.floor(x0) !== Math.floor(x1)) {
      const gx = Math.max(Math.floor(x0), Math.floor(x1));
      if (walls.has(edgeKey(gx, Math.floor(y0), 'x'))) return true;
    }
    if (Math.floor(y0) !== Math.floor(y1)) {
      const gy = Math.max(Math.floor(y0), Math.floor(y1));
      if (walls.has(edgeKey(Math.floor(x0), gy, 'y'))) return true;
    }
    return false;
  }

  function run(c: Crowd, L: Layout, seconds: number, onStep?: () => void) {
    for (let t = 0; t < seconds; t += 0.05) {
      const before = c.persons.map((p) => [p.x, p.y]);
      c.update(0.05);
      c.persons.forEach((p, k) => {
        expect(crossesWall(L, before[k][0], before[k][1], p.x, p.y), `${before[k]} → ${p.x},${p.y}`).toBe(false);
        expect(['zelle', 'flur', 'kantine', 'duschen']).toContain(L.roomAt(p.x, p.y)?.type);
      });
      onStep?.();
    }
  }

  it('Essenszeit: Häftlinge gehen in die Kantine, jeder Platz höchstens einmal, danach zurück', { timeout: 30_000 }, () => {
    const L = buildLayout(26, 2); // zwei Zellengänge, 12 Plätze
    const c = new Crowd(L);
    c.sync(50, true);
    c.setSchedule({ meal: true, night: false });
    let maxSeated = 0;
    run(c, L, 45, () => {
      const seated = c.persons.filter((p) => p.loc.kind === 'kantine');
      maxSeated = Math.max(maxSeated, seated.length);
      const seats = seated.map((p) => (p.loc.kind === 'kantine' ? p.loc.seat : -1));
      expect(new Set(seats).size).toBe(seats.length);
      expect(seated.length).toBeLessThanOrEqual(L.seats.length);
    });
    expect(maxSeated).toBeGreaterThan(4);
    c.setSchedule({ meal: false, night: false });
    run(c, L, 90);
    expect(c.persons.filter((p) => p.loc.kind === 'kantine')).toHaveLength(0);
  });

  it('ohne Essenszeit geht niemand in die Kantine', () => {
    const L = buildLayout(12, 6);
    const c = new Crowd(L);
    c.sync(24, true);
    run(c, L, 30);
    expect(c.persons.some((p) => L.roomAt(p.x, p.y)?.type === 'kantine')).toBe(false);
  });

  it('Duschzeit: jeder geht zu den Duschen seines eigenen Blocks, eine Person pro Dusche, danach zurück', { timeout: 30_000 }, () => {
    const L = buildLayout(24, 1, { showers: 3 }); // zwei Blöcke
    const c = new Crowd(L);
    c.sync(48, true);
    c.setSchedule({ meal: false, night: false, shower: true });
    let maxIn = 0;
    run(c, L, 40, () => {
      const inside = c.persons.filter((p) => p.loc.kind === 'dusche' && p.path.length === 0);
      maxIn = Math.max(maxIn, inside.length);
      for (const p of inside) expect(L.roomAt(p.x, p.y)?.id).toBe(`duschen-${L.cells[p.cell].wing}`);
      const keys = inside.map((p) => `${L.cells[p.cell].wing}:${p.loc.kind === 'dusche' ? p.loc.spot : -1}`);
      expect(new Set(keys).size).toBe(keys.length);
    });
    expect(maxIn).toBeGreaterThan(2);
    c.setSchedule({ meal: false, night: false, shower: false });
    run(c, L, 60);
    expect(c.persons.filter((p) => p.loc.kind === 'dusche')).toHaveLength(0);
  });

  it('Riot: alle rennen im eigenen Gang herum, keiner geht durch Wände; danach wieder normal', { timeout: 30_000 }, () => {
    const L = buildLayout(24, 2);
    const c = new Crowd(L);
    c.sync(48, true);
    c.setSchedule({ meal: true, night: false });
    run(c, L, 10); // einige sind in der Kantine
    c.setSchedule({ meal: false, night: false, riot: true });
    run(c, L, 40);
    const imGang = c.persons.filter((p) => L.roomAt(p.x, p.y)?.type === 'flur').length;
    expect(imGang).toBeGreaterThan(c.persons.length / 2);
    c.setSchedule({ meal: false, night: true, riot: false });
    run(c, L, 60);
    for (const p of c.persons) expect(L.roomAt(p.x, p.y)?.type).toBe('zelle');
  });

  it('Wachen: laufen ihre Runde (Wachraum → Aufnahme → Gang), nie durch Wände', () => {
    const L = buildLayout(24);
    const pt = new Patrol(L);
    pt.sync(4);
    const visited = new Set<string>();
    for (let t = 0; t < 120; t += 0.05) {
      const before = pt.guards.map((g) => [g.x, g.y]);
      pt.update(0.05);
      pt.guards.forEach((g, k) => {
        expect(crossesWall(L, before[k][0], before[k][1], g.x, g.y), `${before[k]} → ${g.x},${g.y}`).toBe(false);
        const r = L.roomAt(g.x, g.y)?.type;
        expect(['wachraum', 'aufnahme', 'flur']).toContain(r);
        visited.add(r!);
      });
    }
    expect(visited).toEqual(new Set(['wachraum', 'aufnahme', 'flur']));
    // beide Gänge bekommen Wachen
    expect(new Set(pt.guards.map((g) => g.route[g.route.length - 1].y)).size).toBe(2);
  });

  it('Nachtruhe: alle liegen nach kurzer Zeit in ihrem Bett und bleiben dort', () => {
    const L = buildLayout(12);
    const c = new Crowd(L);
    c.sync(24, true);
    run(c, L, 20); // erst etwas wuseln
    c.setSchedule({ meal: false, night: true });
    run(c, L, 40);
    for (const p of c.persons) {
      const bed = L.cells[p.cell].beds[p.slot];
      expect(p.x).toBeCloseTo(bed.x);
      expect(p.y).toBeCloseTo(bed.y);
    }
  });
});

describe('Stimmungssymbole', () => {
  it('Hunger, Dreck und Wut: 12 × 14 Blasen nur aus Palettenfarben, ohne Rollenfarben, unterscheidbar', () => {
    const grids = [drawHungerBubble(), drawDirtBubble(), drawAngryBubble()];
    for (const g of grids) {
      expect([g.w, g.h]).toEqual([BUBBLE.w, BUBBLE.h]);
      for (const col of g.usedColors()) {
        expect(PALETTE).toContain(col);
        expect(ROLE_COLORS as readonly string[]).not.toContain(col);
      }
    }
    expect([...grids[0].data]).not.toEqual([...grids[1].data]);
    expect(grids[2].usedColors()).toContain('#e83b3b'); // Wut in Rot (Styleguide)
  });
});

describe('Kamera', () => {
  it('zoomt nur ganzzahlig und verschiebt nur um ganze Bildschirmpixel', () => {
    const cam = new Camera();
    cam.setView(1920, 1080);
    cam.zoomTo(2.6);
    expect(Number.isInteger(cam.zoom)).toBe(true);
    cam.centerOn(123.37, -45.91);
    const o = cam.offset();
    expect(Number.isInteger(o.x)).toBe(true);
    expect(Number.isInteger(o.y)).toBe(true);
    cam.panScreen(13.3, -7.7);
    expect(Number.isInteger(cam.offset().x)).toBe(true);
  });

  it('Zoom hält den Punkt unter dem Mauszeiger fest', () => {
    const cam = new Camera();
    cam.setView(1600, 900);
    cam.centerOn(100, 50);
    const before = cam.screenToWorld(1200, 300);
    cam.zoomTo(cam.zoom + 2, 1200, 300);
    const after = cam.screenToWorld(1200, 300);
    expect(after.x).toBeCloseTo(before.x, 0);
    expect(after.y).toBeCloseTo(before.y, 0);
  });

  it('begrenzt den Zoom (1× bis 6×) und die Verschiebung', () => {
    const cam = new Camera();
    cam.setView(800, 600);
    cam.setLimits({ x0: 0, y0: 0, x1: 100, y1: 100 });
    cam.zoomTo(99);
    expect(cam.zoom).toBe(6);
    cam.zoomTo(-3);
    expect(cam.zoom).toBe(1);
    cam.centerOn(5000, -5000);
    expect([cam.cx, cam.cy]).toEqual([100, 0]);
  });

  it('Startzoom: 4K bei 125 % (3840 Bildschirmpixel) → 2×, Full-HD → 1×', () => {
    expect(defaultZoom(3840)).toBe(2);
    expect(defaultZoom(1920)).toBe(1);
    expect(defaultZoom(800)).toBe(1);
  });
});
