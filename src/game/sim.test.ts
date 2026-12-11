import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { advanceTo, buyUpgrade, capacity, newGame, simulate, upgradeCost } from './sim';
import { exportString, importString } from './save';

describe('Simulation', () => {
  it('Häftlinge kommen an und werden durch die Kapazität begrenzt', () => {
    const s = newGame(0);
    simulate(s, 3600);
    expect(s.prisoners).toBe(capacity(s));
  });

  it('ein großer Zeitsprung ergibt dasselbe wie viele kleine (Hintergrund-Tab = aktiver Tab)', () => {
    const a = newGame(0);
    const b = newGame(0);
    simulate(a, 600);
    for (let i = 0; i < 6000; i++) simulate(b, 0.1);
    expect(a.money).toBeCloseTo(b.money, 0);
    expect(a.prisoners).toBeCloseTo(b.prisoners, 6);
  });

  it('Upgrade-Kosten steigen exponentiell', () => {
    const s = newGame(0);
    const first = upgradeCost(s, 'zellen');
    s.money = 1e9;
    buyUpgrade(s, 'zellen');
    expect(upgradeCost(s, 'zellen')).toBe(Math.ceil(first * BALANCE.upgrades.zellen.kostenFaktor));
  });

  it('kein Kauf ohne Geld', () => {
    const s = newGame(0);
    s.money = 0;
    expect(buyUpgrade(s, 'vertrag')).toBe(false);
    expect(s.levels.vertrag).toBe(0);
  });

  it('Offline-Zeit wird gedeckelt', () => {
    const s = newGame(0);
    const r = advanceTo(s, 1000 * 3600 * 1000);
    expect(r.seconds).toBe(BALANCE.offlineMaxStunden * 3600);
  });

  it('Export/Import liefert denselben Spielstand', () => {
    const s = newGame(0);
    simulate(s, 120);
    buyUpgrade(s, 'zellen');
    const back = importString(exportString(s), 0);
    expect(back).toEqual(s);
  });
});
