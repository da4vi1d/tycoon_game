import { describe, expect, it } from 'vitest';
import { buildLayout, CELL_X0, edgeKey, FAHRZEUGHOF, GATE_X, MAUER_X0, SCHLEUSE_Y, SPAWN, STRASSE, TOR_W, TOR_Y, WING_LEN } from './layout';

describe('Außenwelt: Mauer, Tor, Türen', () => {
  const L = buildLayout(30, 6, { blocks: 3 });

  it('die Mauer umschließt alle Räume, die Straße liegt davor', () => {
    for (const r of L.rooms) {
      for (const q of r.rects) {
        expect(q.x0, r.id).toBeGreaterThan(L.mauer.x0);
        expect(q.y0, r.id).toBeGreaterThan(L.mauer.y0);
        expect(q.x1, r.id).toBeLessThan(L.mauer.x1);
        expect(q.y1, r.id).toBeLessThan(L.mauer.y1);
      }
    }
    expect(STRASSE.x1).toBeLessThanOrEqual(L.mauer.x0);
    // wächst mit den Blöcken nach Süden mit
    expect(buildLayout(2, 1, { blocks: 6 }).mauer.y1).toBeGreaterThan(buildLayout(2).mauer.y1);
  });

  it('der Zaun ist rundherum geschlossen – nur am Tor fehlen vier Kanten', () => {
    const fence = new Set(L.fenceEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)));
    const m = L.mauer;
    for (let gx = m.x0; gx < m.x1; gx++) {
      expect(fence.has(edgeKey(gx, m.y0, 'y'))).toBe(true);
      expect(fence.has(edgeKey(gx, m.y1, 'y'))).toBe(true);
    }
    for (let gy = m.y0; gy < m.y1; gy++) {
      expect(fence.has(edgeKey(m.x1, gy, 'x'))).toBe(true);
      expect(fence.has(edgeKey(m.x0, gy, 'x'))).toBe(gy < TOR_Y || gy >= TOR_Y + TOR_W);
    }
    // ... und dort steht das Tor mit vier Flügeln (vier Kacheln breit, ein Bus passt hindurch)
    const tor = L.doors.filter((d) => d.kind === 'tor');
    expect(tor.map((d) => d.gy).sort()).toEqual([TOR_Y, TOR_Y + 1, TOR_Y + 2, TOR_Y + 3]);
    for (const d of tor) expect(d.gx).toBe(MAUER_X0);
  });

  it('Neuzugänge steigen im Fahrzeughof aus, nicht auf der Straße, zwischen Tor und Aufnahme', () => {
    expect(SPAWN.x).toBeGreaterThan(L.mauer.x0);
    expect(SPAWN.x).toBeLessThan(GATE_X);
    expect(SPAWN.y).toBeGreaterThanOrEqual(FAHRZEUGHOF.y0);
    expect(SPAWN.y).toBeLessThanOrEqual(FAHRZEUGHOF.y1);
  });

  it('jede Zelle, jeder Duschraum, die Schleusen (auch zu Kantine, Hof und Bibliothek) haben Gittertüren', () => {
    const kinds = (k: string) => L.doors.filter((d) => d.kind === k).length;
    expect(kinds('zelle')).toBe(L.cells.length);
    expect(kinds('duschen')).toBe(2 * L.wings);
    // Schleusentore: Hof (2 Tore), Kantine (2), Bibliothek (2), Verwaltungsflügel (2), Versorgungsflügel (2), Aufnahme (1) und je Block 2 (Brücke + Blockeingang)
    expect(L.gates.map((g) => g.id).sort()).toEqual(['aufnahme', 'bib-o', 'bib-w', 'block-0', 'block-0-w', 'block-1', 'block-1-w', 'block-2', 'block-2-w', 'hof-o', 'hof-w', 'kant-o', 'kant-w', 'nord-o', 'nord-w', 'sued-o', 'sued-w']);
    expect(kinds('schleuse')).toBe(2 * L.gates.length);
    for (const g of L.gates) {
      expect(g.partner === null || L.gates.some((o) => o.id === g.partner && o.partner === g.id), g.id).toBe(true);
      // je Tor ein festes Gitter und ein Schiebeflügel
      const d = L.doors.filter((x) => x.gate === g.id);
      expect(d.map((x) => !!x.fest).sort()).toEqual([false, true]);
    }
  });

  it('Türen stehen in Öffnungen, nicht in Wänden', () => {
    const walls = new Set(L.wallEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)));
    for (const d of L.doors.filter((x) => x.kind !== 'tor')) expect(walls.has(edgeKey(d.gx, d.gy, d.axis)), `${d.kind} ${d.gx},${d.gy}`).toBe(false);
  });

  it('das Tor der Aufnahme bleibt offen, die Schleuse liegt zwischen Flur und Hof', () => {
    const walls = new Set(L.wallEdges.map((e) => edgeKey(e.gx, e.gy, e.axis)));
    expect(walls.has(edgeKey(GATE_X, 0, 'x'))).toBe(false);
    expect(L.roomAt(1, SCHLEUSE_Y)?.type).toBe('schleuse');
    expect(L.roomAt(-1, SCHLEUSE_Y)?.type).toBe('flur');
    expect(L.roomAt(3, SCHLEUSE_Y)?.type).toBe('hof');
  });

  it('Duschtür sitzt am Gangende', () => {
    expect(L.doors.some((d) => d.kind === 'duschen' && d.gx === CELL_X0 + WING_LEN)).toBe(true);
  });

  it('Ruinen bekommen Schutt, renovierte Räume Einrichtung', () => {
    const ruin = buildLayout(2);
    expect(ruin.props.filter((p) => p.kind === 'schutt' && p.room === 'hof').length).toBeGreaterThan(0);
    expect(ruin.props.filter((p) => p.kind === 'schutt' && p.room === 'bibliothek').length).toBeGreaterThan(0);
    expect(ruin.props.some((p) => p.kind === 'bank' && p.room === 'hof')).toBe(false);
    const fertig = buildLayout(2, 1, { hof: { sitz: true, basket: true, gym: true }, bibliothek: 2 });
    expect(fertig.props.some((p) => p.kind === 'schutt')).toBe(false);
    for (const k of ['bank', 'korb', 'hantelbank', 'klimmzug', 'buecherregal']) expect(fertig.props.some((p) => p.kind === k), k).toBe(true);
    expect(fertig.spots.platz.length + fertig.spots.gym.length + fertig.spots.sitz.length).toBeGreaterThan(0);
    expect(ruin.spots.sitz.length).toBe(0);
  });

  it('Zellen und Wände des alten Grundrisses wandern nicht (nur Ergänzungen)', () => {
    const a = buildLayout(10);
    const b = buildLayout(10, 6, { hof: { sitz: true, basket: true, gym: true }, bibliothek: 2 });
    expect(b.cells).toEqual(a.cells);
    expect(b.wallEdges).toEqual(a.wallEdges);
  });
});
