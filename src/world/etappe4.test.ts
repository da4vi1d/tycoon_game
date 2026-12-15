import { describe, expect, it } from 'vitest';
import { Crowd } from './crowd';
import { AUSGABE_Y, BIB_LANE_Y, buildLayout, edgeKey, KANTINE_DOOR_Y, MAX_TABLES } from './layout';

/** Etappe 4: Küche + Kantine (Nordosten), Hof nur mit Maschendraht, Bibliothek im Westen – alle drei hinter Schleusen */
describe('Etappe 4: Kantine, Küche, Hof, Bibliothek', () => {
  const L = buildLayout(12, MAX_TABLES, { hof: { sitz: true, basket: true, gym: true }, bibliothek: 2 });

  it('Küche und Kantine sind getrennte Räume, nur die Durchreiche ist offen; die Köche stehen in der Küche', () => {
    expect(L.roomAt(6, -17)?.type).toBe('kueche');
    expect(L.roomAt(6, -10)?.type).toBe('kantine');
    const walls = new Set(L.wallEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)));
    for (let gx = 4; gx < 12; gx++) expect(walls.has(edgeKey(gx, AUSGABE_Y, 'y')), `Durchreiche x=${gx}`).toBe(false);
    expect(walls.has(edgeKey(2, AUSGABE_Y, 'y'))).toBe(true);
    expect(L.cookSpots).toHaveLength(5);
    for (const s of L.cookSpots) expect(L.roomAt(s.x, s.y)?.type).toBe('kueche');
  });

  it('der Hof hat nach draußen keine Betonwand, sondern nur Zaun (Kanten zum Gelände)', () => {
    const hofKanten = L.wallEdges.filter((e) => e.a === 'hof' || e.b === 'hof');
    const nachDraussen = hofKanten.filter((e) => !e.a || !e.b);
    expect(nachDraussen.length).toBeGreaterThan(20);
    // alle Hof-Spots und -Möbel liegen im Hof
    for (const s of [...L.spots.sitz, ...L.spots.platz, ...L.spots.gym]) expect(L.roomAt(s.x, s.y)?.type).toBe('hof');
  });

  it('die drei Schleusen liegen am Hauptflur und haben je zwei Tore, die zur Linie des Weges passen', () => {
    for (const [paar, laneY] of [['kant', KANTINE_DOOR_Y], ['bib', BIB_LANE_Y]] as const) {
      const o = L.gates.find((g) => g.id === `${paar}-o`)!;
      const w = L.gates.find((g) => g.id === `${paar}-w`)!;
      expect(o.partner).toBe(w.id);
      for (const g of [o, w]) {
        expect(laneY).toBeGreaterThan(g.y0);
        expect(laneY).toBeLessThan(g.y1);
      }
    }
  });

  it('Kantinen-Schleuse steht zum Essen offen, sonst zu; Bibliothek in der Freizeit', () => {
    const c = new Crowd(L);
    c.sync(8, true);
    for (const p of c.persons) { p.x = -1; p.y = -8.5; p.delay = 0; p.path = []; }
    c.setSchedule({ meal: false, night: false, phase: 'arbeit' });
    c.update(0.1);
    expect(c.gateOpen('kant-w')).toBe(false);
    c.setSchedule({ meal: true, night: false, phase: 'essen' });
    c.update(0.1);
    expect(c.gateOpen('kant-w')).toBe(true);
    expect(c.gateOpen('bib-o')).toBe(false);
    c.setSchedule({ meal: false, night: false, phase: 'freizeit' });
    c.update(0.1);
    expect(c.gateOpen('bib-o')).toBe(true);
    for (const p of c.persons) { p.x = 10; p.y = 1; p.path = []; }
    c.setSchedule({ meal: false, night: true, phase: 'nachtruhe' });
    for (let t = 0; t < 40; t += 0.1) c.update(0.1);
    expect(c.gateOpen('bib-o')).toBe(false);
    expect(c.gateOpen('kant-w')).toBe(false);
  });
});
