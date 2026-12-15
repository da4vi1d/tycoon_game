/**
 * Fahrzeuge, die Neuzugänge bringen (Gefangenenbus oder Polizeiauto).
 *
 * Reine Darstellung wie das Gewusel (Leitprinzip 1): Die Simulation sagt nur „so viele Neue“, hier fährt
 * ein Fahrzeug auf der Straße vor, durch das Tor in den Fahrzeughof, hält vor der Aufnahme, die Leute
 * steigen aus (das erledigt `Crowd`), dann wendet es im Hof und fährt durch dasselbe Tor wieder weg.
 * Reine Logik ohne DOM, damit testbar.
 */
import { STRASSE_SPUR_X, MAUER_X0, TOR_Y } from './layout';

export type VehicleKind = 'bus' | 'polizeiauto';

/** Länge der Fahrzeuge in Kacheln (Breite ist immer 2) */
export const VEHICLE_LEN: Record<VehicleKind, number> = { bus: 4, polizeiauto: 3 };
/** Ab so vielen Neuen kommt der Bus, sonst das Polizeiauto */
export const BUS_AB = 3;
/** Wo die Fahrzeuge auf der Straße anfangen (y) und wann sie weg sind */
export const VEHICLE_START_Y = -16;
export const VEHICLE_END_Y = 24;
const TOP_SPEED = 9;
/** So lange hält das Fahrzeug (Sekunden), damit alle aussteigen können */
export const HALT_SECONDS = 9;

interface Pt {
  x: number;
  y: number;
}

/** Spur im Hof: hinein in der oberen, hinaus in der unteren Hälfte des vier Kacheln breiten Tors */
const LANE_IN = TOR_Y + 1;
const LANE_OUT = TOR_Y + 3;
/** Halteposition (Mitte des Fahrzeugs): vor Haltelinie und Absperrung */
export const HALT_X = -15.5;

/** Stützpunkte der Anfahrt: Straße → Tor → Halt */
const IN_ROUTE: Pt[] = [
  { x: STRASSE_SPUR_X, y: VEHICLE_START_Y },
  { x: STRASSE_SPUR_X, y: -6 },
  { x: STRASSE_SPUR_X + 0.6, y: -2.5 },
  { x: STRASSE_SPUR_X + 2.2, y: LANE_IN - 0.9 },
  { x: MAUER_X0 + 0.5, y: LANE_IN },
  { x: HALT_X - 2.5, y: LANE_IN },
  { x: HALT_X, y: LANE_IN },
];
/** Stützpunkte der Abfahrt: westlich der Haltelinie wenden, durch das Tor hinaus auf die Straße */
const OUT_ROUTE: Pt[] = [
  { x: HALT_X, y: LANE_IN },
  { x: HALT_X + 1.8, y: LANE_IN + 0.3 },
  { x: HALT_X + 2.3, y: LANE_IN + 2.2 },
  { x: HALT_X + 1.5, y: LANE_IN + 4.8 },
  { x: HALT_X - 1.5, y: LANE_IN + 6.5 },
  { x: HALT_X - 5, y: LANE_OUT + 4.5 },
  { x: HALT_X - 7.5, y: LANE_OUT + 0.8 },
  { x: MAUER_X0 + 2, y: LANE_OUT },
  { x: MAUER_X0 - 1.5, y: LANE_OUT },
  { x: STRASSE_SPUR_X + 0.8, y: LANE_OUT + 1.8 },
  { x: STRASSE_SPUR_X, y: LANE_OUT + 5 },
  { x: STRASSE_SPUR_X, y: VEHICLE_END_Y },
];

/** Gleichmäßig verteilte Punkte auf einer glatten Kurve (Catmull-Rom) mit Weglängen */
function sample(pts: Pt[]): { p: Pt[]; s: number[] } {
  const out: Pt[] = [];
  const get = (i: number) => pts[Math.max(0, Math.min(pts.length - 1, i))];
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)];
    const steps = Math.max(2, Math.ceil(Math.hypot(c.x - b.x, c.y - b.y) / 0.25));
    for (let k = 0; k < steps; k++) {
      const t = k / steps;
      const f = (p0: number, p1: number, p2: number, p3: number) =>
        0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t);
      out.push({ x: f(a.x, b.x, c.x, d.x), y: f(a.y, b.y, c.y, d.y) });
    }
  }
  out.push(pts[pts.length - 1]);
  const s = [0];
  for (let i = 1; i < out.length; i++) s.push(s[i - 1] + Math.hypot(out[i].x - out[i - 1].x, out[i].y - out[i - 1].y));
  return { p: out, s };
}

const IN = sample(IN_ROUTE);
const OUT = sample(OUT_ROUTE);
export const ROUTE_IN_LENGTH = IN.s[IN.s.length - 1];
export const ROUTE_OUT_LENGTH = OUT.s[OUT.s.length - 1];

/** Punkt und Fahrtrichtung (Winkel von +y nach +x, passend zur 3D-Drehung um die Hochachse) bei Weglänge `d` */
function at(r: { p: Pt[]; s: number[] }, d: number): { x: number; y: number; heading: number } {
  const total = r.s[r.s.length - 1];
  const dd = Math.max(0, Math.min(total, d));
  let i = 1;
  while (i < r.s.length - 1 && r.s[i] < dd) i++;
  const a = r.p[i - 1];
  const b = r.p[i];
  const len = r.s[i] - r.s[i - 1] || 1;
  const f = (dd - r.s[i - 1]) / len;
  // Richtung aus einem etwas längeren Stück glätten
  const j = Math.min(r.p.length - 1, i + 2);
  const k = Math.max(0, i - 3);
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, heading: Math.atan2(r.p[j].x - r.p[k].x, r.p[j].y - r.p[k].y) };
}

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  /** Mitte des Fahrzeugs in Kacheln */
  x: number;
  y: number;
  /** Fahrtrichtung (Winkel von +y nach +x) */
  heading: number;
  state: 'anfahrt' | 'halt' | 'abfahrt';
  /** Sekunden im aktuellen Zustand */
  t: number;
  /** Weg auf der aktuellen Route */
  dist: number;
}

export function vehicleKindFor(passengers: number): VehicleKind {
  return passengers >= BUS_AB ? 'bus' : 'polizeiauto';
}

/** Steht das Fahrzeug gerade im Hof oder am Tor (Tor soll offen sein)? */
export function nearGate(v: Vehicle): boolean {
  return v.x > MAUER_X0 - 6 && v.x < MAUER_X0 + 7 && v.y > TOR_Y - 12 && v.y < TOR_Y + 12;
}

export class Fleet {
  vehicles: Vehicle[] = [];
  private nextId = 0;

  /** Neues Fahrzeug losschicken (Fahrplan und Wartezeit regelt `Crowd`, nie zwei Fahrzeuge gleichzeitig). */
  spawn(kind: VehicleKind): Vehicle {
    const start = at(IN, 0);
    const v: Vehicle = { id: this.nextId++, kind, x: start.x, y: start.y, heading: start.heading, state: 'anfahrt', t: 0, dist: 0 };
    this.vehicles.push(v);
    return v;
  }

  update(dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0), 0.25);
    for (const v of this.vehicles) {
      v.t += dt;
      if (v.state === 'anfahrt') {
        const rest = ROUTE_IN_LENGTH - v.dist;
        const speed = Math.max(1.2, Math.min(TOP_SPEED, rest * 1.5));
        v.dist = Math.min(ROUTE_IN_LENGTH, v.dist + speed * dt);
        if (v.dist >= ROUTE_IN_LENGTH - 1e-6) {
          v.state = 'halt';
          v.t = 0;
        }
        Object.assign(v, at(IN, v.dist));
      } else if (v.state === 'halt') {
        Object.assign(v, at(IN, ROUTE_IN_LENGTH));
        if (v.t >= HALT_SECONDS) {
          v.state = 'abfahrt';
          v.t = 0;
          v.dist = 0;
        }
      } else {
        // langsam anfahren und im Hof nicht rasen
        const inYard = v.x > MAUER_X0;
        const speed = Math.min(inYard ? 3.2 : TOP_SPEED, 1 + v.t * 3);
        v.dist = Math.min(ROUTE_OUT_LENGTH, v.dist + speed * dt);
        Object.assign(v, at(OUT, v.dist));
      }
    }
    this.vehicles = this.vehicles.filter((v) => !(v.state === 'abfahrt' && v.dist >= ROUTE_OUT_LENGTH - 1e-6));
  }
}

/** Fahrzeugmitte beim Halt (Aussteigestelle liegt daneben bei SPAWN) */
export const HALT_POINT = at(IN, ROUTE_IN_LENGTH);
