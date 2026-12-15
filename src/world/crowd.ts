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
  BIB_LANE_Y,
  GATE_X,
  EXIT_SPOT,
  HOF_LANE_Y,
  KANTINE_AISLE_X,
  KANTINE_DOOR_Y,
  SPAWN,
  SPINE_X,
  WACHRAUM_SPOT,
  WING_LEN,
  NORD_LANE_O,
  NORD_LANE_W,
  UMKLEIDE_DOOR_O,
  UMKLEIDE_DOOR_W,
  KRANK_DOOR_X,
  RUECKGABE_LANE_Y,
  type Gate,
  MAX_SCHALTER,
  SCHALTER_X0,
  SCHALTER_PITCH,
  SCHALTER_STAND_Y,
  queueSpot,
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
  /** Bleibt hier so viele Sekunden stehen (Abgabe, Umziehen, Untersuchung, Rückgabe) */
  pause?: number;
  /** Blickrichtung beim Stehenbleiben */
  face?: Dir;
  /** Was an diesem Punkt passiert (Station im Aufnahme- und Entlassungsablauf) */
  tag?: StationTag;
}

/** Stationen im Ablauf: Abgabe der Zivilkleidung, Umziehen, Krankencheck, Rückgabe der Sachen */
export type StationTag = 'abgabe' | 'umgezogen' | 'untersucht' | 'zivil' | 'rueckgabe';

/** Wo eine ruhende Person ist */
type Loc =
  | { kind: 'draussen' }
  /** in der Aufnahme: wartet in der Schlange oder steht am Schalter */
  | { kind: 'aufnahme' }
  /** node: 1 = freie Kachel, 2 = unten am Hochbett (Boden), 3 = oben im Hochbett */
  | { kind: 'zelle'; node: 1 | 2 | 3 }
  /** irgendwo auf der Gang-Linie vor der Zelle */
  | { kind: 'gang'; x: number }
  /** sitzt in der Kantine auf Platz `seat` */
  | { kind: 'kantine'; seat: number }
  /** steht unter Dusche `spot` im Duschraum des eigenen Blocks */
  | { kind: 'dusche'; spot: number }
  /** im Hof: sitzt/steht im Sitzbereich, spielt Basketball oder trainiert im Gym */
  | { kind: 'hof'; zone: HofZone; spot: number }
  /** liest in der Bibliothek */
  | { kind: 'bib'; spot: number };

export type HofZone = 'sitz' | 'platz' | 'gym';
const HOF_ZONES: HofZone[] = ['sitz', 'platz', 'gym'];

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
  /** Tagesphase aus dem Tagesplan (siehe balance.ts); steuert Einschluss und Freizeit */
  phase?: string;
}

/** Beim Riot rennen die Häftlinge so viel schneller */
export const RIOT_SPEED = 2;

export interface Person {
  uid: number;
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
  /** Was die Person in dieser Freizeit macht (null = noch nicht entschieden) */
  choice: 'zelle' | 'hof' | 'bib' | null;
  /** Trägt noch Zivilkleidung (Neuzugang bis zur Umkleide, Entlassene nach der Umkleide) */
  zivil: boolean;
  /** Steht still (Station): so viele Sekunden noch */
  pause: number;
  /** Wartet vor diesem geschlossenen Schleusentor (`Gate.id`) */
  waiting: string | null;
  /** Gerade an dieser Station (für die Darstellung: Beamter/Arzt schauen hin) */
  station: StationTag | null;
}

/** Gehgeschwindigkeit in Kacheln pro Sekunde (≈ Schritttempo bei 1 Kachel ≈ 1 m) */
export const WALK_SPEED = 1.5;
/** Mehr als so viele Neuzugänge auf einmal laufen nicht alle ein (z. B. nach Offline-Zeit) */
export const MAX_WALK_IN = 6;
/** Abstand zwischen zwei Neuankömmlingen am Tor in Sekunden */
const ARRIVAL_GAP = 1.4;
/** So lange fährt das Fahrzeug an, bevor der erste aussteigt (Sekunden) */
export const ARRIVAL_LEAD = 5.5;
/** So lange nach dem Halten steigen noch Leute ein (Sekunden) / so lange steht das Fahrzeug insgesamt inkl. Wegfahren */
const HALT_JOIN = 6;
const HALT_TOTAL = 14;

/** Zustand eines Schleusentors */
export interface GateState {
  gate: Gate;
  open: boolean;
  /** Sekunden, seit es offen ist */
  since: number;
  /** Sekunden, seit jemand davor wartet (Summer) */
  buzz: number;
  /** Steht von selbst offen (Massenbewegung) */
  mass: boolean;
}
/** So lange summt die Schleuse, bevor sich ein Tor öffnet */
export const GATE_BUZZ = 0.9;
/** Abstand vor dem Tor, an dem Wartende stehen bleiben */
const GATE_STANDOFF = 0.4;

export class Crowd {
  persons: Person[] = [];
  private nextUid = 0;
  private extraWalkers: { x: number; y: number; dir?: Dir; moving?: boolean; waiting: string | null }[] = [];
  private layout: Layout;
  private gateStates = new Map<string, GateState>();
  private schedule: Schedule = { meal: false, night: false, shower: false };
  /** `${Gang}:${Dusche}` → Person */
  private showerOwner = new Map<string, number>();
  /** Platz → Person (wer sitzt dort / ist auf dem Weg) */
  private seatOwner = new Map<number, number>();
  /** `${zone}:${i}` → Person (Hof und Bibliothek) */
  private spotOwner = new Map<string, number>();
  /** Uhr der Darstellung (Sekunden), für die Fahrpläne der Fahrzeuge */
  private clock = 0;
  /** Fahrzeuge, die losfahren sollen: Zeitpunkt des Losfahrens und wie viele Leute sie bringen */
  private due: { at: number; passengers: number }[] = [];
  /** Das zuletzt geplante Fahrzeug: wann es hält, wann es wieder weg ist, wie viele schon einsteigen */
  private batch = { arrive: -Infinity, leave: -Infinity, count: 0 };
  /** Aufnahme: besetzte Schalter und Bearbeitungszeit je Häftling (kommt aus der Simulation) */
  private intakeOpen = 1;
  private intakeSeconds = 60;
  /** Schlange vor den Schaltern (Personen-IDs, vorn zuerst) und wer an welchem Schalter steht */
  private queue: number[] = [];
  private desks: ({ id: number; timer: number } | null)[] = Array.from({ length: MAX_SCHALTER }, () => null);

  constructor(layout: Layout) {
    this.layout = layout;
    this.syncGates();
  }

  /** Wachenliste für gemeinsame Schleusensteuerung anbinden */
  registerWatchers(watchers: { x: number; y: number; dir?: Dir; moving?: boolean; waiting: string | null }[]): void {
    this.extraWalkers = watchers;
  }

  private syncGates(): void {
    const next = new Map<string, GateState>();
    for (const g of this.layout.gates) {
      const old = this.gateStates.get(g.id);
      next.set(g.id, { gate: g, open: old?.open ?? false, since: old?.since ?? 0, buzz: old?.buzz ?? 0, mass: old?.mass ?? false });
    }
    this.gateStates = next;
  }

  /** Ist das Schleusentor offen? (für die Darstellung der Türen) */
  gateOpen(id: string | undefined): boolean {
    return id ? !!this.gateStates.get(id)?.open : false;
  }

  /** Alle Schleusentore (für Tests und Darstellung) */
  get gateList(): GateState[] {
    return [...this.gateStates.values()];
  }

  private everyone(): Person[] {
    return this.leaving.length ? [...this.persons, ...this.leaving] : this.persons;
  }

  /** Schleusen: Tore öffnen sich auf Wunsch (nie beide einer Schleuse zugleich), bei Massenbewegungen von selbst */
  private updateGates(dt: number): void {
    const { meal, shower, riot, phase, night } = this.schedule;
    const alle: { x: number; y: number; waiting: string | null }[] = [
      ...this.everyone().filter((p) => p.delay <= 0),
      ...this.extraWalkers,
    ];
    const naeher = (g: Gate, r: number) =>
      alle.some((p) => Math.abs(p.x - g.gx) <= r && p.y >= g.y0 - r && p.y <= g.y1 + r);
    const wartet = (g: Gate) => alle.some((p) => p.waiting === g.id);
    const massPhase = (g: Gate): boolean => {
      if (night || g.mass === 'nie') return false;
      if (g.mass === 'hof') return !!riot || phase === 'freizeit' || phase === 'einschluss';
      if (g.mass === 'essen') return !!riot || !!meal || phase === 'essen';
      if (g.mass === 'bib') return !!riot || phase === 'freizeit' || phase === 'freizeitInnen' || phase === 'einschluss';
      return !!riot || !!meal || !!shower || phase === 'wecken' || phase === 'essen' || phase === 'duschen' || phase === 'freizeit' || phase === 'freizeitInnen' || phase === 'einschluss';
    };
    for (const gs of this.gateStates.values()) {
      const g = gs.gate;
      // Massenbewegung: nur offen, solange in der Nähe jemand unterwegs ist
      gs.mass = massPhase(g) && alle.some((p) => Math.abs(p.x - g.gx) <= 9 && Math.abs(p.y - (g.y0 + g.y1) / 2) <= 9);
    }
    for (const gs of this.gateStates.values()) {
      const g = gs.gate;
      const partner = g.partner ? this.gateStates.get(g.partner) : undefined;
      const partnerBlockiert = !!partner && partner.open && !partner.mass;
      const req = wartet(g);
      if (gs.open) {
        gs.since += dt;
        if (gs.mass) continue;
        const partnerWill = !!partner && wartet(partner.gate);
        if (gs.since > 2.0 && !naeher(g, 0.7) && (!(req || naeher(g, 1.4)) || partnerWill)) {
          gs.open = false;
          gs.since = 0;
          gs.buzz = 0;
        }
      } else if (gs.mass || (req && !partnerBlockiert)) {
        gs.buzz += dt;
        if (gs.mass || gs.buzz >= GATE_BUZZ) {
          gs.open = true;
          gs.since = 0;
          gs.buzz = 0;
        }
      } else gs.buzz = 0;
    }
  }

  /** Geschlossenes Schleusentor im Weg eines Schrittes von (x, y) nach (nx, y)? */
  blockingGate(x: number, y: number, nx: number): Gate | null {
    if (nx === x) return null;
    for (const gs of this.gateStates.values()) {
      if (gs.open) continue;
      const g = gs.gate;
      if (y < g.y0 - 0.01 || y > g.y1 + 0.01) continue;
      const a = x - g.gx;
      const b = nx - g.gx;
      if (a === 0) continue; // steht schon auf der Torlinie
      const zu = a * b < 0 || (Math.abs(b) < Math.abs(a) && Math.abs(b) < GATE_STANDOFF - 1e-9);
      if (zu) return g;
    }
    return null;
  }

  /**
   * Wenn der Schritt von `p` nach (nx, ny) auf ein geschlossenes Schleusentor zuläuft und über den Wartepunkt
   * (GATE_STANDOFF vor dem Tor) hinausgehen würde: welches?
   */
  private gateAhead(p: Person, nx: number, ny: number): GateState | null {
    const g = this.blockingGate(p.x, ny, nx);
    return g ? this.gateStates.get(g.id) ?? null : null;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    this.syncGates();
    for (const [k, id] of this.showerOwner) {
      const [w, i] = k.split(':').map(Number);
      if (i >= (layout.showers[w]?.length ?? 0)) {
        this.showerOwner.delete(k);
        const p = this.persons[id];
        if (p) p.showerSpot = null;
      }
    }
    // Hof/Bibliothek weg oder kleiner (Neues Spiel): Plätze, die es nicht mehr gibt, freigeben
    for (const [k, id] of this.spotOwner) {
      const [zone, i] = k.split(':');
      if (Number(i) >= (this.spotsOf(zone as HofZone | 'lesen').length)) {
        this.spotOwner.delete(k);
        const p = this.persons[id];
        if (p && (p.loc.kind === 'hof' || p.loc.kind === 'bib')) p.loc = { kind: 'gang', x: SPINE_X };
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

  /** Aufnahme aus der Simulation: wie viele Schalter besetzt sind und wie lange ein Häftling dort braucht */
  setIntake(open: number, seconds: number): void {
    this.intakeOpen = Math.max(1, Math.min(MAX_SCHALTER, Math.floor(open)));
    this.intakeSeconds = Math.max(1, seconds);
  }

  /** Wartende in der Aufnahme (Schlange + an den Schaltern), für Tests und Anzeige */
  get intakeWaiting(): { queue: number; atDesk: number } {
    return { queue: this.queue.length, atDesk: this.desks.filter((d) => d).length };
  }

  /** Tageszeit aus der Simulation: Essenszeit beginnt → alle bekommen Hunger und machen sich bald auf den Weg */
  setSchedule(next: Schedule): void {
    const mealStarts = next.meal && !this.schedule.meal;
    const nightStarts = next.night && !this.schedule.night;
    const showerStarts = !!next.shower && !this.schedule.shower;
    const riotStarts = !!next.riot && !this.schedule.riot;
    const phaseChanges = next.phase !== this.schedule.phase;
    this.schedule = { ...next, shower: !!next.shower, riot: !!next.riot };
    if (phaseChanges) for (const p of this.persons) p.choice = null;
    if (mealStarts || nightStarts || showerStarts || riotStarts || phaseChanges) {
      for (const p of this.persons) {
        if (mealStarts) p.ate = false;
        if (showerStarts) p.showered = false;
        if (p.path.length === 0) p.wait = Math.min(p.wait, p.rnd() * 3);
      }
    }
  }

  private spotsOf(zone: HofZone | 'lesen'): { x: number; y: number }[] {
    return this.layout.spots[zone];
  }

  private freeSpot(zone: HofZone | 'lesen', rnd: () => number): number | null {
    const n = this.spotsOf(zone).length;
    const free: number[] = [];
    for (let i = 0; i < n; i++) if (!this.spotOwner.has(`${zone}:${i}`)) free.push(i);
    return free.length ? free[Math.floor(rnd() * free.length)] : null;
  }

  private releaseSpot(p: Person): void {
    const loc = p.loc;
    for (const [k, id] of this.spotOwner) if (id === p.id) this.spotOwner.delete(k);
    void loc;
  }

  private bibFace(spot: { y: number }): Dir | undefined {
    const dy = spot.y - BIB_LANE_Y;
    return dy < -1.7 || (dy > 0 && dy < 1.7) ? 'SW' : 'NE';
  }

  /** Wege zwischen Zelle und Hof / Bibliothek – laufen durch den offenen Schiebeflügel auf freien Linien */
  private toFreizeit(p: Person, lane: number, spot: { x: number; y: number }, face?: Dir): Pt[] {
    const c = this.cellOf(p.cell);
    const gateY = c.laneY + 0.45;
    const start: Pt[] = p.loc.kind === 'zelle' ? this.chain(c, p.loc.node, 0) : [];
    return [
      ...start,
      { x: 0.4, y: c.laneY, z: 0 },
      { x: 0.4, y: gateY },
      { x: SPINE_X, y: gateY },
      { x: SPINE_X, y: lane },
      { x: spot.x, y: lane },
      { x: spot.x, y: spot.y, face },
    ];
  }

  private fromFreizeit(p: Person, lane: number, spot: { x: number; y: number }): Pt[] {
    const c = this.cellOf(p.cell);
    const gateY = c.laneY + 0.45;
    const bed = (2 + p.slot) as 2 | 3;
    return [
      { x: spot.x, y: lane },
      { x: SPINE_X, y: lane },
      { x: SPINE_X, y: gateY },
      { x: 0.4, y: gateY },
      { x: 0.4, y: c.laneY },
      this.nodePos(c, 0),
      ...this.chain(c, 0, bed),
    ];
  }

  /** Ist irgendwer in der Nähe (x, y)? Für Türen: solange jemand davor steht, bleiben sie offen. */
  anyoneNear(x: number, y: number, r: number): boolean {
    for (const p of this.everyone()) {
      if (p.delay > 0) continue;
      if (Math.abs(p.x - x) <= r && Math.abs(p.y - y) <= r) return true;
    }
    return false;
  }

  /** Läuft gerade jemand aktiv auf eine Tür (Mitte (cx, cy), Wandachse `axis`) zu bzw. hindurch? */
  anyoneCrossingDoor(cx: number, cy: number, axis: 'x' | 'y'): boolean {
    const check = (x: number, y: number, dir?: Dir, moving?: boolean) => {
      if (!moving) return false;
      if (axis === 'x') {
        if (dir !== 'SE' && dir !== 'NW') return false;
        return Math.abs(x - cx) <= 1.0 && Math.abs(y - cy) <= 0.55;
      }
      if (dir !== 'SW' && dir !== 'NE') return false;
      return Math.abs(y - cy) <= 1.0 && Math.abs(x - cx) <= 0.55;
    };
    for (const p of this.everyone()) {
      if (p.delay > 0) continue;
      if (check(p.x, p.y, p.dir, p.moving)) return true;
    }
    for (const w of this.extraWalkers) {
      if (check(w.x, w.y, w.dir, w.moving)) return true;
    }
    return false;
  }

  /**
   * Fahrzeuge, die jetzt losfahren sollen (Zahl der Fahrgäste je Fahrzeug). Setzt zurück.
   * Neue Leute steigen in das Fahrzeug, das gerade hält; ist es voll oder schon weg, kommt das nächste,
   * sobald die Straße wieder frei ist (nie zwei Fahrzeuge gleichzeitig am Tor).
   */
  takeVehicles(): number[] {
    const now = this.due.filter((d) => d.at <= this.clock);
    this.due = this.due.filter((d) => d.at > this.clock);
    return now.map((d) => d.passengers);
  }

  /** Plant für einen Neuzugang den Platz im Fahrzeug und gibt die Wartezeit bis zum Aussteigen zurück */
  private bookSeat(passengers: number): number {
    const b = this.batch;
    if (this.clock < b.arrive + HALT_JOIN && b.count < MAX_WALK_IN) {
      // steigt in das Fahrzeug, das gerade vorfährt oder hält
      const wait = Math.max(0, b.arrive - this.clock) + b.count * ARRIVAL_GAP;
      b.count++;
      return wait;
    }
    // neues Fahrzeug, sobald das letzte weg ist
    const start = Math.max(this.clock, b.leave);
    this.due.push({ at: start, passengers });
    this.batch = { arrive: start + ARRIVAL_LEAD, leave: start + ARRIVAL_LEAD + HALT_TOTAL, count: 1 };
    return start + ARRIVAL_LEAD - this.clock;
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
    const gateY = c.laneY + 0.45;
    const s = this.layout.seats[seat];
    const face: Dir = seat % 6 < 3 ? 'SW' : 'NE';
    const loc = p.loc;
    const start: Pt[] = loc.kind === 'zelle' ? this.chain(c, loc.node, 0) : [];
    return [
      ...start,
      { x: 0.4, y: c.laneY, z: 0 },
      { x: 0.4, y: gateY },
      { x: SPINE_X, y: gateY },
      { x: SPINE_X, y: KANTINE_DOOR_Y },
      { x: KANTINE_AISLE_X, y: KANTINE_DOOR_Y },
      { x: KANTINE_AISLE_X, y: s.y },
      { x: s.x, y: s.y, face },
    ];
  }

  /** Weg vom Kantinenplatz zurück ins eigene Bett */
  private fromCanteen(p: Person, seat: number): Pt[] {
    const c = this.cellOf(p.cell);
    const gateY = c.laneY + 0.45;
    const s = this.layout.seats[seat];
    const bed = (2 + p.slot) as 2 | 3;
    return [
      { x: KANTINE_AISLE_X, y: s.y },
      { x: KANTINE_AISLE_X, y: KANTINE_DOOR_Y },
      { x: SPINE_X, y: KANTINE_DOOR_Y },
      { x: SPINE_X, y: gateY },
      { x: 0.4, y: gateY },
      { x: 0.4, y: c.laneY },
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
      if (!initial && have - count <= MAX_WALK_IN) {
        // Läuft am Ende noch ein Neuzugang ein, stattdessen einen eingesessenen Zellen-Häftling entlassen
        for (let idx = have - 1; idx >= count; idx--) {
          const cand = this.persons[idx];
          const istNeuzugang = cand.delay > 0 || cand.zivil || cand.loc.kind === 'draussen' || cand.loc.kind === 'aufnahme';
          if (!istNeuzugang) continue;
          const k = this.persons.findIndex(
            (s, i) => i < count && !s.zivil && s.delay <= 0 && s.loc.kind === 'zelle',
          );
          if (k < 0) continue;
          const settled = this.persons[k];
          this.releaseSeat(settled);
          this.releaseShower(settled);
          this.releaseSpot(settled);
          const oldId = cand.id;
          cand.id = k;
          cand.cell = settled.cell;
          cand.slot = settled.slot;
          this.queue = this.queue.map((qid) => (qid === oldId ? k : qid));
          for (const d of this.desks) if (d && d.id === oldId) d.id = k;
          if (cand.dest?.kind === 'zelle' && cand.path.length > 0) {
            const cNew = this.cellOf(cand.cell);
            const bedNew = (2 + cand.slot) as 2 | 3;
            const gateY = cNew.laneY + 0.45;
            const tail: Pt[] = [
              { x: SPINE_X, y: gateY },
              { x: 0.4, y: gateY },
              { x: 0.4, y: cNew.laneY },
              this.nodePos(cNew, 0),
              ...this.chain(cNew, 0, bedNew),
            ];
            const spineIdx = cand.path.findIndex((pt) => pt.x === SPINE_X && pt.y !== NORD_LANE_O);
            if (spineIdx >= 0) {
              cand.path = [...cand.path.slice(0, spineIdx), ...tail];
              cand.dest = { kind: 'zelle', node: bedNew };
            } else if (cand.x < 0) {
              cand.path = [{ x: SPINE_X, y: cand.y }, ...tail];
              cand.dest = { kind: 'zelle', node: bedNew };
            }
          }
          this.persons[k] = cand;
          this.persons[idx] = settled;
        }
      }
      const gone = this.persons.slice(count);
      for (const p of gone) {
        this.releaseSeat(p);
        this.releaseShower(p);
        this.releaseSpot(p);
      }
      this.persons.length = count;
      // Entlassene laufen sichtbar zum eigenen Ausgang (nicht bei Massenentlassung/Laden)
      if (!initial && gone.length <= MAX_WALK_IN) {
        for (const p of gone) if (p.delay <= 0 && p.loc.kind !== 'draussen' && p.loc.kind !== 'aufnahme') this.leave(p);
      }
      return;
    }
    const fresh = count - have;
    for (let id = have; id < count; id++) {
      const walkIn = !initial && id >= count - Math.min(fresh, MAX_WALK_IN);
      const p = this.create(id);
      if (walkIn) this.arrive(p, this.bookSeat(Math.min(fresh, MAX_WALK_IN)));
      this.persons.push(p);
    }
  }

  /** Entlassene Personen, die noch zum Ausgang laufen (eigene Nummern ab 1000, damit sie sich nicht mit Neuen mischen) */
  leaving: Person[] = [];
  private leaveCount = 0;

  /**
   * Weg von der Zelle (am Gang) zum Hauptflur und nach Norden durch die Schleuse in den Querflur des Verwaltungsflügels.
   * Endet am Querflur vor der Tür der Umkleide (Osttür).
   */
  private zurUmkleide(c: CellGeom): Pt[] {
    const gateY = c.laneY + 0.45;
    return [
      { x: 0.4, y: c.laneY },
      { x: 0.4, y: gateY },
      { x: SPINE_X, y: gateY },
      { x: SPINE_X, y: NORD_LANE_O },
      { x: -5, y: NORD_LANE_O },
      { x: UMKLEIDE_DOOR_O, y: NORD_LANE_O },
    ];
  }

  /** In der Umkleide: Spinde an der Nordwand, Abgabe-Tresen an der Ostseite. Ausgang durch die Westtür in den Querflur. */
  private inUmkleide(abgabe: boolean, tag: 'umgezogen' | 'zivil'): Pt[] {
    const p: Pt[] = [{ x: UMKLEIDE_DOOR_O, y: -22.3 }];
    if (abgabe) p.push({ x: -5.3, y: -22.3, pause: 3.5, face: 'NE', tag: 'abgabe' });
    p.push({ x: -9, y: -22.3 }, { x: -9, y: -24.4, pause: 4.5, face: 'NE', tag });
    p.push({ x: -9, y: -22.3 }, { x: UMKLEIDE_DOOR_W, y: -22.3 }, { x: UMKLEIDE_DOOR_W, y: NORD_LANE_W });
    return p;
  }

  /** Zurück vom Querflur durch die Schleuse auf den Hauptflur (y = Nordlinie der Schleuse) */
  private zumHauptflur(fromX: number): Pt[] {
    return [{ x: fromX, y: NORD_LANE_O }, { x: -5, y: NORD_LANE_O }, { x: SPINE_X, y: NORD_LANE_O }];
  }

  /** Entlassung: aus der Zelle zur Umkleide (Zivil an), durch die Rückgabe zum eigenen Ausgang */
  private leave(p: Person): void {
    const c = this.cellOf(p.cell);
    p.id = 1000 + this.leaveCount++;
    // wer nicht ruhig in der Zelle liegt, wird an die Zellentür gesetzt (Darstellung, nicht Spiellogik)
    if (p.loc.kind !== 'zelle' || p.moving) {
      const d = this.nodePos(c, 0);
      p.x = d.x; p.y = d.y; p.z = 0;
      p.path = [];
      p.loc = { kind: 'zelle', node: 1 };
    }
    const node = p.loc.kind === 'zelle' ? p.loc.node : 1;
    const path: Pt[] = [...this.chain(c, node as 0 | 1 | 2 | 3, 0)];
    path.push(...this.zurUmkleide(c));
    path.push(...this.inUmkleide(false, 'zivil'));
    // zurück durch die Schleuse und den Hauptflur nach Süden zur Rückgabe
    path.push({ x: UMKLEIDE_DOOR_W, y: NORD_LANE_O }, ...this.zumHauptflur(UMKLEIDE_DOOR_W));
    path.push(
      { x: SPINE_X, y: RUECKGABE_LANE_Y },
      { x: -5.1, y: RUECKGABE_LANE_Y },
      { x: -5.1, y: 5.25, pause: 4, face: 'NE', tag: 'rueckgabe' },
      { x: -5.1, y: RUECKGABE_LANE_Y },
      { x: GATE_X + 0.7, y: RUECKGABE_LANE_Y },
      { x: EXIT_SPOT.x, y: EXIT_SPOT.y },
    );
    p.path = path;
    p.dest = null;
    p.delay = 0;
    p.zivil = false;
    this.leaving.push(p);
    if (this.leaving.length > MAX_WALK_IN * 2) this.leaving.shift();
  }

  private create(id: number): Person {
    const cell = Math.floor(id / BEDS_PER_CELL);
    const slot = id % BEDS_PER_CELL;
    const c = this.cellOf(cell);
    const node = (2 + slot) as 2 | 3;
    const at = this.nodePos(c, node);
    return {
      uid: this.nextUid++,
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
      choice: null,
      zivil: false,
      pause: 0,
      waiting: null,
      station: null,
    };
  }

  /**
   * Vom Schalter durch die Schleuse zum Hauptflur, nach Norden in den Verwaltungsflügel:
   * Abgabe der Sachen und Umziehen in der Umkleide, Krankencheck, dann zurück und zur eigenen Zelle.
   */
  private finishDesk(p: Person, fromX: number): void {
    const c = this.cellOf(p.cell);
    const gateY = c.laneY + 0.45;
    const path: Pt[] = [{ x: fromX, y: 1.5 }, { x: SPINE_X, y: 1.5 }, { x: SPINE_X, y: NORD_LANE_O }, { x: -5, y: NORD_LANE_O }, { x: UMKLEIDE_DOOR_O, y: NORD_LANE_O }];
    path.push(...this.inUmkleide(true, 'umgezogen'));
    // Krankenstation: Tür im Süden des Querflurs, Untersuchung direkt vor dem Arzt an der Liege
    path.push(
      { x: KRANK_DOOR_X, y: NORD_LANE_W },
      { x: KRANK_DOOR_X, y: -15 },
      { x: -18.5, y: -14.1, pause: 5.5, face: 'SW', tag: 'untersucht' },
      { x: KRANK_DOOR_X, y: -15 },
      { x: KRANK_DOOR_X, y: NORD_LANE_O },
      { x: -5, y: NORD_LANE_O },
      { x: SPINE_X, y: NORD_LANE_O },
      { x: SPINE_X, y: gateY },
      { x: 0.4, y: gateY },
      { x: 0.4, y: c.laneY },
    );
    path.push(this.nodePos(c, 0));
    const bed = (2 + p.slot) as 2 | 3;
    path.push(...this.chain(c, 0, bed));
    p.path = path;
    p.dest = { kind: 'zelle', node: bed };
    p.wait = 0;
  }

  /** Aufnahme: Schlange ordnen, freie Schalter besetzen, fertige Häftlinge weiterschicken */
  private updateIntake(dt: number): void {
    // wer neu in der Aufnahme steht (Weg zu Ende), reiht sich ein
    for (const p of this.persons) {
      if (p.loc.kind === 'aufnahme' && p.delay <= 0 && p.path.length === 0 && !this.queue.includes(p.id) && !this.desks.some((d) => d?.id === p.id)) {
        this.queue.push(p.id);
      }
    }
    this.queue = this.queue.filter((id) => this.persons[id]);
    // Schalter: Bearbeitung läuft, sobald der Häftling davorsteht
    this.desks.forEach((d, i) => {
      if (!d) return;
      const p = this.persons[d.id];
      if (!p) { this.desks[i] = null; return; }
      if (p.path.length > 0) return;
      p.moving = false;
      d.timer -= dt;
      if (d.timer <= 0) {
        this.desks[i] = null;
        this.finishDesk(p, SCHALTER_X0 + i * SCHALTER_PITCH);
      }
    });
    // freie, besetzte Schalter nehmen den Ersten aus der Schlange
    for (let i = 0; i < this.intakeOpen; i++) {
      if (this.desks[i] || this.queue.length === 0) continue;
      const id = this.queue.shift()!;
      const p = this.persons[id];
      const x = SCHALTER_X0 + i * SCHALTER_PITCH;
      p.path = [{ x: p.x, y: 1.1 }, { x, y: 1.1 }, { x, y: SCHALTER_STAND_Y }];
      this.desks[i] = { id, timer: this.intakeSeconds * (0.9 + p.rnd() * 0.2) };
    }
    // die Schlange rückt auf
    this.queue.forEach((id, k) => {
      const p = this.persons[id];
      const s = queueSpot(k);
      if (p.path.length === 0 && Math.abs(p.x - s.x) + Math.abs(p.y - s.y) > 0.05) p.path = [{ x: p.x, y: s.y }, { x: s.x, y: s.y }];
    });
  }

  /** Neuankömmling: am Tor auftauchen, in die Aufnahme laufen und sich anstellen */
  private arrive(p: Person, delay: number): void {
    p.x = SPAWN.x;
    p.y = SPAWN.y;
    p.z = 0;
    p.dir = 'SE';
    p.delay = delay;
    p.loc = { kind: 'draussen' };
    p.zivil = true;
    // erst zur Aufnahme: durch die Tür, in die Schlange; weiter geht es nach dem Schalter (`finishDesk`)
    p.path = [{ x: GATE_X - 1.5, y: 1 }, { x: GATE_X + 0.7, y: 1 }];
    p.dest = { kind: 'aufnahme' };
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
    this.clock += dt;
    this.updateIntake(dt);
    this.updateGates(dt);
    for (const p of this.leaving) {
      p.anim += dt;
      if (p.pause > 0) { p.pause -= dt; p.moving = false; if (p.pause <= 0) this.stationEnde(p); continue; }
      if (p.path.length > 0) this.walk(p, dt);
    }
    this.leaving = this.leaving.filter((p) => p.path.length > 0);
    for (const p of this.persons) {
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      p.anim += dt;
      if (p.pause > 0) { p.pause -= dt; p.moving = false; if (p.pause <= 0) this.stationEnde(p); continue; }
      if (p.path.length > 0) this.walk(p, dt);
      else if (p.loc.kind === 'aufnahme') p.moving = false; // wartet, die Aufnahme lenkt ihn
      else {
        p.moving = false;
        p.wait -= dt;
        if (p.wait <= 0) this.decide(p);
      }
    }
  }

  private walk(p: Person, dt: number): void {
    p.moving = true;
    p.waiting = null;
    let left = WALK_SPEED * (this.schedule.riot ? RIOT_SPEED : 1) * dt;
    while (left > 0 && p.path.length > 0) {
      const t = p.path[0];
      const dx = t.x - p.x;
      const dy = t.y - p.y;
      const dist = Math.abs(dx) + Math.abs(dy); // Wege sind achsenparallel
      if (dist < 1e-6) {
        if (t.z !== undefined) p.z = t.z;
        p.path.shift();
        if (t.pause) {
          // Station: stehen bleiben, zur Station schauen, danach geht es weiter
          p.pause = t.pause;
          p.station = t.tag ?? null;
          if (t.face) p.dir = t.face;
          p.moving = false;
          return;
        }
        if (t.face) p.dir = t.face;
        continue;
      }
      p.dir = dirFromGrid(dx, dy);
      let step = Math.min(left, dist);
      // Schleusentor im Weg? Dann bis kurz davor gehen und warten, bis es offen ist
      if (Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
        const gs = this.gateAhead(p, p.x + Math.sign(dx) * step, p.y);
        if (gs) {
          const stopX = gs.gate.gx + Math.sign(p.x - gs.gate.gx) * GATE_STANDOFF;
          const room = Math.abs(stopX - p.x) * (Math.sign(stopX - p.x) === Math.sign(dx) ? 1 : 0);
          step = Math.min(step, room);
          p.waiting = gs.gate.id;
          if (step <= 1e-6) {
            p.moving = false;
            return;
          }
        }
      }
      // Höhe gleitet auf dem Weg gleichmäßig zum Ziel (Leiter hoch / runter)
      if (t.z !== undefined) p.z += (t.z - p.z) * (step / dist);
      // erst die längere Achse (bei achsenparallelen Wegen ist eine Achse 0)
      if (Math.abs(dx) >= Math.abs(dy)) p.x += Math.sign(dx) * Math.min(step, Math.abs(dx));
      else p.y += Math.sign(dy) * Math.min(step, Math.abs(dy));
      left -= step;
      if (p.waiting) break;
    }
    if (p.path.length === 0) {
      p.moving = false;
      this.arrived(p);
    }
  }

  /** Station fertig: erst jetzt hat man sich umgezogen (Zivil weg bzw. wieder an) */
  private stationEnde(p: Person): void {
    if (p.station === 'umgezogen') p.zivil = false;
    if (p.station === 'zivil') p.zivil = true;
    p.station = null;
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
    const { meal, night, phase } = this.schedule;
    // Einschluss (Zellentüren zu): wie Nachtruhe – alle gehen in ihr Bett und bleiben dort
    const locked = night || phase === 'einschluss';
    const freizeit = !this.schedule.riot && (phase === 'freizeit' || phase === 'freizeitInnen');
    const bed = (2 + p.slot) as 2 | 3;

    // Hof / Bibliothek: bleiben, solange Freizeit ist, sonst zurück in die Zelle
    if (loc.kind === 'hof' || loc.kind === 'bib') {
      const stays = freizeit && (loc.kind === 'bib' || phase === 'freizeit');
      const lane = loc.kind === 'hof' ? HOF_LANE_Y : BIB_LANE_Y;
      const here = loc.kind === 'hof' ? this.spotsOf(loc.zone)[loc.spot] : this.spotsOf('lesen')[loc.spot];
      if (!stays) {
        p.path = this.fromFreizeit(p, lane, here);
        p.dest = { kind: 'zelle', node: bed };
        this.releaseSpot(p);
        return;
      }
      if (loc.kind === 'hof' && p.rnd() < 0.4) {
        // anderen Platz im Hof suchen (Herumstehen, Training wechseln)
        const zones = HOF_ZONES.filter((z) => this.spotsOf(z).length > 0);
        const zone = zones[Math.floor(p.rnd() * zones.length)];
        const spot = this.freeSpot(zone, p.rnd);
        if (spot !== null) {
          this.releaseSpot(p);
          this.spotOwner.set(`${zone}:${spot}`, p.id);
          const to = this.spotsOf(zone)[spot];
          p.path = [{ x: here.x, y: lane }, { x: to.x, y: lane }, { x: to.x, y: to.y, face: zone === 'sitz' ? 'SW' : undefined }];
          p.dest = { kind: 'hof', zone, spot };
          return;
        }
      }
      p.wait = 4 + p.rnd() * 8;
      return;
    }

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
    // Freizeit: Hof (nur am Nachmittag), Bibliothek oder in der Zelle bleiben – jeder entscheidet einmal pro Freizeit
    if (freizeit && (loc.kind === 'zelle' || loc.kind === 'gang')) {
      if (p.choice === null) {
        const hofOk = phase === 'freizeit' && HOF_ZONES.some((z) => this.spotsOf(z).length > 0);
        const bibOk = this.spotsOf('lesen').length > 0;
        const pool: ('zelle' | 'hof' | 'bib')[] = ['zelle', 'zelle'];
        if (hofOk) pool.push('hof', 'hof', 'hof');
        if (bibOk) pool.push('bib', 'bib');
        p.choice = pool[Math.floor(p.rnd() * pool.length)];
      }
      if (p.choice === 'hof') {
        const zones = HOF_ZONES.filter((z) => this.spotsOf(z).length > 0);
        const zone = zones[Math.floor(p.rnd() * zones.length)];
        const spot = zone ? this.freeSpot(zone, p.rnd) : null;
        if (spot !== null) {
          this.spotOwner.set(`${zone}:${spot}`, p.id);
          p.path = this.toFreizeit(p, HOF_LANE_Y, this.spotsOf(zone)[spot], zone === 'sitz' ? 'SW' : undefined);
          p.dest = { kind: 'hof', zone, spot };
          return;
        }
      } else if (p.choice === 'bib') {
        const spot = this.freeSpot('lesen', p.rnd);
        if (spot !== null) {
          this.spotOwner.set(`lesen:${spot}`, p.id);
          const pos = this.spotsOf('lesen')[spot];
          p.path = this.toFreizeit(p, BIB_LANE_Y, pos, this.bibFace(pos));
          p.dest = { kind: 'bib', spot };
          return;
        }
      }
      // Kein Platz mehr oder „Zelle bleiben“: normal weiter (in der Zelle herumlaufen)
    }
    // Nachtruhe und Einschluss: ab ins eigene Bett und dort bleiben
    if (locked) {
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
  /** Welche Runde die Route gerade ist (wechselt erst, wenn die Wache im Wachraum ist) */
  mode: 'streife' | 'hof';
  /** Index des nächsten Punkts */
  next: number;
  step: 1 | -1;
  wait: number;
  /** Wartet vor diesem geschlossenen Schleusentor (`Gate.id`) */
  waiting: string | null;
}

/**
 * Wachen gehen ihre Runde: vom Wachraum durch die Aufnahme in den Querflur und den Gang
 * „ihres“ Blocks entlang bis zu den Duschen – und zurück. Reine Darstellung.
 */
export class Patrol {
  guards: Guard[] = [];
  private layout: Layout;
  private crowd: Crowd | null = null;
  /** Wunsch: In der Freizeit gehen die Wachen mit in den Hof (jede zweite, mindestens eine) */
  private wantHof = false;

  attachCrowd(crowd: Crowd): void {
    this.crowd = crowd;
    crowd.registerWatchers(this.guards);
  }

  setHofDuty(on: boolean): void {
    this.wantHof = on;
  }

  private modeFor(id: number): 'streife' | 'hof' {
    return this.wantHof && id % 2 === 0 ? 'hof' : 'streife';
  }

  constructor(layout: Layout) {
    this.layout = layout;
  }

  setLayout(layout: Layout): void {
    this.layout = layout;
    for (const g of this.guards) {
      g.route = this.routeFor(g.id, g.mode);
      g.next = Math.min(g.next, g.route.length - 1);
    }
  }

  private routeFor(id: number, mode: 'streife' | 'hof' = 'streife'): Pt[] {
    const wing = id % Math.max(1, this.layout.wings);
    const laneY = wing * WING_PITCH + 1.5;
    // Wärterbüro → Querflur → Schleuse → Hauptflur
    const bis: Pt[] = [
      { x: WACHRAUM_SPOT.x, y: WACHRAUM_SPOT.y },
      { x: WACHRAUM_SPOT.x, y: NORD_LANE_O },
      { x: SPINE_X, y: NORD_LANE_O },
    ];
    if (mode === 'hof') return [...bis, { x: SPINE_X, y: HOF_LANE_Y }, { x: 14, y: HOF_LANE_Y }];
    return [...bis, { x: SPINE_X, y: laneY }, { x: WING_LEN - 0.5, y: laneY }];
  }

  sync(count: number): void {
    this.guards.length = Math.min(this.guards.length, count);
    for (let id = this.guards.length; id < count; id++) {
      const route = this.routeFor(id);
      this.guards.push({ id, x: route[0].x, y: route[0].y, dir: 'SE', moving: false, anim: id * 0.3, route, mode: 'streife', next: 1, step: 1, wait: id * 2.5, waiting: null });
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
      g.waiting = null;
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
            // Im Wachraum (Anfang der Route) darf die Runde wechseln: Hof in der Freizeit, sonst Streife
            if (g.next === 0 && g.mode !== this.modeFor(g.id)) {
              g.mode = this.modeFor(g.id);
              g.route = this.routeFor(g.id, g.mode);
            }
          }
          g.next += g.step;
          if (g.wait > 0) break;
          continue;
        }
        g.dir = dirFromGrid(dx, dy);
        let step = Math.min(left, dist);
        if (this.crowd && Math.abs(dx) >= Math.abs(dy) && dx !== 0) {
          const gate = this.crowd.blockingGate(g.x, g.y, g.x + Math.sign(dx) * step);
          if (gate) {
            const stopX = gate.gx + Math.sign(g.x - gate.gx) * GATE_STANDOFF;
            const room = Math.abs(stopX - g.x) * (Math.sign(stopX - g.x) === Math.sign(dx) ? 1 : 0);
            step = Math.min(step, room);
            g.waiting = gate.id;
            if (step <= 1e-6) {
              g.moving = false;
              break;
            }
          }
        }
        if (Math.abs(dx) >= Math.abs(dy)) g.x += Math.sign(dx) * Math.min(step, Math.abs(dx));
        else g.y += Math.sign(dy) * Math.min(step, Math.abs(dy));
        left -= step;
        if (g.waiting) break;
      }
    }
  }
}
