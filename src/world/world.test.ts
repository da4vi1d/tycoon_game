import { describe, expect, it } from 'vitest';
import { BALANCE } from '../game/balance';
import { ARRIVAL_LEAD, Crowd, MAX_WALK_IN, Patrol, WALK_SPEED } from './crowd';
import { gridToWorld, worldToGrid } from './iso';
import {
  BEDS_PER_CELL,
  BUNK_LIFT,
  CELL_X0,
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

describe('Isometrie', () => {
  it('rechnet Gitter ↔ Weltpixel hin und zurück (Kachel 64×32)', () => {
    expect(gridToWorld(1, 0)).toEqual({ x: 32, y: 16 });
    expect(gridToWorld(0, 1)).toEqual({ x: -32, y: 16 });
    const g = worldToGrid(gridToWorld(3.25, -2.5).x, gridToWorld(3.25, -2.5).y);
    expect(g.gx).toBeCloseTo(3.25);
    expect(g.gy).toBeCloseTo(-2.5);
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
        expect(L.showers[w]).toHaveLength(Math.min(n, 3)); // höchstens 3 Duschen je Duschraum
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
      expect(seen.has('-21,-23')).toBe(true); // Verwaltung
      expect(seen.has('-5,-3')).toBe(true); // Schalterbüro
      expect(seen.has('11,-10')).toBe(true); // Kantine, hinterste Ecke
      expect(seen.has('11,-17')).toBe(true); // Küche
      expect(seen.has('-12,-13')).toBe(true); // Bibliothek
      expect(seen.has('26,-25')).toBe(true); // Hof
      expect(seen.has('-15,-23')).toBe(true); // Wachraum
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
      for (const s of L.cookSpots) expect(L.roomAt(s.x, s.y)?.type).toBe('kueche');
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

  it('Einlass und eigener Ausgang sind offen, die übrige Westwand der Aufnahme nicht', () => {
    const L = buildLayout(2);
    const wall = (gy: number) => L.wallEdges.some((e) => e.axis === 'x' && e.gx === GATE_X && e.gy === gy);
    expect(wall(0)).toBe(false);
    expect(wall(1)).toBe(false);
    expect(wall(-1)).toBe(true);
    expect(wall(2)).toBe(true);
    expect(wall(3)).toBe(true);
    expect(wall(4)).toBe(true);
    expect(wall(5)).toBe(true);
    expect(wall(6)).toBe(true);
    expect(wall(7)).toBe(true);
    expect(wall(8)).toBe(true);
    expect(wall(9)).toBe(false); // eigener Ausgang der Rückgabe für Entlassene (zwei Kacheln)
    expect(wall(10)).toBe(false);
    expect(wall(11)).toBe(false); // dahinter beginnt nichts mehr
  });

  it('Komplexe sind durch freien Außenraum getrennt; Aufnahme und Rückgabe haben Eingangstüren', () => {
    const L = buildLayout(30);
    expect(L.roomAt(-5, -3)?.type).toBe('schalterbuero');
    expect(L.roomAt(-5, -6)).toBeUndefined();
    expect(L.roomAt(-5, -13)?.type).toBe('bibliothek');
    expect(L.roomAt(6, -10)?.type).toBe('kantine');
    expect(L.roomAt(6, -6)).toBeUndefined();
    expect(L.roomAt(2, -2)).toBeUndefined();
    expect(L.roomAt(3, 0)?.type).toBe('flur');
    expect(L.roomAt(6, 0)?.type).toBe('schleuse');
    expect(L.roomAt(CELL_X0 + 2, -2)?.type).toBe('zelle');
    expect(L.roomAt(CELL_X0 + 2, 4)?.type).toBe('zelle');
    expect(L.roomAt(CELL_X0 + 2, 8)).toBeUndefined();
    expect(L.roomAt(CELL_X0 + 2, 12)?.type).toBe('zelle');
    expect(L.roomAt(-5, 1)?.type).toBe('aufnahme');
    expect(L.roomAt(-5, 5)?.type).toBe('umkleide');
    expect(L.roomAt(-5, 9)?.type).toBe('rueckgabe');
    const eingaenge = L.doors.filter((d) => d.kind === 'eingang' && d.gx === GATE_X).map((d) => d.gy).sort((a, b) => a - b);
    expect(eingaenge).toEqual([0, 1, 9, 10]);
    const Lh = buildLayout(6, 2, { hof: { sitz: true, basket: true, gym: true } });
    expect(Lh.roomAt(28, -13)?.type).toBe('hof');
    for (const p of Lh.props.filter((p) => p.kind === 'hantelbank')) {
      expect(p.rect.x0).toBeGreaterThanOrEqual(20);
      expect(p.rect.y0).toBeGreaterThanOrEqual(-18);
    }
    expect(Lh.props.filter((p) => p.kind === 'lampenmast').length).toBeGreaterThanOrEqual(8); // Masten rund ums Gelände
    expect(Lh.props.filter((p) => p.kind === 'lampenmast' && p.variant === 1)).toHaveLength(2); // Punktlicht-Budget
    for (const m of Lh.props.filter((p) => p.kind === 'lampenmast')) {
      for (const w of Lh.props.filter((p) => p.kind === 'wachturm')) {
        const hit = m.rect.x0 < w.rect.x1 && m.rect.x1 > w.rect.x0 && m.rect.y0 < w.rect.y1 && m.rect.y1 > w.rect.y0;
        expect(hit, `Lampenmast (${m.rect.x0},${m.rect.y0}) überlappt Wachturm (${w.rect.x0},${w.rect.y0})`).toBe(false);
      }
    }
    expect(Lh.props.some((p) => p.kind === 'ding' && p.variant === 16)).toBe(false);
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

  it('Möbel stehen nicht in Zellentüren', () => {
    const L = buildLayout(6);
    const doors = [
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
    // Nordzelle 0: Tür in der mittleren Spalte (Kachel CELL_X0 + 1), Wand in Spalte 0 und 2
    expect(crosses(L, CELL_X0 + 0.5, -0.5, CELL_X0 + 0.5, 0.5)).toBe(true);
    expect(crosses(L, CELL_X0 + 2.5, -0.5, CELL_X0 + 2.5, 0.5)).toBe(true);
    expect(crosses(L, CELL_X0 + 1.5, -0.5, CELL_X0 + 1.5, 0.5)).toBe(false);
    // Zellenwand zwischen Zelle und Draußen
    expect(crosses(L, CELL_X0 + 0.5, -1.5, CELL_X0 - 0.5, -1.5)).toBe(true);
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
    c.setIntake(1, 10);
    c.sync(25); // ein Neuzugang für Zelle 12 (zweiter Gang)
    const p = c.persons[24];
    expect([p.x, p.y]).toEqual([SPAWN.x, SPAWN.y]);
    expect(p.zivil).toBe(true);
    let t = 0;
    const bed = L.cells[12].beds[0];
    const waren = new Set<string>();
    while (t < 400 && !(Math.abs(p.x - bed.x) < 1e-6 && Math.abs(p.y - bed.y) < 1e-6)) {
      if (p.delay <= 0) waren.add(L.roomAt(p.x, p.y)?.type ?? 'draussen');
      const [x, y] = [p.x, p.y];
      c.update(0.05);
      t += 0.05;
      expect(crosses(L, x, y, p.x, p.y), `Schritt ${x},${y} → ${p.x},${p.y}`).toBe(false);
    }
    expect(t).toBeLessThan(400);
    // Ablauf: Aufnahme → Umkleide (Zivil weg) → Krankenstation → Zelle
    expect(p.zivil).toBe(false);
    for (const r of ['aufnahme', 'umkleide', 'krankenstation', 'zelle']) expect(waren.has(r), r).toBe(true);
    // so lange wie die Strecke bei Schritttempo dauert (grob)
    const dist = Math.abs(bed.x - SPAWN.x) + Math.abs(bed.y - SPAWN.y);
    expect(t).toBeGreaterThanOrEqual(dist / WALK_SPEED - 0.5);
  });

  it('Entlassung: der Häftling läuft ohne durch Wände zu gehen zum eigenen Ausgang und verschwindet', () => {
    for (const n of [2, 26]) {
      const L = buildLayout(n);
      const c = new Crowd(L);
      c.sync(n, true);
      c.sync(n - 1); // letzter Häftling wird entlassen
      expect(c.persons).toHaveLength(n - 1);
      expect(c.leaving).toHaveLength(1);
      const p = c.leaving[0];
      let t = 0;
      const waren = new Set<string>();
      while (c.leaving.length > 0 && t < 600) {
        const [x, y] = [p.x, p.y];
        c.update(0.05);
        t += 0.05;
        waren.add(L.roomAt(p.x, p.y)?.type ?? 'draussen');
        expect(crosses(L, x, y, p.x, p.y), `Schritt ${x},${y} → ${p.x},${p.y}`).toBe(false);
      }
      expect(c.leaving).toHaveLength(0);
      // Ablauf: Umkleide (Zivil an), Rückgabe, dann nach draußen
      expect(p.zivil).toBe(true);
      expect(waren.has('umkleide')).toBe(true);
      expect(waren.has('rueckgabe')).toBe(true);
      expect(p.x).toBeLessThan(GATE_X);
    }
  });

  it('Aufnahme: ein Schalter fertigt einen nach dem anderen ab, die anderen stehen in der Schlange', () => {
    const L = buildLayout(10);
    const c = new Crowd(L);
    c.setIntake(1, 10);
    c.sync(2, true);
    c.sync(5); // drei Neuzugänge auf einmal
    let maxAtDesk = 0;
    let sawQueue = false;
    const done: number[] = [];
    for (let t = 0; t < 400 && done.length < 3; t += 0.05) {
      c.update(0.05);
      maxAtDesk = Math.max(maxAtDesk, c.intakeWaiting.atDesk);
      if (c.intakeWaiting.queue >= 1) sawQueue = true;
      for (const p of c.persons.slice(2)) if (p.loc.kind === 'zelle' && !done.includes(p.id)) done.push(p.id);
    }
    expect(maxAtDesk).toBe(1);
    expect(sawQueue).toBe(true);
    expect(done).toHaveLength(3);
  });

  it('Aufnahme: mit mehr Schaltern werden mehrere gleichzeitig bearbeitet', () => {
    const L = buildLayout(10);
    const c = new Crowd(L);
    c.setIntake(3, 10);
    c.sync(2, true);
    c.sync(5);
    let maxAtDesk = 0;
    for (let t = 0; t < 60; t += 0.05) {
      c.update(0.05);
      maxAtDesk = Math.max(maxAtDesk, c.intakeWaiting.atDesk);
    }
    expect(maxAtDesk).toBe(3);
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

  it('Entlassung bei einlaufendem Neuzugang: Zivilist bleibt erhalten, Zellenhäftling verlässt über leaving', () => {
    const c = new Crowd(buildLayout(6));
    c.sync(4, true);
    c.sync(5);
    const zivil = c.persons.find((p) => p.zivil);
    expect(zivil).toBeDefined();
    const uid = zivil!.uid;
    c.sync(4);
    expect(c.persons).toHaveLength(4);
    expect(c.persons.some((p) => p.uid === uid && p.zivil)).toBe(true);
    expect(c.leaving.some((p) => p.uid !== uid)).toBe(true);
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
        expect(['zelle', 'flur', 'kantine', 'duschen', 'schleuse']).toContain(L.roomAt(p.x, p.y)?.type);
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

  it('Wachen: laufen ihre Runde (Wärterbüro → Querflur → Schleuse → Hauptflur → Gang), nie durch Wände', () => {
    const L = buildLayout(24);
    const pt = new Patrol(L);
    pt.sync(4);
    const visited = new Set<string>();
    for (let t = 0; t < 400; t += 0.05) {
      const before = pt.guards.map((g) => [g.x, g.y]);
      pt.update(0.05);
      pt.guards.forEach((g, k) => {
        expect(crossesWall(L, before[k][0], before[k][1], g.x, g.y), `${before[k]} → ${g.x},${g.y}`).toBe(false);
        const r = L.roomAt(g.x, g.y)?.type;
        expect(['wachraum', 'schleuse', 'flur']).toContain(r);
        visited.add(r!);
      });
    }
    expect(visited).toEqual(new Set(['wachraum', 'schleuse', 'flur']));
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

