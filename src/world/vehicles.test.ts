import { describe, expect, it } from 'vitest';
import { Crowd, ARRIVAL_LEAD, MAX_WALK_IN } from './crowd';
import { buildLayout, SPAWN } from './layout';
import { BUS_AB, Fleet, HALT_SECONDS, stopY, vehicleKindFor, VEHICLE_LEN } from './vehicles';

const run = (f: Fleet, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) f.update(0.1);
};

describe('Fahrzeuge', () => {
  it('Bus ab 3 Neuen, sonst Polizeiauto', () => {
    expect(vehicleKindFor(BUS_AB)).toBe('bus');
    expect(vehicleKindFor(BUS_AB - 1)).toBe('polizeiauto');
  });

  it('fährt an, hält vor der Aussteigestelle und fährt wieder weg', () => {
    const f = new Fleet();
    const v = f.spawn('bus');
    run(f, 20);
    expect(v.state === 'halt' || v.state === 'abfahrt').toBe(true);
    // die Mitte des Fahrzeugs steht genau auf Höhe der Aussteigestelle
    expect(stopY('bus') + VEHICLE_LEN.bus / 2).toBeCloseTo(SPAWN.y, 5);
    run(f, HALT_SECONDS + 30);
    expect(f.vehicles).toHaveLength(0);
  });

  it('kommt rechtzeitig an: der erste steigt erst aus, wenn das Fahrzeug steht', () => {
    const f = new Fleet();
    const v = f.spawn('bus');
    run(f, ARRIVAL_LEAD);
    expect(v.state).not.toBe('anfahrt');
  });
});

describe('Ankunft mit Fahrzeug', () => {
  const tick = (c: Crowd, seconds: number) => {
    for (let t = 0; t < seconds; t += 0.1) c.update(0.1);
  };

  it('Neuzugänge lösen ein Fahrzeug aus (höchstens MAX_WALK_IN), geladene Spielstände nicht', () => {
    const c = new Crowd(buildLayout(8));
    c.sync(4, true);
    expect(c.takeVehicles()).toEqual([]);
    c.sync(20);
    expect(c.takeVehicles()).toEqual([MAX_WALK_IN]);
    expect(c.takeVehicles()).toEqual([]);
  });

  it('wer kurz nach dem Fahrzeug ankommt, steigt in dasselbe', () => {
    const c = new Crowd(buildLayout(8));
    c.sync(0, true);
    c.sync(1);
    tick(c, 1);
    c.sync(2);
    expect(c.takeVehicles()).toEqual([1]);
  });

  it('ein volles Fahrzeug und ein weiteres Fahrzeug fahren nie gleichzeitig', () => {
    const c = new Crowd(buildLayout(8));
    c.sync(0, true);
    c.sync(MAX_WALK_IN);
    c.sync(MAX_WALK_IN + 3); // Fahrzeug 1 ist voll → Fahrzeug 2
    const first = c.takeVehicles();
    expect(first).toEqual([MAX_WALK_IN]);
    expect(c.takeVehicles()).toEqual([]);
    tick(c, ARRIVAL_LEAD + 14 + 0.5);
    expect(c.takeVehicles()).toEqual([3]);
  });

  it('die ersten Figuren tauchen erst nach der Anfahrtszeit auf', () => {
    const c = new Crowd(buildLayout(8));
    c.sync(0, true);
    c.sync(2);
    expect(c.persons.every((p) => p.delay >= ARRIVAL_LEAD)).toBe(true);
  });
});
