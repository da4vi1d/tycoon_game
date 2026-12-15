import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import * as saves from './save';
import {
  buyUpgrade,
  dayPhase,
  guardCover,
  hire,
  newGame,
  phaseAt,
  riotDuration,
  roomCondition,
  stress,
  upgradeBlocked,
  upgradeNeeds,
} from './sim';

const game = () => {
  const s = newGame(0);
  s.money = 1e9;
  return s;
};

describe('Tagesplan', () => {
  it('deckt jede Viertelstunde des Tages ab, ohne Lücken oder Überschneidungen', () => {
    for (let h = 0; h < 24; h += 0.25) {
      const treffer = BALANCE.tagesplan.filter((e) => (e.von > e.bis ? h >= e.von || h < e.bis : h >= e.von && h < e.bis));
      expect(treffer.length, `Stunde ${h}`).toBe(1);
    }
  });

  it('hat genau so viele Essenszeiten wie Mahlzeiten pro Tag', () => {
    expect(BALANCE.tagesplan.filter((e) => e.phase === 'essen').length).toBe(BALANCE.mahlzeitenProTag);
  });

  it('Phasen zu den Uhrzeiten (Nacht, Duschen, Freizeit)', () => {
    expect(phaseAt(3)).toBe('nachtruhe');
    expect(phaseAt(10.5)).toBe('duschen');
    expect(phaseAt(14)).toBe('freizeit');
    expect(phaseAt(19.5)).toBe('freizeitInnen');
    expect(phaseAt(23)).toBe('nachtruhe');
  });

  it('dayPhase folgt der Spieluhr (Start 8 Uhr = Einschluss)', () => {
    const s = game();
    expect(dayPhase(s).phase).toBe('einschluss');
    s.time = 2 * 30; // 2 Spielstunden später: 10 Uhr → Duschen (Wasser da)
    expect(dayPhase(s).phase).toBe('duschen');
    expect(dayPhase(s).shower).toBe(true);
  });
});

describe('Hof, Basketball, Gym, Bibliothek', () => {
  it('Basketball und Gym brauchen erst den Hof', () => {
    const s = game();
    expect(upgradeBlocked(s, 'basketball')).toBe(true);
    expect(upgradeNeeds(s, 'gym')).toBe('hof');
    expect(buyUpgrade(s, 'basketball')).toBe(false);
    expect(buyUpgrade(s, 'hof')).toBe(true);
    expect(buyUpgrade(s, 'basketball')).toBe(true);
  });

  it('senken den Stress', () => {
    const s = game();
    s.prisoners = 6;
    const vorher = stress(s);
    buyUpgrade(s, 'hof');
    const mitHof = stress(s);
    expect(mitHof).toBeLessThan(vorher);
    buyUpgrade(s, 'gym');
    expect(stress(s)).toBeLessThan(mitHof);
  });

  it('Gym macht Riots länger, Hof braucht mehr Wachen', () => {
    const s = game();
    s.prisoners = 12;
    hire(s, 'wache');
    const deckung = guardCover(s);
    const dauer = riotDuration(s);
    buyUpgrade(s, 'hof');
    expect(guardCover(s)).toBeLessThan(deckung);
    buyUpgrade(s, 'gym');
    expect(riotDuration(s)).toBeGreaterThan(dauer);
  });

  it('Bibliothek hat zwei Stufen', () => {
    const s = game();
    expect(buyUpgrade(s, 'bibliothek')).toBe(true);
    expect(buyUpgrade(s, 'bibliothek')).toBe(true);
    expect(buyUpgrade(s, 'bibliothek')).toBe(false);
  });
});

describe('Zustand der Räume (ranzig bis top)', () => {
  it('Hof und Bibliothek sind erst Ruinen', () => {
    const s = game();
    expect(roomCondition(s, 'hof')).toBe(-1);
    expect(roomCondition(s, 'bibliothek')).toBe(-1);
    buyUpgrade(s, 'hof');
    buyUpgrade(s, 'bibliothek');
    expect(roomCondition(s, 'hof')).toBeGreaterThanOrEqual(0);
    expect(roomCondition(s, 'bibliothek')).toBeGreaterThanOrEqual(0);
  });

  it('bestehende Räume starten ranzig und werden mit dem Ausbau besser (nie Ruine)', () => {
    const s = game();
    for (const t of ['zelle', 'flur', 'kantine', 'duschen', 'strom', 'wasser', 'aufnahme', 'verwaltung', 'wachraum']) {
      expect(roomCondition(s, t), t).toBe(0);
    }
    for (let i = 0; i < 12; i++) buyUpgrade(s, 'kantine');
    expect(roomCondition(s, 'kantine')).toBe(3);
    for (const c of s.cells) c.bett = 1;
    expect(roomCondition(s, 'zelle')).toBe(1);
    expect(roomCondition(s, 'flur')).toBe(1);
  });
});

describe('Alte Spielstände', () => {
  it('ein Stand ohne Hof-Felder lädt, alles Neue ist 0 (Ruinen)', () => {
    const alt = newGame(0) as unknown as { levels: Record<string, number> };
    for (const id of ['hof', 'basketball', 'gym', 'bibliothek']) delete alt.levels[id];
    const text = JSON.stringify(alt);
    const geladen = saves.importString(btoa(unescape(encodeURIComponent(text))), 0);
    for (const id of ['hof', 'basketball', 'gym', 'bibliothek'] as const) expect(geladen.levels[id]).toBe(0);
    expect(roomCondition(geladen, 'hof')).toBe(-1);
  });
});
