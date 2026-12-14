import { describe, expect, it } from 'vitest';
import { Crowd } from './crowd';
import { BIB_LANE_Y, buildLayout, HOF_LANE_Y, MAX_TABLES, type Layout } from './layout';

const FULL = { sitz: true, basket: true, gym: true };

function crowdIn(phase: string, layout: Layout, n = 24, seconds = 120): Crowd {
  const c = new Crowd(layout);
  c.sync(n, true);
  c.setSchedule({ meal: false, night: false, phase });
  for (let t = 0; t < seconds; t += 0.1) c.update(0.1);
  return c;
}

describe('Freizeit: Hof und Bibliothek', () => {
  const L = buildLayout(12, MAX_TABLES, { hof: FULL, bibliothek: 2 });

  it('alle Plätze liegen im richtigen Raum', () => {
    for (const s of [...L.spots.sitz, ...L.spots.platz, ...L.spots.gym]) expect(L.roomAt(s.x, s.y)?.type, `${s.x},${s.y}`).toBe('hof');
    for (const s of L.spots.lesen) expect(L.roomAt(s.x, s.y)?.type, `${s.x},${s.y}`).toBe('bibliothek');
  });

  it('die Wege laufen durch Schleuse und Türen, nie durch eine Wand', () => {
    expect(L.roomAt(2, HOF_LANE_Y)?.type).toBe('hof');
    expect(L.roomAt(1, HOF_LANE_Y)?.type).toBe('schleuse');
    expect(L.roomAt(-8, BIB_LANE_Y)?.type).toBe('bibliothek');
    expect(L.roomAt(-3, BIB_LANE_Y)?.type).toBe('schleuse');
  });

  it('in der Freizeit gehen Häftlinge in Hof und Bibliothek, manche bleiben in der Zelle', () => {
    const c = crowdIn('freizeit', L);
    const where = c.persons.map((p) => L.roomAt(p.x, p.y)?.type);
    expect(where.filter((w) => w === 'hof').length).toBeGreaterThan(2);
    expect(where.filter((w) => w === 'bibliothek').length).toBeGreaterThan(0);
    expect(where.filter((w) => w === 'zelle').length).toBeGreaterThan(0);
  });

  it('abends (Freizeit innen) bleibt der Hof leer', () => {
    const c = crowdIn('freizeitInnen', L);
    expect(c.persons.some((p) => L.roomAt(p.x, p.y)?.type === 'hof')).toBe(false);
  });

  it('im Einschluss sind alle wieder in ihren Zellen', () => {
    const c = crowdIn('freizeit', L, 24, 60);
    c.setSchedule({ meal: false, night: false, phase: 'einschluss' });
    for (let t = 0; t < 120; t += 0.1) c.update(0.1);
    for (const p of c.persons) expect(L.roomAt(p.x, p.y)?.type, `Person ${p.id}`).toBe('zelle');
  });

  it('ohne renovierten Hof und Bibliothek bleibt alles in den Zellen und Gängen', () => {
    const L0 = buildLayout(12);
    const c = crowdIn('freizeit', L0);
    for (const p of c.persons) expect(['zelle', 'flur']).toContain(L0.roomAt(p.x, p.y)?.type);
  });
});

describe('Wege in Hof und Bibliothek', () => {
  it('niemand läuft durch eine Wand (Freizeit, Einschluss, Essen, Duschen)', () => {
    const L = buildLayout(14, MAX_TABLES, { hof: FULL, bibliothek: 2, blocks: 2 });
    const walls = new Set(L.wallEdges.map((e) => `${e.axis}:${e.gx},${e.gy}`));
    const c = new Crowd(L);
    c.sync(28, true);
    const last = new Map<number, { x: number; y: number }>();
    const phases = ['wecken', 'essen', 'duschen', 'freizeit', 'einschluss', 'freizeitInnen', 'nachtruhe'];
    for (const phase of phases) {
      c.setSchedule({ meal: phase === 'essen', night: phase === 'nachtruhe', shower: phase === 'duschen', phase });
      for (let t = 0; t < 60; t += 0.05) {
        c.update(0.05);
        for (const p of c.persons) {
          const prev = last.get(p.id);
          if (prev && p.delay <= 0) {
            if (Math.floor(prev.x) !== Math.floor(p.x)) {
              const gx = Math.max(Math.floor(prev.x), Math.floor(p.x));
              expect(walls.has(`x:${gx},${Math.floor(p.y)}`), `${phase}: Person ${p.id} durch Wand x:${gx},${Math.floor(p.y)}`).toBe(false);
            }
            if (Math.floor(prev.y) !== Math.floor(p.y)) {
              const gy = Math.max(Math.floor(prev.y), Math.floor(p.y));
              expect(walls.has(`y:${Math.floor(p.x)},${gy}`), `${phase}: Person ${p.id} durch Wand y:${Math.floor(p.x)},${gy}`).toBe(false);
            }
          }
          last.set(p.id, { x: p.x, y: p.y });
        }
      }
    }
  });
});
