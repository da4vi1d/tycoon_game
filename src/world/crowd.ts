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
import {
  BEDS_PER_CELL,
  KANTINE_AISLE_X,
  KANTINE_DOOR_Y,
  SPAWN,
  SPINE_X,
  WACHRAUM_SPOT,
  WING_LEN,
  WING_PITCH,
  type CellGeom,
  type Layout,
} from './layout';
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
  | { kind: 'gang'; x: number }
  /** sitzt in der Kantine auf Platz `seat` */
  | { kind: 'kantine'; seat: number }
  /** steht unter Dusche `spot` im Duschraum des eigenen Blocks */
  | { kind: 'dusche'; spot: number };

/** Was die Uhr gerade für die Männchen bedeutet (kommt aus der Simulation, nur Darstellung) */
export interface Schedule {
  /** Essenszeit und die Kantine gibt etwas aus (Köche da, kein Streik) */
  meal: boolean;
  /** Nachtruhe: alle in ihren Betten */
  night: boolean;
  /** Duschzeit: jeder geht einmal in den Duschraum seines Blocks */
  shower?: boolean;
  /** Riot: alle rennen kreuz und quer durch ihren Gang */
  riot?: boolean;
}

/** Beim Riot rennen die Häftlinge so viel schneller */
export const RIOT_SPEED = 2;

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
  /** reservierter Platz in der Kantine (auch schon auf dem Weg dorthin) */
  seat: number | null;
  /** hat in dieser Essenszeit schon gegessen */
  ate: boolean;
  /** reservierte Dusche (im eigenen Block) */
  showerSpot: number | null;
  /** hat in dieser Duschzeit schon geduscht */
  showered: boolean;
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
  private schedule: Schedule = { meal: false, night: false, shower: false };
  /** `${Gang}:${Dusche}` → Person */
  private showerOwner = new Map<string, number>();
  /** Platz → Person (wer sitzt dort / ist auf dem Weg) */
  private seatOwner = new Map<number, number>();

  constructor(layout: Layout) {
    this.layout = layout;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    for (const [k, id] of this.showerOwner) {
      const [w, i] = k.split(':').map(Number);
      if (i >= (layout.showers[w]?.length ?? 0)) {
        this.showerOwner.delete(k);
        const p = this.persons[id];
        if (p) p.showerSpot = null;
      }
    }
    // Weniger Tische als vorher (Neues Spiel): Plätze, die es nicht mehr gibt, freigeben
    for (const [seat, id] of this.seatOwner) {
      if (seat >= layout.seats.length) {
        this.seatOwner.delete(seat);
        const p = this.persons[id];
        if (p) p.seat = null;
      }
    }
  }

  /** Tageszeit aus der Simulation: Essenszeit beginnt → alle bekommen Hunger und machen sich bald auf den Weg */
  setSchedule(next: Schedule): void {
    const mealStarts = next.meal && !this.schedule.meal;
    const nightStarts = next.night && !this.schedule.night;
    const showerStarts = !!next.shower && !this.schedule.shower;
    const riotStarts = !!next.riot && !this.schedule.riot;
    this.schedule = { ...next, shower: !!next.shower, riot: !!next.riot };
    if (mealStarts || nightStarts || showerStarts || riotStarts) {
      for (const p of this.persons) {
        if (mealStarts) p.ate = false;
        if (showerStarts) p.showered = false;
        if (p.path.length === 0) p.wait = Math.min(p.wait, p.rnd() * 3);
      }
    }
  }

  private freeSeat(): number | null {
    for (let i = 0; i < this.layout.seats.length; i++) if (!this.seatOwner.has(i)) return i;
    return null;
  }

  private freeShower(wing: number): number | null {
    const n = this.layout.showers[wing]?.length ?? 0;
    for (let i = 0; i < n; i++) if (!this.showerOwner.has(`${wing}:${i}`)) return i;
    return null;
  }

  private releaseShower(p: Person): void {
    if (p.showerSpot !== null) {
      const k = `${this.cellOf(p.cell).wing}:${p.showerSpot}`;
      if (this.showerOwner.get(k) === p.id) this.showerOwner.delete(k);
    }
    p.showerSpot = null;
  }

  /** Weg von der Zelle (oder dem Gang davor) zur Dusche am Ende des eigenen Gangs */
  private toShower(p: Person, spot: number): Pt[] {
    const c = this.cellOf(p.cell);
    const s = this.layout.showers[c.wing][spot];
    const loc = p.loc;
    const start: Pt[] = loc.kind === 'zelle' ? this.chain(c, loc.node, 0) : [];
    return [...start, { x: s.x, y: c.laneY, z: 0 }, { x: s.x, y: s.y }];
  }

  private fromShower(p: Person, spot: number): Pt[] {
    const c = this.cellOf(p.cell);
    const s = this.layout.showers[c.wing][spot];
    const bed = (2 + p.slot) as 2 | 3;
    return [{ x: s.x, y: c.laneY }, this.nodePos(c, 0), ...this.chain(c, 0, bed)];
  }

  private releaseSeat(p: Person): void {
    if (p.seat !== null && this.seatOwner.get(p.seat) === p.id) this.seatOwner.delete(p.seat);
    p.seat = null;
  }

  /** Weg von der Zelle (oder dem Gang davor) zum Platz in der Kantine */
  private toCanteen(p: Person, seat: number): Pt[] {
    const c = this.cellOf(p.cell);
    const s = this.layout.seats[seat];
    const loc = p.loc;
    const start: Pt[] = loc.kind === 'zelle' ? this.chain(c, loc.node, 0) : [];
    return [
      ...start,
      { x: SPINE_X, y: c.laneY, z: 0 },
      { x: SPINE_X, y: KANTINE_DOOR_Y },
      { x: KANTINE_AISLE_X, y: KANTINE_DOOR_Y },
      { x: KANTINE_AISLE_X, y: s.y },
      { x: s.x, y: s.y },
    ];
  }

  /** Weg vom Kantinenplatz zurück ins eigene Bett */
  private fromCanteen(p: Person, seat: number): Pt[] {
    const c = this.cellOf(p.cell);
    const s = this.layout.seats[seat];
    const bed = (2 + p.slot) as 2 | 3;
    return [
      { x: KANTINE_AISLE_X, y: s.y },
      { x: KANTINE_AISLE_X, y: KANTINE_DOOR_Y },
      { x: SPINE_X, y: KANTINE_DOOR_Y },
      { x: SPINE_X, y: c.laneY },
      this.nodePos(c, 0),
      ...this.chain(c, 0, bed),
    ];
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
      for (const p of this.persons.slice(count)) {
        this.releaseSeat(p);
        this.releaseShower(p);
      }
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
      seat: null,
      ate: false,
      showerSpot: null,
      showered: false,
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
    let left = WALK_SPEED * (this.schedule.riot ? RIOT_SPEED : 1) * dt;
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
    p.wait = this.schedule.riot ? 0.2 + p.rnd() * 0.8 : 2 + p.rnd() * 6;
  }

  /** Was als Nächstes passiert: stehen bleiben, in der Zelle umhergehen, in den Gang rausgehen … */
  private decide(p: Person): void {
    const c = this.cellOf(p.cell);
    const r = p.rnd();
    const len = this.layout.wingLength(c.wing);
    const lane = (x: number) => Math.min(len - 0.5, Math.max(0.5, x));
    const loc = p.loc;
    const { meal, night } = this.schedule;
    const bed = (2 + p.slot) as 2 | 3;

    // In der Kantine: sitzen bleiben und essen, dann zurück ins Bett
    if (loc.kind === 'kantine') {
      if (meal && !p.ate) {
        p.ate = true;
        p.wait = 6 + p.rnd() * 8; // so lange wird gegessen
        return;
      }
      p.path = this.fromCanteen(p, loc.seat);
      p.dest = { kind: 'zelle', node: bed };
      this.releaseSeat(p);
      return;
    }
    // Unter der Dusche: kurz duschen, dann zurück ins Bett
    if (loc.kind === 'dusche') {
      if (this.schedule.shower && !p.showered) {
        p.showered = true;
        p.wait = 5 + p.rnd() * 5;
        return;
      }
      p.path = this.fromShower(p, loc.spot);
      p.dest = { kind: 'zelle', node: bed };
      this.releaseShower(p);
      return;
    }
    // Duschzeit: wer noch nicht dran war und eine Dusche im eigenen Block frei hat, geht hin
    if (this.schedule.shower && !p.showered) {
      const spot = this.freeShower(c.wing);
      if (spot !== null) {
        this.showerOwner.set(`${c.wing}:${spot}`, p.id);
        p.showerSpot = spot;
        p.path = this.toShower(p, spot);
        p.dest = { kind: 'dusche', spot };
        return;
      }
    }
    // Essenszeit: wer noch nichts hatte und einen Platz kriegt, geht in die Kantine
    if (meal && !p.ate) {
      const seat = this.freeSeat();
      if (seat !== null) {
        this.seatOwner.set(seat, p.id);
        p.seat = seat;
        p.path = this.toCanteen(p, seat);
        p.dest = { kind: 'kantine', seat };
        return;
      }
    }
    // Riot: raus in den Gang und kreuz und quer rennen
    if (this.schedule.riot) {
      const x = lane(p.rnd() * len);
      p.path = loc.kind === 'zelle' ? [...this.chain(c, loc.node, 0), { x, y: c.laneY }] : [{ x, y: c.laneY }];
      p.dest = { kind: 'gang', x };
      return;
    }
    // Nachtruhe: ab ins eigene Bett und dort bleiben
    if (night) {
      if (loc.kind === 'zelle' && loc.node === bed) {
        p.wait = 5 + p.rnd() * 10;
        return;
      }
      p.path = loc.kind === 'zelle' ? this.chain(c, loc.node, bed) : [this.nodePos(c, 0), ...this.chain(c, 0, bed)];
      p.dest = { kind: 'zelle', node: bed };
      return;
    }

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

// ---------- Wachen ----------

export interface Guard {
  id: number;
  x: number;
  y: number;
  dir: Dir;
  moving: boolean;
  anim: number;
  /** Rundgang (Hin und zurück) */
  route: Pt[];
  /** Index des nächsten Punkts */
  next: number;
  step: 1 | -1;
  wait: number;
}

/**
 * Wachen gehen ihre Runde: vom Wachraum durch die Aufnahme in den Querflur und den Gang
 * „ihres“ Blocks entlang bis zu den Duschen – und zurück. Reine Darstellung.
 */
export class Patrol {
  guards: Guard[] = [];
  private layout: Layout;

  constructor(layout: Layout) {
    this.layout = layout;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    for (const g of this.guards) {
      g.route = this.routeFor(g.id);
      g.next = Math.min(g.next, g.route.length - 1);
    }
  }

  private routeFor(id: number): Pt[] {
    const wing = id % Math.max(1, this.layout.wings);
    const laneY = wing * WING_PITCH + 1;
    return [
      { x: WACHRAUM_SPOT.x, y: WACHRAUM_SPOT.y },
      { x: WACHRAUM_SPOT.x, y: 1.5 },
      { x: SPINE_X, y: 1.5 },
      { x: SPINE_X, y: laneY },
      { x: WING_LEN - 0.5, y: laneY },
    ];
  }

  sync(count: number): void {
    this.guards.length = Math.min(this.guards.length, count);
    for (let id = this.guards.length; id < count; id++) {
      const route = this.routeFor(id);
      this.guards.push({ id, x: route[0].x, y: route[0].y, dir: 'SE', moving: false, anim: id * 0.3, route, next: 1, step: 1, wait: id * 2.5 });
    }
  }

  update(dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0), 0.25);
    for (const g of this.guards) {
      g.anim += dt;
      if (g.wait > 0) {
        g.wait -= dt;
        g.moving = false;
        continue;
      }
      let left = WALK_SPEED * 0.8 * dt;
      g.moving = true;
      while (left > 0) {
        const t = g.route[g.next];
        const dx = t.x - g.x;
        const dy = t.y - g.y;
        const dist = Math.abs(dx) + Math.abs(dy);
        if (dist < 1e-6) {
          // Ende der Runde erreicht: kurz stehen bleiben, dann umdrehen
          if (g.next === g.route.length - 1 || g.next === 0) {
            g.step = g.next === 0 ? 1 : -1;
            g.wait = 3;
          }
          g.next += g.step;
          if (g.wait > 0) break;
          continue;
        }
        g.dir = dirFromGrid(dx, dy);
        const step = Math.min(left, dist);
        if (Math.abs(dx) >= Math.abs(dy)) g.x += Math.sign(dx) * Math.min(step, Math.abs(dx));
        else g.y += Math.sign(dy) * Math.min(step, Math.abs(dy));
        left -= step;
      }
    }
  }
}
