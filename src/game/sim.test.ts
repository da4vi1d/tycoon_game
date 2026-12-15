import { describe, expect, it } from 'vitest';
import { BALANCE } from './balance';
import { wholePrisoners } from './sim';
import {
  activeBuilds,
  activeQuests,
  advanceBuilds,
  buyTarget,
  cellLevel,
  claimQuest,
  showerPoints,
  showerStats,
  syncStructure,
  targetBlockedReason,
  targetCost,
  toiletRelief,
  advanceTo,
  blocks,
  buyUpgrade,
  counters,
  intakePerSecond,
  serviceSeconds,
  canAfford,
  capacity,
  dirtTarget,
  maxBeds,
  guardCover,
  happiness,
  prisonersInBlock,
  repairCost,
  riotDuration,
  unrestPerMinute,
  sleepLack,
  upgradeBlocked,
  clock,
  cookOutput,
  fire,
  hire,
  hungerTarget,
  incomePerSecond,
  mealsServed,
  netPerSecond,
  newGame,
  simulate,
  stress,
  upgradeCost,
  wagesPerSecond,
  ensureSupply,
  payUtilities,
  powerDemand,
  prisonRating,
  maintenancePerSecond,
  totalObjectLevels,
  triggerEvent,
  advanceEvents,
  nextEventId,
  ratingFactor,
  powerOk,
  powerSupply,
  supplyProblem,
  utilitiesPerSecond,
  waterDemand,
  waterOk,
  waterSupply,
} from './sim';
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
    expect(Math.abs(a.money - b.money)).toBeLessThan(2); // Sterne und Stress rechnen mit dem Stand zu Schrittbeginn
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

  it('alter Spielstand ohne Uhr und Personal lädt weiter (Tag 1, Startpersonal)', () => {
    const alt = { version: 1, money: 1234, prisoners: 7.5, levels: { zellen: 3, aufnahme: 1, vertrag: 2 }, totalEarned: 9999, lastTick: 5 };
    const s = importString(btoa(JSON.stringify(alt)), 0);
    expect(s.money).toBe(1234);
    expect(s.levels.zellen).toBe(3);
    expect(s.time).toBe(0);
    expect(s.staff).toEqual(BALANCE.startPersonal);
    expect(s.hunger).toBe(0);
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

/** Alle Objekte einer Sorte im Duschraum jedes Blocks auf Stufe v */
function setBaths(s: ReturnType<typeof newGame>, item: 'dusche' | 'waschbecken' | 'klo', v: number) {
  syncStructure(s);
  for (const b of s.baths) b[item] = b[item].map(() => v);
}
/** In jeder Zelle Betten auf Stufe v (2 = kein Schlafmangel mehr) */
function setBeds(s: ReturnType<typeof newGame>, v: number) {
  syncStructure(s);
  for (const c of s.cells) c.bett = v;
}

/** Volles Gefängnis mit n Häftlingen (genug Blöcke, sehr viele Duschen, damit nur das Getestete zählt) */
function full(n: number) {
  const s = newGame(0);
  s.levels.zellen = Math.ceil((n - BALANCE.startBetten) / BALANCE.upgrades.zellen.wirkung);
  s.levels.block = Math.max(0, Math.ceil(capacity(s) / BALANCE.bettenProBlock) - 1);
  syncStructure(s);
  setBaths(s, 'dusche', 3); // alle Duschen auf Stufe 3
  s.prisoners = n;
  s.sentences = Array(n).fill(1e9); // niemand wird während des Tests entlassen
  s.money = 1e9;
  ensureSupply(s); // Strom und Wasser reichen, damit nur das Getestete zählt
  return s;
}

describe('Gehälter & Streik', () => {
  // Ein Koch kostet BALANCE.personal.koch.gehaltProMinute
  const kochProSek = BALANCE.personal.koch.gehaltProMinute / 60;

  it('Gehälter werden von der Kasse abgezogen', () => {
    const s = newGame(0);
    s.staff.koch = 2;
    s.money = 100;
    simulate(s, 10); // in den ersten Sekunden ist noch kein Häftling da → keine Einnahmen
    expect(wagesPerSecond(s)).toBeCloseTo(2 * kochProSek);
    expect(s.strike).toBe(false);
    // dazu laufen die Betriebskosten für Strom und Wasser
    expect(s.money).toBeCloseTo(100 - 10 * (2 * kochProSek + utilitiesPerSecond(s)));
  });

  it('leere Kasse: Personal streikt, Kasse geht nie ins Minus', () => {
    const s = newGame(0);
    s.staff.koch = 50;
    s.money = 10;
    simulate(s, 600);
    expect(s.money).toBeGreaterThanOrEqual(0);
    expect(s.strike).toBe(true);
    expect(netPerSecond(s)).toBeLessThan(0);
  });

  it('kommt wieder Geld rein, endet der Streik', () => {
    const s = newGame(0);
    s.staff.koch = 50;
    s.money = 0;
    simulate(s, 5);
    expect(s.strike).toBe(true);
    s.money = 1e6;
    simulate(s, 1);
    expect(s.strike).toBe(false);
  });

  it('Personal überlebt Export/Import', () => {
    const s = newGame(0);
    s.staff.koch = 3;
    simulate(s, 30);
    expect(importString(exportString(s), 0)).toEqual(s);
  });

  it('Einstellen kostet einmalig, Entlassen geht bis 0', () => {
    const s = newGame(0);
    s.money = BALANCE.personal.koch.einstellKosten;
    expect(hire(s, 'koch')).toBe(true);
    expect(s.money).toBe(0);
    expect(s.staff.koch).toBe(BALANCE.startPersonal.koch + 1);
    expect(hire(s, 'koch')).toBe(false);
    while (s.staff.koch > 0) fire(s, 'koch');
    expect(fire(s, 'koch')).toBe(false);
  });
});

describe('Kantine & Hunger', () => {

  it('ohne Köche gibt es nichts: Hunger läuft auf 100', () => {
    const s = full(10);
    s.staff.koch = 0;
    simulate(s, 600);
    expect(s.hunger).toBeCloseTo(100);
  });

  it('genug Köche und Platz: niemand hat Hunger', () => {
    const s = full(10); // braucht 10 × 3 / 12 = 2,5 Portionen/Min.
    s.hunger = 80;
    simulate(s, 600);
    expect(s.hunger).toBe(0);
  });

  it('Engpass Kantine: viele Köche helfen nicht, wenn der Platz fehlt', () => {
    const s = full(24); // braucht 6 Portionen/Min., Kantine schafft 3
    s.staff.koch = 10;
    simulate(s, 1200);
    expect(mealsServed(s)).toBe(BALANCE.kantineBasisPortionenProMinute);
    expect(s.hunger).toBeCloseTo(50);
    s.levels.kantine = 2; // +4 → 7 Portionen/Min.
    simulate(s, 1200);
    expect(s.hunger).toBe(0);
  });

  it('Engpass Köche: große Kantine hilft nicht ohne Köche', () => {
    const s = full(24);
    s.levels.kantine = 10;
    s.staff.koch = 1; // 4 von 6 Portionen
    simulate(s, 1200);
    expect(s.hunger).toBeCloseTo(100 / 3);
  });

  it('Hunger steigt nicht sprunghaft, sondern mit festem Tempo', () => {
    const s = full(10);
    s.staff.koch = 0;
    simulate(s, 60);
    expect(s.hunger).toBeCloseTo(BALANCE.hungerTempoProMinute);
  });

  it('Stress kürzt die Pauschale', () => {
    const s = full(10);
    s.staff.wache = 1; // bewacht, damit nur die Bedürfnisse zählen
    const ohneStern = (x: ReturnType<typeof newGame>) => incomePerSecond(x) / ratingFactor(x); // Sterne hier außen vor
    const voll = ohneStern(s);
    setBeds(s, 2); // Schlaf außen vor
    const satt = ohneStern(s);
    s.hunger = 100;
    s.dirt = 100;
    const g = BALANCE.stressGewichte;
    expect(stress(s)).toBeCloseTo(100 * (g.hunger + g.dreck));
    expect(ohneStern(s)).toBeCloseTo(satt * (1 - BALANCE.stressPauschaleAbzug * (g.hunger + g.dreck)));
    s.dirt = 0;
    expect(stress(s)).toBeCloseTo(100 * BALANCE.stressGewichte.hunger);
    expect(voll).toBeLessThan(satt); // ohne Komfort: etwas Grundstress durch Schlafmangel
  });

  it('Streik: die Köche kochen nicht, der Hunger steigt', () => {
    const s = full(10);
    s.money = 0;
    s.staff.koch = 1000; // Gehälter weit über den Einnahmen → die Kasse reicht nie
    simulate(s, 5);
    expect(s.strike).toBe(true);
    expect(cookOutput(s)).toBe(0);
    expect(hungerTarget(s)).toBe(100);
  });

  it('großer Zeitsprung = viele kleine (auch mit Hunger und Gehältern)', () => {
    const a = full(30);
    const b = full(30);
    for (const s of [a, b]) {
      s.money = 500;
      s.staff.koch = 2;
    }
    simulate(a, 900);
    for (let i = 0; i < 9000; i++) simulate(b, 0.1);
    expect(a.hunger).toBeCloseTo(b.hunger, 3);
    expect(a.money).toBeCloseTo(b.money, -1);
  });
});

describe('Zellenblöcke & Duschen', () => {
  const B = BALANCE.bettenProBlock;

  it('ein Block fasst bettenProBlock Betten, danach geht „Zelle bauen“ erst mit neuem Block', () => {
    const s = newGame(0);
    s.money = 1e12;
    while (buyUpgrade(s, 'zellen'));
    while (s.builds.length) advanceBuilds(s, 1000);
    expect(capacity(s)).toBe(BALANCE.bettenProBlock);
    expect(upgradeBlocked(s, 'zellen')).toBe(true);
    expect(canAfford(s, 'zellen')).toBe(false);
    expect(buyUpgrade(s, 'block')).toBe(true);
    advanceBuilds(s, BALANCE.blockBauzeit); // der Block wird erst nach der Bauzeit fertig
    expect(blocks(s)).toBe(2);
    expect(upgradeBlocked(s, 'zellen')).toBe(false);
    while (buyUpgrade(s, 'zellen'));
    while (s.builds.length) advanceBuilds(s, 1000);
    expect(capacity(s)).toBe(2 * BALANCE.bettenProBlock);
  });

  it('alter Spielstand mit mehr Zellen als ein Block bekommt die Blöcke geschenkt', () => {
    const alt = { version: 1, money: 5, prisoners: 40, levels: { zellen: 30, aufnahme: 0, vertrag: 0 }, totalEarned: 0, lastTick: 0 };
    const s = importString(btoa(JSON.stringify(alt)), 0);
    expect(capacity(s)).toBe(BALANCE.startBetten + 30 * BALANCE.upgrades.zellen.wirkung); // 64 Betten
    expect(blocks(s)).toBe(Math.ceil(capacity(s) / B));
    expect(capacity(s)).toBeLessThanOrEqual(maxBeds(s));
    expect(s.dirt).toBe(0);
  });

  it('Häftlinge füllen die Blöcke der Reihe nach', () => {
    const s = full(B + 8);
    expect(prisonersInBlock(s, 0)).toBe(B);
    expect(prisonersInBlock(s, 1)).toBe(8);
  });

  it('zu wenig Duschen: Dreck läuft auf den fehlenden Anteil', () => {
    const s = full(B); // ein voller Block braucht B / 12 = 2 Duschgänge/Min., die Basis schafft 1,2
    setBaths(s, 'dusche', 0);
    s.baths[0].dusche = [1, 1, 0]; // Startausbau: zwei Duschen auf Stufe 1
    s.prisoners = B;
    s.sentences = Array(B).fill(1e9);
    const need = (B * BALANCE.duschenProTag) / BALANCE.tagInMinuten;
    const cap = 2 * BALANCE.duschgaengeProPlatzProMinute;
    simulate(s, 3600);
    expect(s.dirt).toBeCloseTo(100 * Math.max(0, 1 - cap / need), 1);
    setBaths(s, 'dusche', 3); // reicht sicher
    simulate(s, 3600);
    expect(s.dirt).toBe(0);
  });

  it('Duschen helfen nur ihrem eigenen Block: ein leerer neuer Block nimmt dem vollen nichts ab', () => {
    const s = full(B);
    setBaths(s, 'dusche', 0);
    const vorher = dirtTarget(s);
    s.levels.block = 3;
    syncStructure(s);
    ensureSupply(s); // neue Blöcke brauchen Strom – hier soll nur die Dusch-Rechnung zählen
    expect(dirtTarget(s)).toBeCloseTo(vorher);
  });

  it('Dreck steigt langsamer als Hunger', () => {
    expect(BALANCE.dreckTempoProMinute).toBeLessThan(BALANCE.hungerTempoProMinute);
    const s = full(B);
    setBaths(s, 'dusche', 0);
    simulate(s, 60);
    expect(s.dirt).toBeCloseTo(Math.min(dirtTarget(s), BALANCE.dreckTempoProMinute));
  });
});

describe('Schlaf & Zellen-Ausstattung', () => {
  it('die Stress-Gewichte ergeben zusammen 1', () => {
    const g = BALANCE.stressGewichte;
    expect(g.hunger + g.dreck + g.schlaf).toBeCloseTo(1);
  });

  it('ohne Ausbau gibt es Grund-Stress durch Schlafmangel, jede Bettstufe senkt ihn', () => {
    const s = newGame(0);
    expect(sleepLack(s)).toBe(BALANCE.schlafMangelBasis);
    expect(stress(s)).toBeCloseTo(BALANCE.stressGewichte.schlaf * BALANCE.schlafMangelBasis);
    setBeds(s, 1);
    expect(sleepLack(s)).toBe(BALANCE.schlafMangelBasis - BALANCE.zellenObjekte.bett.wirkung);
    setBeds(s, 2);
    expect(sleepLack(s)).toBe(0);
  });

  it('Zellen werden einzeln ausgebaut: eine Zelle auf Stufe 2 hebt den Durchschnitt nur anteilig', () => {
    const s = newGame(0);
    const n = s.cells.length;
    s.cells[0].bett = 2;
    expect(sleepLack(s)).toBeCloseTo(BALANCE.schlafMangelBasis - (2 * BALANCE.zellenObjekte.bett.wirkung) / n);
  });

  it('Fernseher gibt es erst mit Regal, beides nur einmal pro Zelle', () => {
    const s = newGame(0);
    s.money = 1e12;
    const regal = { t: 'cell', i: 0, item: 'regal' } as const;
    const tv = { t: 'cell', i: 0, item: 'fernseher' } as const;
    expect(targetBlockedReason(s, tv)).toBe('braucht-regal');
    expect(buyTarget(s, tv)).toBe(false);
    expect(buyTarget(s, regal)).toBe(true);
    expect(cellLevel(s, 0, 'regal')).toBe(1); // Möbel stehen sofort
    expect(s.builds).toHaveLength(0);
    expect(buyTarget(s, regal)).toBe(false); // schon auf Maximum
    expect(buyTarget(s, tv)).toBe(true);
    advanceBuilds(s, 1000);
    expect(cellLevel(s, 0, 'fernseher')).toBe(1);
    expect(cellLevel(s, 1, 'fernseher')).toBe(0);
  });

  it('Zufriedenheit zieht Stress ab', () => {
    const s = newGame(0);
    const vorher = stress(s);
    for (const c of s.cells) c.regal = 1;
    expect(happiness(s)).toBe(BALANCE.zellenObjekte.regal.wirkung);
    expect(stress(s)).toBeCloseTo(vorher - BALANCE.zellenObjekte.regal.wirkung * BALANCE.zufriedenheitGegenStress);
  });
});

describe('Bauzeit, Bauslots & Aufträge', () => {
  it('Objekte stehen sofort, bezahlt wird beim Kauf', () => {
    const s = newGame(0);
    s.money = 1e5;
    const t = { t: 'cell', i: 0, item: 'bett' } as const;
    const kosten = targetCost(s, t);
    expect(buyTarget(s, t)).toBe(true);
    expect(s.money).toBe(1e5 - kosten);
    expect(cellLevel(s, 0, 'bett')).toBe(1);
    expect(s.builds).toHaveLength(0);
  });

  it('eine neue Zelle braucht Bauzeit: bezahlt sofort, Betten erst nach der Bauzeit', () => {
    const s = newGame(0);
    s.money = 1e5;
    const cap = capacity(s);
    const kosten = upgradeCost(s, 'zellen');
    expect(buyUpgrade(s, 'zellen')).toBe(true);
    expect(s.money).toBe(1e5 - kosten);
    expect(capacity(s)).toBe(cap);
    expect(upgradeCost(s, 'zellen')).toBeGreaterThan(kosten); // die bestellte Zelle zählt schon für den Preis
    simulate(s, BALANCE.zellenBauzeit - 1);
    expect(capacity(s)).toBe(cap);
    simulate(s, 2);
    expect(capacity(s)).toBe(cap + BALANCE.upgrades.zellen.wirkung);
    expect(s.cells).toHaveLength(Math.ceil(capacity(s) / 2));
    expect(s.builds).toHaveLength(0);
  });

  it('bestellte Zellen sprengen den Block nicht (Platz zählt mit)', () => {
    const s = newGame(0);
    s.money = 1e12;
    let n = 0;
    while (buyUpgrade(s, 'zellen')) n++;
    expect(capacity(s) + n * BALANCE.upgrades.zellen.wirkung).toBe(BALANCE.bettenProBlock);
  });

  it('es laufen nur bauSlots Aufträge gleichzeitig, der Rest wartet', () => {
    const s = newGame(0);
    s.money = 1e9;
    for (let i = 0; i < BALANCE.bauSlots + 2; i++) buyUpgrade(s, 'zellen');
    expect(activeBuilds(s)).toHaveLength(BALANCE.bauSlots);
    expect(s.builds).toHaveLength(BALANCE.bauSlots + 2);
    advanceBuilds(s, BALANCE.zellenBauzeit);
    expect(s.builds).toHaveLength(2); // die ersten drei sind fertig, die zwei Wartenden rücken nach
    expect(s.builds[0].remaining).toBe(BALANCE.zellenBauzeit);
  });

  it('ein neuer Block braucht Bauzeit und startet mit Duschraum', () => {
    const s = newGame(0);
    s.money = 1e9;
    expect(blocks(s)).toBe(1);
    expect(buyUpgrade(s, 'block')).toBe(true);
    expect(blocks(s)).toBe(1);
    expect(upgradeBlocked(s, 'block')).toBe(true); // einer nach dem anderen
    advanceBuilds(s, BALANCE.blockBauzeit);
    expect(blocks(s)).toBe(2);
    expect(s.baths).toHaveLength(2);
    expect(s.baths[1].dusche).toEqual([...BALANCE.duschraumStartNeu.dusche]);
  });

  it('Waschbecken senken den Duschbedarf, Klos den Stress', () => {
    const s = full(BALANCE.bettenProBlock);
    const dirt0 = showerStats(s).need;
    setBaths(s, 'waschbecken', 3);
    expect(showerStats(s).need).toBeLessThan(dirt0);
    const st0 = stress(s);
    setBaths(s, 'klo', 3);
    expect(stress(s)).toBeLessThanOrEqual(st0);
    expect(toiletRelief(s)).toBeCloseTo(9 * BALANCE.duschraumObjekte.klo.wirkung);
  });

  it('Auftrag: erst abholbar, wenn genug Objekte auf der Stufe sind, und nur einmal', () => {
    const s = full(24);
    const q = activeQuests(s)[0];
    expect(claimQuest(s, q.index)).toBe(false);
    for (let k = 0; k < q.anzahl; k++) {
      if (q.objekt in BALANCE.zellenObjekte) s.cells[k][q.objekt as 'bett'] = q.stufe;
      else s.baths[0][q.objekt as 'klo'][k] = q.stufe;
    }
    const geld = s.money;
    expect(claimQuest(s, q.index)).toBe(true);
    expect(s.money).toBe(geld + q.belohnung);
    expect(claimQuest(s, q.index)).toBe(false);
    expect(activeQuests(s).every((x) => x.index !== q.index)).toBe(true);
  });
});

describe('Kosten, Stufen 4/5 und Unterhalt', () => {
  it('Ausbau in späteren Blöcken ist teurer (Faktor kostenProBlock je Block)', () => {
    const s = full(48);
    const a = targetCost(s, { t: 'cell', i: 0, item: 'bett' });
    const b = targetCost(s, { t: 'cell', i: 12, item: 'bett' });
    expect(b).toBeCloseTo(a * BALANCE.kostenProBlock, -1);
    const c = targetCost(s, { t: 'bath', b: 1, item: 'klo', slot: 0 });
    const d = targetCost(s, { t: 'bath', b: 0, item: 'klo', slot: 0 });
    expect(c).toBeGreaterThan(d);
  });

  it('Bett, Dusche und Klo gehen bis Stufe 5, Waschbecken nur bis 3', () => {
    expect(BALANCE.zellenObjekte.bett.kosten).toHaveLength(5);
    expect(BALANCE.duschraumObjekte.dusche.kosten).toHaveLength(5);
    expect(BALANCE.duschraumObjekte.klo.kosten).toHaveLength(5);
    expect(BALANCE.duschraumObjekte.waschbecken.kosten).toHaveLength(3);
    for (const o of [BALANCE.zellenObjekte.bett, BALANCE.duschraumObjekte.dusche, BALANCE.duschraumObjekte.klo]) {
      for (let i = 1; i < o.kosten.length; i++) expect(o.kosten[i]).toBeGreaterThan(o.kosten[i - 1]);
    }
  });

  it('Betten ab Stufe 3 bringen Zufriedenheit, der Schlafmangel bleibt bei 0', () => {
    const s = newGame(0);
    setBeds(s, 2);
    const z2 = happiness(s);
    setBeds(s, 5);
    expect(sleepLack(s)).toBe(0);
    expect(happiness(s)).toBeCloseTo(z2 + 3 * BALANCE.bettKomfort);
  });

  it('jede ausgebaute Stufe kostet Unterhalt, der in der Rechnung steckt', () => {
    const s = newGame(0);
    const vorher = maintenancePerSecond(s);
    s.cells[0].bett = 5;
    expect(totalObjectLevels(s)).toBeGreaterThanOrEqual(5);
    expect(maintenancePerSecond(s) - vorher).toBeCloseTo((5 * BALANCE.unterhaltProStufeProMinute) / 60);
    expect(utilitiesPerSecond(s)).toBeGreaterThanOrEqual(maintenancePerSecond(s));
  });
});

describe('Gefängnis-Bewertung', () => {
  it('Sterne liegen zwischen 1 und 5 und die Gewichte ergeben 1', () => {
    const g = BALANCE.bewertung.gewichte;
    expect(g.zufrieden + g.sauber + g.essen + g.sicherheit + g.ausstattung).toBeCloseTo(1);
    const s = full(24);
    const r = prisonRating(s);
    expect(r.stars).toBeGreaterThanOrEqual(1);
    expect(r.stars).toBeLessThanOrEqual(5);
  });

  it('Verwahrlosung senkt die Sterne, Ausbau hebt sie', () => {
    const s = full(24);
    s.staff.wache = 4;
    s.staff.koch = 3;
    const gut = prisonRating(s).stars;
    s.hunger = 100;
    s.dirt = 100;
    const schlecht = prisonRating(s).stars;
    expect(schlecht).toBeLessThan(gut);
    s.hunger = 0;
    s.dirt = 0;
    setBeds(s, 2);
    for (const c of s.cells) { c.regal = 1; c.fernseher = 1; }
    expect(prisonRating(s).stars).toBeGreaterThan(gut);
  });

  it('die Pauschale steigt mit den Sternen: 3 Sterne = Faktor 1', () => {
    const s = full(24);
    s.staff.wache = 4;
    const f = ratingFactor(s);
    expect(f).toBeCloseTo(1 + BALANCE.bewertung.bonusProStern * (prisonRating(s).stars - 3));
    s.hunger = 100;
    s.dirt = 100;
    expect(ratingFactor(s)).toBeLessThan(f);
  });

  it('Zufriedenheit lohnt sich auch bei Stress 0', () => {
    const s = full(24);
    s.staff.wache = 4;
    s.staff.koch = 3;
    setBeds(s, 2);
    s.hunger = 0;
    s.dirt = 0;
    expect(stress(s)).toBe(0);
    const vorher = incomePerSecond(s);
    for (const c of s.cells) { c.regal = 1; c.fernseher = 1; }
    expect(incomePerSecond(s)).toBeGreaterThan(vorher);
  });
});

describe('Zufällige Ereignisse', () => {
  it('kein Ereignis ohne genug Häftlinge und mitten im Riot', () => {
    const s = newGame(0);
    s.eventIn = 1;
    advanceEvents(s, 100);
    expect(s.eventCount).toBe(0);
    const v = full(24);
    v.eventIn = 1;
    v.riot = 100;
    advanceEvents(v, 50);
    expect(v.eventCount).toBe(0);
  });

  it('nach Ablauf der Uhr kommt ein Ereignis und die nächste Uhr startet im erlaubten Abstand', () => {
    const s = full(24);
    s.eventIn = 5;
    advanceEvents(s, 6);
    expect(s.eventCount).toBe(1);
    expect(s.lastEvent).not.toBeNull();
    expect(s.eventIn).toBeGreaterThanOrEqual(BALANCE.ereignisse.abstandMin);
    expect(s.eventIn).toBeLessThanOrEqual(BALANCE.ereignisse.abstandMax);
  });

  it('Inspektion: gut bewertet gibt Prämie, schlecht kostet (nie mehr als in der Kasse)', () => {
    const e = BALANCE.ereignisse;
    const gut = full(24);
    gut.staff.wache = 4;
    gut.staff.koch = 3;
    setBeds(gut, 2);
    for (const c of gut.cells) { c.regal = 1; c.fernseher = 1; }
    setBaths(gut, 'waschbecken', 3);
    gut.hunger = 0;
    gut.dirt = 0;
    expect(prisonRating(gut).stars).toBeGreaterThanOrEqual(e.inspektionSterne);
    const g0 = gut.money;
    const ev = triggerEvent(gut, 'inspektion');
    expect(ev.outcome).toBe('gut');
    expect(gut.money).toBeGreaterThan(g0);

    const schlecht = full(24);
    schlecht.staff.wache = 0;
    schlecht.hunger = 100;
    schlecht.dirt = 100;
    schlecht.money = 3;
    expect(prisonRating(schlecht).stars).toBeLessThan(e.inspektionSterne);
    const ev2 = triggerEvent(schlecht, 'inspektion');
    expect(ev2.outcome).toBe('schlecht');
    expect(schlecht.money).toBeGreaterThanOrEqual(0);
  });

  it('Schmuggel: ohne Wachen steigt die Unruhe, mit genug Wachen gibt es Prämie', () => {
    const s = full(24);
    s.staff.wache = 0;
    s.unrest = 0;
    triggerEvent(s, 'schmuggel');
    expect(s.unrest).toBe(BALANCE.ereignisse.schmuggelUnruhe);
    const w = full(24);
    w.staff.wache = Math.ceil(24 / BALANCE.haeftlingeProWache);
    const m = w.money;
    const ev = triggerEvent(w, 'schmuggel');
    expect(ev.outcome).toBe('gut');
    expect(w.money).toBeGreaterThan(m);
    expect(w.unrest).toBe(0);
  });

  it('Grippewelle drückt die Pauschale und läuft ab', () => {
    const s = full(24);
    s.staff.wache = 4;
    const normal = incomePerSecond(s);
    triggerEvent(s, 'grippe');
    expect(incomePerSecond(s)).toBeCloseTo(normal * BALANCE.ereignisse.grippeFaktor);
    advanceEvents(s, BALANCE.ereignisse.grippeDauer + 1);
    expect(s.flu).toBe(0);
    expect(incomePerSecond(s)).toBeCloseTo(normal);
  });

  it('die Reihenfolge hängt nur von der Zählung ab und ist gemischt', () => {
    const s = newGame(0);
    const ids = new Set<string>();
    for (let i = 0; i < 40; i++) {
      s.eventCount = i;
      ids.add(nextEventId(s));
    }
    expect(ids.size).toBe(3);
  });

  it('Ereignis-Stand überlebt Export und Import', () => {
    const s = full(24);
    triggerEvent(s, 'grippe');
    const t = importString(exportString(s), 0);
    expect(t.flu).toBe(s.flu);
    expect(t.eventCount).toBe(1);
    expect(t.lastEvent?.id).toBe('grippe');
  });
});

describe('Alter Spielstand', () => {
  it('globale Stufen aus dem alten Spielstand werden auf alle Zellen und Duschräume verteilt', () => {
    const s = newGame(0);
    const alt = JSON.parse(decodeURIComponent(escape(atob(exportString(s)))));
    alt.levels.komfort = 4;
    alt.levels.duschen = 2;
    delete alt.cells;
    delete alt.baths;
    delete alt.builds;
    delete alt.questsDone;
    const t = importString(btoa(unescape(encodeURIComponent(JSON.stringify(alt)))), 0);
    expect(t.cells.every((c) => c.bett === 2 && c.regal === 1 && c.fernseher === 1)).toBe(true);
    expect(showerPoints(t, 0)).toBeGreaterThanOrEqual(2);
    expect(t.builds).toEqual([]);
    expect(t.questsDone).toEqual([]);
  });

  it('das neue Format übersteht Export und Import', () => {
    const s = newGame(0);
    s.cells[0].bett = 2;
    s.baths[0].klo[1] = 3;
    s.questsDone = [0];
    s.builds = [{ key: 'cell:1:bett', remaining: 10, total: 30 }];
    const t = importString(exportString(s), 0);
    expect(t.cells[0].bett).toBe(2);
    expect(t.baths[0].klo[1]).toBe(3);
    expect(t.questsDone).toEqual([0]);
    expect(t.builds).toEqual(s.builds);
  });
});

describe('Wachen, Unruhe & Riot', () => {
  /** Volles Gefängnis, das ohne Essen dasteht → Stress hoch */
  function hungrig(n = 24) {
    const s = full(n);
    s.staff.koch = 0;
    s.hunger = 100;
    s.dirt = 100;
    return s;
  }

  it('unter der Schwelle baut sich Unruhe ab, darüber füllt sie sich', () => {
    const ruhig = full(10);
    setBeds(ruhig, 2);
    expect(stress(ruhig)).toBeLessThan(BALANCE.riotSchwelle);
    expect(unrestPerMinute(ruhig)).toBeLessThan(0);
    const s = hungrig();
    expect(stress(s)).toBeGreaterThan(BALANCE.riotSchwelle);
    expect(unrestPerMinute(s)).toBeGreaterThan(0);
  });

  it('Wachen bremsen die Unruhe, voll bewacht um wachenBremse', () => {
    const ohne = hungrig(24);
    const mit = hungrig(24);
    mit.staff.wache = Math.ceil(24 / BALANCE.haeftlingeProWache);
    expect(guardCover(mit)).toBe(1);
    expect(unrestPerMinute(mit)).toBeCloseTo(
      (stress(mit) - BALANCE.riotSchwelle) * BALANCE.unruheProStresspunktProMinute * (1 - BALANCE.wachenBremse),
    );
    expect(unrestPerMinute(mit)).toBeLessThan(unrestPerMinute(ohne));
  });

  it('Schutzausrüstung kürzt Riots und macht die Reparatur billiger, nur bis Stufe 3', () => {
    const s = hungrig(24);
    s.staff.wache = 2;
    const dauer0 = riotDuration(s);
    const rep0 = repairCost(s);
    s.money = 1e9;
    expect(buyUpgrade(s, 'ausruestung')).toBe(true);
    expect(riotDuration(s)).toBeLessThan(dauer0);
    expect(repairCost(s)).toBeCloseTo(rep0 * (1 - BALANCE.ausruestungReparaturRabatt));
    while (buyUpgrade(s, 'ausruestung'));
    expect(s.levels.ausruestung).toBe(BALANCE.upgrades.ausruestung.maxStufe);
    expect(upgradeBlocked(s, 'ausruestung')).toBe(true);
    expect(repairCost(s)).toBeGreaterThan(0);
  });

  it('ohne Wachen werden die Häftlinge nervös: Stress steigt um stressUnbewacht', () => {
    const s = full(24);
    setBeds(s, 2);
    s.hunger = 0;
    s.dirt = 0;
    expect(stress(s)).toBeCloseTo(BALANCE.stressUnbewacht);
    s.staff.wache = 1; // halb bewacht
    expect(stress(s)).toBeCloseTo(BALANCE.stressUnbewacht / 2);
    s.staff.wache = 2;
    expect(stress(s)).toBe(0);
  });

  it('bei 100 Unruhe bricht ein Riot aus: Pauschale steht, Reparatur wird fällig, danach Ruhe', () => {
    const s = hungrig(24);
    s.money = 1e6;
    s.unrest = 99.99;
    const vorher = repairCost(s);
    const r = simulate(s, 1);
    expect(r.riots).toBe(1);
    expect(s.riot).toBeGreaterThan(0);
    expect(r.repairs).toBeCloseTo(vorher);
    expect(incomePerSecond(s)).toBe(0);
    simulate(s, BALANCE.riotDauerMinuten * 60 + 1);
    expect(s.riot).toBe(0);
    expect(s.calm).toBeGreaterThan(0);
    expect(incomePerSecond(s)).toBeGreaterThan(0);
  });

  it('Reparatur macht die Kasse nie negativ', () => {
    const s = hungrig(24);
    s.money = 3;
    s.unrest = 99.99;
    simulate(s, 1);
    expect(s.money).toBeGreaterThanOrEqual(0);
  });

  it('Wachen beenden Riots schneller', () => {
    const ohne = hungrig(24);
    const mit = hungrig(24);
    mit.staff.wache = 2;
    expect(riotDuration(mit)).toBeCloseTo(riotDuration(ohne) * (1 - BALANCE.wachenRiotKuerzung));
  });

  it('lange weg: höchstens ein Riot, egal wie lange', () => {
    const s = hungrig(24);
    s.money = 1e6;
    s.lastTick = 0;
    const r = advanceTo(s, 8 * 3600 * 1000);
    expect(r.riots).toBe(BALANCE.maxRiotsAbwesend);
    expect(r.riotSeconds).toBeLessThanOrEqual(30 * 60);
    // online (viele kleine Schritte) kann es mehrere geben – man sieht und hört sie ja kommen
    const t = hungrig(24);
    t.money = 1e6;
    let n = 0;
    for (let i = 0; i < 8 * 60; i++) n += simulate(t, 60).riots;
    expect(n).toBeGreaterThan(1);
  });

  it('alter Spielstand: keine Wachen, keine Unruhe', () => {
    const alt = { version: 1, money: 5, prisoners: 4, levels: { zellen: 0, aufnahme: 0, vertrag: 0 }, totalEarned: 0, lastTick: 0 };
    const s = importString(btoa(JSON.stringify(alt)), 0);
    expect(s.staff.wache).toBe(0);
    expect(s.unrest).toBe(0);
    expect(s.riot).toBe(0);
  });
});

describe('Strom & Wasser', () => {
  /** Spielstand mit n Häftlingen, aber ohne geschenkte Versorgung */
  function bare(n: number) {
    const s = newGame(0);
    s.prisoners = n;
    s.money = 1e9;
    return s;
  }
  /** Mehr Häftlinge, bis der Strom (bzw. das Wasser) gerade nicht mehr reicht */
  function nextToLimit(check: (s: ReturnType<typeof newGame>) => boolean) {
    const s = newGame(0);
    s.money = 1e9;
    s.levels.zellen = 0;
    let n = 0;
    for (; n < 500; n++) {
      s.prisoners = n;
      if (!check(s)) break;
    }
    return n;
  }

  it('ein neues Spiel läuft: Strom und Wasser reichen für den Anfang', () => {
    const s = newGame(0);
    expect(powerOk(s)).toBe(true);
    expect(waterOk(s)).toBe(true);
    expect(supplyProblem(s)).toBeNull();
    expect(powerSupply(s)).toBeGreaterThanOrEqual(powerDemand(s));
  });

  it('Strom ist hart: reicht er nicht, fällt er ganz aus – nicht nur ein bisschen', () => {
    const grenze = nextToLimit(powerOk);
    const s = bare(grenze - 1);
    expect(powerOk(s)).toBe(true);
    s.prisoners = grenze;
    expect(powerOk(s)).toBe(false);
    expect(supplyProblem(s)).toBe('strom');
    s.levels.generator += 1;
    expect(powerOk(s)).toBe(true);
  });

  it('Stromausfall: ohne Strom keine Pumpen, also auch kein Wasser', () => {
    const s = bare(nextToLimit(powerOk));
    s.levels.pumpe = 5; // Wasser selbst wäre mehr als genug …
    expect(waterSupply(s)).toBeGreaterThan(waterDemand(s));
    s.levels.generator = 0; // … aber die Pumpen laufen nicht ohne Strom
    expect(powerOk(s)).toBe(false);
    expect(waterOk(s)).toBe(false);
  });

  it('Wasser ist hart: zu wenig Förderung, obwohl Strom da ist', () => {
    const s = bare(nextToLimit(waterOk));
    s.levels.generator = 50;
    expect(powerOk(s)).toBe(true);
    expect(waterOk(s)).toBe(false);
    expect(supplyProblem(s)).toBe('wasser');
    s.levels.pumpe += 1;
    s.levels.generator += 1;
    expect(waterOk(s)).toBe(true);
  });

  it('Pumpen ausbauen kostet Strom', () => {
    const s = newGame(0);
    const vorher = powerDemand(s);
    s.levels.pumpe = 2;
    expect(powerDemand(s)).toBeCloseTo(vorher + 2 * BALANCE.stromProPumpenStufe);
  });

  it('ohne Wasser: Duschen fallen ganz aus, die Küche läuft nur halb', () => {
    const s = full(24);
    s.staff.koch = 10;
    s.levels.kantine = 10;
    s.levels.generator = 50;
    expect(dirtTarget(s)).toBe(0);
    expect(mealsServed(s)).toBeGreaterThan(0);
    const voll = mealsServed(s);
    s.levels.pumpe = 0; // zu wenig Wasser für 24 Häftlinge
    expect(waterOk(s)).toBe(false);
    expect(dirtTarget(s)).toBe(100);
    expect(mealsServed(s)).toBeCloseTo(voll * BALANCE.wasserKuecheAnteil);
  });

  it('Stromausfall macht Stress', () => {
    const s = full(24);
    s.staff.wache = 2;
    setBeds(s, 2);
    s.hunger = 0;
    s.dirt = 0;
    expect(stress(s)).toBe(0);
    s.levels.generator = 0;
    s.levels.pumpe = 99; // viel Wasser, aber die Pumpen brauchen Strom → Ausfall
    expect(powerOk(s)).toBe(false);
    expect(stress(s)).toBeCloseTo(BALANCE.stressStromausfall);
  });

  it('Betriebskosten laufen mit und gehen in die Bilanz ein', () => {
    const s = full(24);
    expect(utilitiesPerSecond(s)).toBeGreaterThan(0);
    expect(netPerSecond(s)).toBeCloseTo(incomePerSecond(s) - wagesPerSecond(s) - utilitiesPerSecond(s));
    const m = s.money;
    simulate(s, 10);
    expect(s.money).toBeLessThan(m + incomePerSecond(s) * 10 + 1);
  });

  it('leere Kasse: Rechnung offen, Strom wird abgestellt – und kommt zurück, sobald wieder gezahlt wird', () => {
    const s = full(24);
    s.money = 0;
    payUtilities(s, 1);
    expect(s.unpaid).toBe(true);
    expect(powerOk(s)).toBe(false);
    expect(supplyProblem(s)).toBe('rechnung');
    s.money = 1000;
    payUtilities(s, 1);
    expect(s.unpaid).toBe(false);
    expect(powerOk(s)).toBe(true);
  });

  it('ältere Spielstände bekommen genug Strom und Wasser geschenkt und stehen nicht im Dunkeln', () => {
    const alt = full(120); // viele Häftlinge, ensureSupply hat schon geholfen
    const json = JSON.parse(JSON.stringify(alt));
    delete json.levels.generator;
    delete json.levels.pumpe;
    delete json.unpaid;
    const geladen = importString(btoa(unescape(encodeURIComponent(JSON.stringify(json)))), 0);
    expect(geladen.levels.generator).toBeGreaterThan(0);
    expect(geladen.levels.pumpe).toBeGreaterThan(0);
    expect(powerOk(geladen)).toBe(true);
    expect(waterOk(geladen)).toBe(true);
  });

  it('neuer Spielstand ohne Ausbau bleibt unverändert, gespeicherte Stufen bleiben erhalten', () => {
    const s = full(24);
    s.levels.generator = 7;
    s.levels.pumpe = 3;
    const geladen = importString(exportString(s), 0);
    expect(geladen.levels.generator).toBe(7);
    expect(geladen.levels.pumpe).toBe(3);
  });
});

describe('Aufnahme: Schalter und Computer', () => {
  it('am Anfang ein Schalter, 1 Häftling pro Minute', () => {
    const s = newGame(0);
    expect(counters(s)).toBe(1);
    expect(serviceSeconds(s)).toBe(BALANCE.aufnahmeSekunden);
    expect(intakePerSecond(s) * 60).toBeCloseTo(60 / BALANCE.aufnahmeSekunden, 6);
  });

  it('Schalter-Upgrade: bis zu vier Schalter, mehr gibt es nicht', () => {
    const s = newGame(0);
    s.levels.aufnahme = 3;
    expect(counters(s)).toBe(4);
    s.levels.aufnahme = 99;
    expect(counters(s)).toBe(4);
  });

  it('Computer machen jeden Schalter schneller', () => {
    const s = newGame(0);
    const vorher = intakePerSecond(s);
    s.levels.computer = 2;
    expect(serviceSeconds(s)).toBeCloseTo(BALANCE.aufnahmeSekunden / (1 + 2 * BALANCE.upgrades.computer.wirkung), 6);
    expect(intakePerSecond(s)).toBeGreaterThan(vorher);
    s.levels.aufnahme = 3;
    expect(intakePerSecond(s)).toBeCloseTo(4 * (1 + 2 * BALANCE.upgrades.computer.wirkung) / BALANCE.aufnahmeSekunden, 6);
  });
});

describe('Haftdauer und Entlassung', () => {
  it('jeder Neuzugang bekommt eine Strafe zwischen Minimum und Maximum', () => {
    const s = newGame(0);
    s.prisoners = 4;
    simulate(s, 1);
    expect(s.sentences.length).toBe(4);
    const tag = BALANCE.tagInMinuten * 60;
    for (const v of s.sentences) {
      expect(v).toBeGreaterThan(BALANCE.haftTageMin * tag - 2);
      expect(v).toBeLessThanOrEqual(BALANCE.haftTageMax * tag);
    }
  });

  it('abgesessene Häftlinge werden entlassen: Zahl sinkt, Statistik steigt', () => {
    const s = newGame(0);
    s.prisoners = 3;
    s.sentences = [10, 20, 1e9];
    const r = simulate(s, 25);
    expect(r.freed).toBe(2);
    expect(s.released).toBe(2);
    expect(wholePrisoners(s)).toBeGreaterThanOrEqual(1);
    expect(s.sentences.length).toBe(wholePrisoners(s));
  });

  it('nach der Entlassung ist das Bett frei und die Pauschale entfällt', () => {
    const s = newGame(0);
    s.prisoners = 1;
    s.sentences = [5];
    s.levels.aufnahme = 0;
    const before = incomePerSecond(s);
    simulate(s, 10);
    expect(incomePerSecond(s)).toBeLessThan(before + 1e-9);
  });
});
