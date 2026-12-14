/**
 * Fahrzeuge, die Neuzugänge bringen (Gefangenenbus oder Polizeiauto).
 *
 * Reine Darstellung wie das Gewusel (Leitprinzip 1): Die Simulation sagt nur „so viele Neue“, hier fährt
 * ein Fahrzeug auf der Straße vor dem Tor vor, hält, die Leute steigen aus (das erledigt `Crowd`),
 * dann fährt es wieder weg. Reine Logik ohne PixiJS/DOM, damit testbar.
 */
import { SPAWN, STRASSE_SPUR_X } from './layout';

export type VehicleKind = 'bus' | 'polizeiauto';

/** Länge der Fahrzeuge in Kacheln (Breite ist immer 2) */
export const VEHICLE_LEN: Record<VehicleKind, number> = { bus: 4, polizeiauto: 3 };
/** Ab so vielen Neuen kommt der Bus, sonst das Polizeiauto */
export const BUS_AB = 3;
/** Wo die Fahrzeuge anfangen (y der Hinterkante) und wo sie verschwinden */
export const VEHICLE_START_Y = -40;
export const VEHICLE_END_Y = 40;
const TOP_SPEED = 9;
/** So lange hält das Fahrzeug (Sekunden), damit alle aussteigen können */
export const HALT_SECONDS = 9;

export interface Vehicle {
  id: number;
  kind: VehicleKind;
  /** Linke Kante (x) und hintere Kante (y) der Grundfläche in Kacheln */
  x: number;
  y: number;
  state: 'anfahrt' | 'halt' | 'abfahrt';
  /** Sekunden im aktuellen Zustand */
  t: number;
}

/** Wo (Hinterkante y) das Fahrzeug hält: die Mitte steht auf Höhe der Aussteigestelle */
export function stopY(kind: VehicleKind): number {
  return SPAWN.y - VEHICLE_LEN[kind] / 2;
}

export function vehicleKindFor(passengers: number): VehicleKind {
  return passengers >= BUS_AB ? 'bus' : 'polizeiauto';
}

export class Fleet {
  vehicles: Vehicle[] = [];
  private nextId = 0;

  /** Neues Fahrzeug losschicken. Läuft schon eins, reiht es sich dahinter ein (fährt erst los, wenn die Straße frei ist). */
  spawn(kind: VehicleKind): Vehicle {
    const v: Vehicle = { id: this.nextId++, kind, x: STRASSE_SPUR_X - 1, y: VEHICLE_START_Y, state: 'anfahrt', t: 0 };
    this.vehicles.push(v);
    return v;
  }

  update(dtRaw: number): void {
    const dt = Math.min(Math.max(dtRaw, 0), 0.25);
    for (const v of this.vehicles) {
      v.t += dt;
      if (v.state === 'anfahrt') {
        const dist = stopY(v.kind) - v.y;
        const speed = Math.max(1.2, Math.min(TOP_SPEED, dist * 2));
        v.y = Math.min(stopY(v.kind), v.y + speed * dt);
        if (v.y >= stopY(v.kind) - 1e-6) {
          v.y = stopY(v.kind);
          v.state = 'halt';
          v.t = 0;
        }
      } else if (v.state === 'halt') {
        if (v.t >= HALT_SECONDS) {
          v.state = 'abfahrt';
          v.t = 0;
        }
      } else {
        v.y += Math.min(TOP_SPEED, 1 + v.t * 4) * dt;
      }
    }
    this.vehicles = this.vehicles.filter((v) => v.y < VEHICLE_END_Y);
  }
}
