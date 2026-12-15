import { describe, expect, it } from 'vitest';
import { Crowd, GATE_BUZZ, Patrol, type Person } from './crowd';
import { buildLayout, NORD_LANE_O } from './layout';

/** Stellt eine Person an einen Ort und schickt sie auf den Weg (ohne die Aufnahme zu durchlaufen) */
function los(p: Person, x: number, y: number, path: { x: number; y: number }[]): void {
  p.x = x; p.y = y; p.z = 0; p.delay = 0;
  p.loc = { kind: 'gang', x: 0 };
  p.path = path;
  p.dest = null;
}

describe('Schleusen (funktional)', () => {
  const L = buildLayout(4);
  const offen = (c: Crowd, id: string) => c.gateOpen(id);

  it('jede Schleuse hat zwei Tore, die sich gegenseitig kennen, und je ein festes Gitter plus Schiebeflügel', () => {
    for (const id of ['nord', 'sued', 'hof', 'kant', 'bib']) {
      const a = L.gates.find((g) => g.id.startsWith(id) && g.id.endsWith('o'))!;
      const b = L.gates.find((g) => g.id.startsWith(id) && g.id.endsWith('w'))!;
      expect(a.partner).toBe(b.id);
      expect(b.partner).toBe(a.id);
    }
    const bw = L.gates.find((g) => g.id === 'block-0-w')!;
    const bo = L.gates.find((g) => g.id === 'block-0')!;
    expect(bw.partner).toBe(bo.id);
    expect(bo.partner).toBe(bw.id);
  });

  it('wer vor einem geschlossenen Tor steht, wartet – bis es nach dem Summer aufgeht', () => {
    const c = new Crowd(L);
    c.sync(2, true);
    c.setSchedule({ meal: false, night: false, phase: 'arbeit' });
    const p = c.persons[0];
    los(p, -1, NORD_LANE_O, [{ x: -6, y: NORD_LANE_O }]);
    // erstes Tor (x = −2): Wartepunkt knapp davor
    let t = 0;
    while (t < 0.6 && p.path.length) { c.update(0.05); t += 0.05; }
    expect(offen(c, 'nord-o')).toBe(false);
    expect(p.waiting).toBe('nord-o');
    expect(p.x).toBeGreaterThan(-2);
    expect(p.x).toBeLessThan(-1.3);
    // nach dem Summer geht das Tor auf und er kommt hindurch, wartet am zweiten Tor und kommt zuletzt auch dort durch
    let sawWaitAtSecond = false;
    while (t < 20 && p.path.length) {
      c.update(0.05);
      t += 0.05;
      if (p.waiting === 'nord-w') sawWaitAtSecond = true;
      expect(offen(c, 'nord-o') && offen(c, 'nord-w'), `beide Tore offen bei t=${t.toFixed(2)}`).toBe(false);
    }
    expect(sawWaitAtSecond).toBe(true);
    expect(p.path).toHaveLength(0);
    expect(p.x).toBeCloseTo(-6);
    expect(t).toBeGreaterThan(2 * GATE_BUZZ);
  });

  it('die Tore schließen wieder, wenn niemand mehr davor steht', () => {
    const c = new Crowd(L);
    c.sync(1, true);
    c.setSchedule({ meal: false, night: false, phase: 'arbeit' });
    los(c.persons[0], -1, NORD_LANE_O, [{ x: -6, y: NORD_LANE_O }]);
    for (let t = 0; t < 30; t += 0.05) c.update(0.05);
    expect(offen(c, 'nord-o')).toBe(false);
    expect(offen(c, 'nord-w')).toBe(false);
  });

  it('mehrere Wartende: nie beide Tore einer Schleuse zugleich offen, alle kommen durch', () => {
    const c = new Crowd(L);
    c.sync(6, true);
    c.setSchedule({ meal: false, night: false, phase: 'arbeit' });
    // drei von Osten, drei von Westen
    for (let i = 0; i < 3; i++) los(c.persons[i], -1 + i * 0.6, NORD_LANE_O, [{ x: -6, y: NORD_LANE_O }]);
    for (let i = 3; i < 6; i++) los(c.persons[i], -7 - (i - 3) * 0.6, NORD_LANE_O, [{ x: -1, y: NORD_LANE_O }]);
    for (let t = 0; t < 120 && c.persons.slice(0, 6).some((p) => p.path.length); t += 0.05) {
      c.update(0.05);
      expect(offen(c, 'nord-o') && offen(c, 'nord-w')).toBe(false);
    }
    for (const p of c.persons.slice(0, 6)) expect(p.path).toHaveLength(0);
    expect(c.persons.slice(0, 3).every((p) => p.x < -5)).toBe(true);
    expect(c.persons.slice(3, 6).every((p) => p.x > -2)).toBe(true);
  });

  it('zu Essenszeiten stehen die Tore der Zellenblöcke offen, solange jemand in der Nähe ist – die Schleuse zum Verwaltungsflügel bleibt zu', () => {
    const c = new Crowd(L);
    c.sync(4, true);
    c.setSchedule({ meal: false, night: false, phase: 'arbeit' });
    c.update(0.1);
    expect(offen(c, 'block-0')).toBe(false);
    c.setSchedule({ meal: true, night: false, phase: 'essen' });
    c.update(0.1);
    expect(offen(c, 'block-0')).toBe(true);
    expect(offen(c, 'nord-o')).toBe(false);
    expect(offen(c, 'hof-w')).toBe(false);
    // Nachtruhe: alles zu
    c.setSchedule({ meal: false, night: true, phase: 'nachtruhe' });
    for (let t = 0; t < 4; t += 0.1) c.update(0.1);
    expect(offen(c, 'block-0')).toBe(false);
  });

  it('bei einem Riot stehen auch die Hof-Tore offen', () => {
    const c = new Crowd(L);
    c.sync(2, true);
    c.setSchedule({ meal: false, night: false, riot: true });
    c.persons[0].x = -1;
    c.persons[0].y = -22;
    c.update(0.1);
    expect(offen(c, 'hof-w')).toBe(true);
  });

  it('Türauslöser reagieren nur auf quer ein-/ausgehende Figuren, nicht auf stehende oder parallel vorbeilaufende', () => {
    const c = new Crowd(L);
    c.sync(2, true);
    const p = c.persons[0];
    p.delay = 0;
    // Steht direkt vor einer Zellen-Tür (axis 'y'), bewegt sich aber nicht
    p.x = 9.5; p.y = -0.3; p.dir = 'NE'; p.moving = false;
    expect(c.anyoneCrossingDoor(9.5, 0, 'y')).toBe(false);
    // Läuft parallel den Zellengang entlang (SE/NW) an der Tür vorbei
    p.x = 9.5; p.y = 0.5; p.dir = 'SE'; p.moving = true;
    expect(c.anyoneCrossingDoor(9.5, 0, 'y')).toBe(false);
    // Biegt quer durch die Tür ab (SW/NE)
    p.x = 9.5; p.y = -0.4; p.dir = 'SW'; p.moving = true;
    expect(c.anyoneCrossingDoor(9.5, 0, 'y')).toBe(true);

    // Registrierte Wache an einer X-Wand-Tür: nur quer (SE/NW) löst aus, parallel (SW/NE) nicht
    const pt = new Patrol(L);
    c.registerWatchers(pt.guards);
    pt.sync(1);
    const g = pt.guards[0];
    g.x = -2.4; g.y = NORD_LANE_O; g.moving = true;
    g.dir = 'SW';
    expect(c.anyoneCrossingDoor(-2, NORD_LANE_O, 'x')).toBe(false);
    g.dir = 'SE';
    expect(c.anyoneCrossingDoor(-2, NORD_LANE_O, 'x')).toBe(true);
  });
});
