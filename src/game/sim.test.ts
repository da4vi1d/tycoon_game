import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { advanceTo, buyUpgrade, capacity, clock, netPerSecond, newGame, simulate, upgradeCost, wagesPerSecond } from './sim';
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

  it('alter Spielstand ohne Uhr und Personal lädt weiter (Tag 1, kein Personal)', () => {
    const alt = { version: 1, money: 1234, prisoners: 7.5, levels: { zellen: 3, aufnahme: 1, vertrag: 2 }, totalEarned: 9999, lastTick: 5 };
    const s = importString(btoa(JSON.stringify(alt)), 0);
    expect(s.money).toBe(1234);
    expect(s.levels.zellen).toBe(3);
    expect(s.time).toBe(0);
    expect(s.staff).toEqual({});
    expect(s.strike).toBe(false);
    expect(clock(s).day).toBe(1);
  });
});

describe('Spieluhr', () => {
  const tag = BALANCE.tagInMinuten * 60;

  it('ein neues Spiel beginnt an Tag 1 zur Startuhrzeit', () => {
    expect(clock(newGame(0))).toEqual({ day: 1, hour: BALANCE.startUhrzeit, minute: 0 });
  });

  it('nach einem Spieltag echter Zeit ist es Tag 2, gleiche Uhrzeit', () => {
    const s = newGame(0);
    simulate(s, tag);
    expect(clock(s)).toEqual({ day: 2, hour: BALANCE.startUhrzeit, minute: 0 });
  });

  it('eine Spielstunde dauert 1/24 Spieltag', () => {
    const s = newGame(0);
    simulate(s, tag / 24);
    expect(clock(s).hour).toBe(BALANCE.startUhrzeit + 1);
  });

  it('die Uhr läuft auch offline weiter', () => {
    const s = newGame(0);
    advanceTo(s, tag * 3 * 1000);
    expect(clock(s).day).toBe(4);
  });
});

describe('Gehälter & Streik', () => {
  // Testweise eine Personalsorte anlegen (echtes Personal kommt in 3b)
  beforeAll(() => {
    BALANCE.personal.test = { name: 'Testkraft', gehaltProMinute: 60 }; // 1 €/s
  });
  afterAll(() => {
    delete BALANCE.personal.test;
  });

  it('Gehälter werden von der Kasse abgezogen', () => {
    const s = newGame(0);
    s.staff.test = 2; // 2 €/s
    s.money = 100;
    simulate(s, 10); // keine Häftlinge in den ersten Sekunden → kaum Einnahmen
    expect(wagesPerSecond(s)).toBe(2);
    expect(s.strike).toBe(false);
    expect(s.money).toBeLessThan(100);
    expect(s.money).toBeGreaterThan(75);
  });

  it('leere Kasse: Personal streikt, Kasse geht nie ins Minus', () => {
    const s = newGame(0);
    s.staff.test = 50; // 50 €/s – weit mehr als die Einnahmen
    s.money = 10;
    simulate(s, 600);
    expect(s.money).toBeGreaterThanOrEqual(0);
    expect(s.strike).toBe(true);
    expect(netPerSecond(s)).toBeLessThan(0);
  });

  it('kommt wieder Geld rein, endet der Streik', () => {
    const s = newGame(0);
    s.staff.test = 50;
    s.money = 0;
    simulate(s, 5);
    expect(s.strike).toBe(true);
    s.money = 1e6;
    simulate(s, 1);
    expect(s.strike).toBe(false);
  });

  it('Personal überlebt Export/Import', () => {
    const s = newGame(0);
    s.staff.test = 3;
    simulate(s, 30);
    expect(importString(exportString(s), 0)).toEqual(s);
  });
});
