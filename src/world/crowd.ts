/**
 * Das Gewusel: wo sind die Häftlinge, wohin laufen sie?
 *
 * WICHTIG (Leitprinzip 1): Das ist reine Darstellung. Die Zahl der Häftlinge kommt aus
 * der Simulation (`sync(count)`), hier wird nur nachgespielt: ankommen, zur Zelle laufen,
 * herumwuseln. Nichts davon wirkt auf Geld oder Spielstand zurück.
 *
 * Reine Logik ohne PixiJS/DOM, damit testbar.
 */
import type { Dir } from './iso';
import { dirFromGrid } from './iso';
import { BEDS_PER_CELL, SPAWN, WING_PITCH, type CellGeom, type Layout } from './layout';
import { mulberry32 } from './rng';

export interface Pt {
  x: number;
  y: number;
  /** Höhe über dem Boden in Bildschirmpixeln (Hochbett oben). Ohne Angabe bleibt sie, wie sie ist. */
  z?: number;
}

/** Wo eine ruhende Person ist */
type Loc =
  | { kind: 'draussen' }
  /** node: 1 = freie Kachel, 2 = unten am Hochbett (Boden), 3 = oben im Hochbett */
  | { kind: 'zelle'; node: 1 | 2 | 3 }
  /** irgendwo auf der Gang-Linie vor der Zelle */
  | { kind: 'gang'; x: number };

export interface Person {
  id: number;
  cell: number;
  slot: number;
  x: number;
  y: number;
  /** Höhe über dem Boden in Bildschirmpixeln: 0 am Boden, BUNK_LIFT oben im Hochbett */
  z: number;
  dir: Dir;
  moving: boolean;
  /** Sekunden, die diese Person schon animiert wird (für die Frames) */
  anim: number;
  /** > 0: noch nicht aufgetaucht (wartet am Tor in der Schlange) */
  delay: number;
  path: Pt[];
  loc: Loc;
  /** Wo die Person landet, wenn `path` abgelaufen ist */
  dest: Loc | null;
  wait: number;
  rnd: () => number;
}

/** Gehgeschwindigkeit in Kacheln pro Sekunde (≈ Schritttempo bei 1 Kachel ≈ 1 m) */
export const WALK_SPEED = 1.5;
/** Mehr als so viele Neuzugänge auf einmal laufen nicht alle ein (z. B. nach Offline-Zeit) */
export const MAX_WALK_IN = 6;
/** Abstand zwischen zwei Neuankömmlingen am Tor in Sekunden */
const ARRIVAL_GAP = 1.4;

export class Crowd {
  persons: Person[] = [];
  private layout: Layout;

  constructor(layout: Layout) {
    this.layout = layout;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
  }

  private cellOf(index: number): CellGeom {
    return this.layout.cells[Math.min(index, this.layout.cells.length - 1)];
  }

  private nodePos(c: CellGeom, node: 0 | 1 | 2 | 3): Pt {
    if (node === 0) return { x: c.doorX, y: c.laneY, z: 0 };
    if (node === 1) return { x: c.free.x, y: c.free.y, z: 0 };
    const b = c.beds[node - 2];
    return { x: b.x, y: b.y, z: b.z };
  }

  /**
   * Gleicht die Zahl der Figuren mit der Simulation ab.
   * Neuzugänge laufen vom Tor zur Zelle (höchstens MAX_WALK_IN auf einmal, der Rest ist "schon da").
   * @param initial true beim Laden: alle sind einfach schon da.
   */
  sync(count: number, initial = false): void {
    const have = this.persons.length;
    if (count < have) {
      this.persons.length = count;
      return;
    }
    const fresh = count - have;
    for (let id = have; id < count; id++) {
      const walkIn = !initial && id >= count - Math.min(fresh, MAX_WALK_IN);
      const p = this.create(id);
      if (walkIn) this.arrive(p, (id - (count - Math.min(fresh, MAX_WALK_IN))) * ARRIVAL_GAP);
      this.persons.push(p);
    }
  }

  private create(id: number): Person {
    const cell = Math.floor(id / BEDS_PER_CELL);
    const slot = id % BEDS_PER_CELL;
    const c = this.cellOf(cell);
    const node = (2 + slot) as 2 | 3;
    const at = this.nodePos(c, node);
    return {
      id,
      cell,
      slot,
      x: at.x,
      y: at.y,
      z: at.z ?? 0,
      dir: 'SE',
      moving: false,
      anim: id * 0.37, // nicht alle im Gleichschritt atmen
      delay: 0,
      path: [],
      loc: { kind: 'zelle', node },
      dest: null,
      wait: 1 + (id % 7),
      rnd: mulberry32(id * 977 + 5),
    };
  }

  /** Neuankömmling: am Tor auftauchen und zum eigenen Bett laufen */
  private arrive(p: Person, delay: number): void {
    const c = this.cellOf(p.cell);
    p.x = SPAWN.x;
    p.y = SPAWN.y;
    p.z = 0;
    p.dir = 'SE';
    p.delay = delay;
    p.loc = { kind: 'draussen' };
    p.path = [{ x: -1, y: SPAWN.y }];
    const wy = c.wing * WING_PITCH;
    if (wy > 0) p.path.push({ x: -1, y: c.laneY });
    p.path.push(this.nodePos(c, 0));
    const bed = (2 + p.slot) as 2 | 3;
    p.path.push(...this.chain(c, 0, bed));
    p.dest = { kind: 'zelle', node: bed };
    p.wait = 0;
  }

  /**
   * Knoten der Zelle von `from` (ausgeschlossen) bis `to` (eingeschlossen).
   * Die Zelle hat eine Mittelachse (Tür 0 – freie Kachel 1 – Mittelgang `hub`). Am Mittelgang steht
   * der untere Schläfer (2); der obere (3) steigt von dort die Leiter hoch und liegt/steht auf dem Hochbett.
   */
  private chain(c: CellGeom, from: 0 | 1 | 2 | 3, to: 0 | 1 | 2 | 3): Pt[] {
    if (from === to) return [];
    const door = this.nodePos(c, 0);
    const free = this.nodePos(c, 1);
    const hub: Pt = { x: c.hub.x, y: c.hub.y, z: 0 };
    if (from === 0 && to === 1) return [free];
    if (from === 1 && to === 0) return [door];
    // zum Mittelgang hin (vom Hochbett oben steigt man dabei die Leiter hinunter) …
    const toHub: Pt[] = from === 0 ? [free, hub] : [hub];
    // … und von dort zum Ziel (nach oben: die Leiter hinauf)
    const fromHub: Pt[] = to === 0 ? [free, door] : to === 1 ? [free] : [this.nodePos(c, to)];
    return [...toHub, ...fromHub];
  }

  /** Läuft ein Schritt der Simulation voran (dt in Sekunden, wird begrenzt). */
  update(dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0), 0.25);
    for (const p of this.persons) {
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.anim += dt;
      if (p.path.length > 0) this.walk(p, dt);
      else {
        p.moving = false;
        p.wait -= dt;
        if (p.wait <= 0) this.decide(p);
      }
    }
  }

  private walk(p: Person, dt: number): void {
    p.moving = true;
    let left = WALK_SPEED * dt;
    while (left > 0 && p.path.length > 0) {
      const t = p.path[0];
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const dist = Math.abs(dx) + Math.abs(dy); // Wege sind achsenparallel
      if (dist < 1e-6) {
        if (t.z !== undefined) p.z = t.z;
        p.path.shift();
        continue;
      }
      p.dir = dirFromGrid(dx, dy);
      const step = Math.min(left, dist);
      // Höhe gleitet auf dem Weg gleichmäßig zum Ziel (Leiter hoch / runter)
      if (t.z !== undefined) p.z += (t.z - p.z) * (step / dist);
      // erst die längere Achse (bei achsenparallelen Wegen ist eine Achse 0)
      if (Math.abs(dx) >= Math.abs(dy)) p.x += Math.sign(dx) * Math.min(step, Math.abs(dx));
      else p.y += Math.sign(dy) * Math.min(step, Math.abs(dy));
      left -= step;
    }
    if (p.path.length === 0) {
      p.moving = false;
      this.arrived(p);
    }
  }

  /** Ziel erreicht: neuen Aufenthaltsort merken */
  private arrived(p: Person): void {
    if (p.dest) p.loc = p.dest;
    p.dest = null;
    p.wait = 2 + p.rnd() * 6;
  }

  /** Was als Nächstes passiert: stehen bleiben, in der Zelle umhergehen, in den Gang rausgehen … */
  private decide(p: Person): void {
    const c = this.cellOf(p.cell);
    const r = p.rnd();
    const len = this.layout.wingLength(c.wing);
    const lane = (x: number) => Math.min(len - 0.5, Math.max(0.5, x));
    const loc = p.loc;
    if (loc.kind === 'zelle') {
      if (r < 0.25) {
        p.wait = 3 + p.rnd() * 6; // einfach stehen
      } else if (r < 0.8) {
        const others = ([1, 2, 3] as const).filter((n) => n !== loc.node);
        const to = others[Math.floor(p.rnd() * others.length)];
        p.path = this.chain(c, loc.node, to);
        p.dest = { kind: 'zelle', node: to };
      } else {
        const x = lane(c.doorX + (p.rnd() * 6 - 3));
        p.path = [...this.chain(c, loc.node, 0), { x, y: c.laneY }];
        p.dest = { kind: 'gang', x };
      }
    } else if (loc.kind === 'gang') {
      if (r < 0.65) {
        const to = (1 + Math.floor(p.rnd() * 3)) as 1 | 2 | 3;
        p.path = [this.nodePos(c, 0), ...this.chain(c, 0, to)];
        p.dest = { kind: 'zelle', node: to };
      } else {
        const x = lane(loc.x + (p.rnd() * 8 - 4));
        p.path = [{ x, y: c.laneY }];
        p.dest = { kind: 'gang', x };
      }
    }
    if (p.path.length === 0) p.wait = 2 + p.rnd() * 4;
  }
}
