import { describe, expect, it } from 'vitest';
import { Crowd, ARRIVAL_LEAD, MAX_WALK_IN } from './crowd';
import { buildLayout, MAUER_X0, TOR_W, TOR_Y } from './layout';
import { BUS_AB, Fleet, HALT_POINT, HALT_SECONDS, vehicleKindFor } from './vehicles';

const run = (f: Fleet, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) f.update(0.1);
};

describe('Fahrzeuge', () => {
  it('Bus ab 3 Neuen, sonst Polizeiauto', () => {
    expect(vehicleKindFor(BUS_AB)).toBe('bus');
    expect(vehicleKindFor(BUS_AB - 1)).toBe('polizeiauto');
  });

  it('fährt durchs Tor in den Hof, hält vor der Aufnahme, wendet und fährt wieder weg', () => {
    const f = new Fleet();
    const v = f.spawn('bus');
    run(f, 20);
    expect(v.state === 'halt' || v.state === 'abfahrt').toBe(true);
    // beim Halt steht der Bus im Hof, östlich vom Tor und westlich der Aufnahme
    expect(HALT_POINT.x).toBeGreaterThan(MAUER_X0);
    expect(HALT_POINT.x).toBeLessThan(-8);
    // fährt nach Osten (+x) in den Hof
    expect(HALT_POINT.heading).toBeCloseTo(Math.PI / 2, 0);
    run(f, HALT_SECONDS + 40);
    expect(f.vehicles).toHaveLength(0);
  });

  it('der Bus bleibt auf der Straße und im Hof und fährt nie durch die Mauer', () => {
    const f = new Fleet();
    const v = f.spawn('bus');
    for (let t = 0; t < 70; t += 0.1) {
      f.update(0.1);
      if (v.x > MAUER_X0 - 1 && v.x < MAUER_X0 + 1) {
        // am Tor: nur zwischen den Torpfosten (Bus ist zwei Kacheln breit)
        expect(v.y).toBeGreaterThanOrEqual(TOR_Y);
        expect(v.y).toBeLessThanOrEqual(TOR_Y + TOR_W);
      }
    }
  });

  it('kommt rechtzeitig an: der erste steigt erst aus, wenn das Fahrzeug steht', () => {
    const f = new Fleet();
    const v = f.spawn('bus');
    run(f, ARRIVAL_LEAD);
    expect(v.state).not.toBe('anfahrt');
  });

  it('hält westlich der Haltelinie und fährt beim Wenden nie in die Aufnahme-Absperrung', () => {
    expect(HALT_POINT.x).toBeLessThan(-12.4);
    const f = new Fleet();
    const v = f.spawn('bus');
    for (let t = 0; t < 70; t += 0.1) {
      f.update(0.1);
      expect(v.x > -12.2 && v.y >= -0.5 && v.y <= 2.6, `Punkt (${v.x.toFixed(2)}, ${v.y.toFixed(2)}) in Absperrung`).toBe(false);
    }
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
