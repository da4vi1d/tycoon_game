/**
 * Balancing-Bot: spielt das Spiel mit einer einfachen, vernünftigen Strategie durch und misst,
 * wie schnell es vorangeht. Er ersetzt keinen echten Spieler, zeigt aber Sackgassen und
 * Ausreißer in `balance.ts`.
 *
 * Bericht ausgeben:  BOT_REPORT=1 npx vitest run src/game/bot.test.ts
 */
import { describe, expect, it } from 'vitest';
import { BALANCE, UPGRADE_IDS, type UpgradeId } from './balance';
import {
  BATH_ITEMS,
  CELL_ITEMS,
  activeQuests,
  advanceBuilds,
  blocks,
  buyTarget,
  buyUpgrade,
  canAffordTarget,
  canHire,
  capacity,
  claimQuest,
  hire,
  incomePerSecond,
  netPerSecond,
  newGame,
  prisonRating,
  simulate,
  stress,
  targetCost,
  upgradeBlocked,
  upgradeCost,
  wholePrisoners,
  type GameState,
  type Target,
} from './sim';

const REPORT = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.BOT_REPORT;

interface Candidate {
  name: string;
  cost: number;
  buy: () => boolean;
}

/** Alles, was der Bot gerade kaufen könnte (ohne das Geld zu prüfen) */
function candidates(s: GameState): Candidate[] {
  const out: Candidate[] = [];
  for (const id of UPGRADE_IDS as UpgradeId[]) {
    if (upgradeBlocked(s, id)) continue;
    out.push({ name: id, cost: upgradeCost(s, id), buy: () => buyUpgrade(s, id) });
  }
  const targets: Target[] = [];
  const nz = Math.ceil(capacity(s) / 2);
  for (let i = 0; i < nz; i++) for (const item of CELL_ITEMS) targets.push({ t: 'cell', i, item });
  for (let b = 0; b < blocks(s); b++) for (const item of BATH_ITEMS) for (let slot = 0; slot < BALANCE.duschraumAnzahl; slot++) targets.push({ t: 'bath', b, item, slot });
  for (const t of targets) {
    if (!canAffordTarget({ ...s, money: Infinity }, t)) continue;
    out.push({ name: `${t.t}:${t.t === 'cell' ? t.item : t.t === 'bath' ? t.item : ''}`, cost: targetCost(s, t), buy: () => buyTarget(s, t) });
  }
  return out;
}

/** Ein Zug des Bots: erst Notfälle (Personal, Strom/Wasser), sonst das Günstigste */
function botMove(s: GameState): boolean {
  for (const q of activeQuests(s)) if (claimQuest(s, q.index)) return true;
  const p = wholePrisoners(s);
  if (p > 0 && s.staff.wache * BALANCE.haeftlingeProWache < p && canHire(s, 'wache')) return hire(s, 'wache');
  if (s.staff.koch < Math.ceil(p / 12) && canHire(s, 'koch')) return hire(s, 'koch');
  const cs = candidates(s).sort((a, b) => a.cost - b.cost);
  // Nicht auf etwas Teures sparen, wenn etwas Günstiges geht: einfach das Günstigste kaufen
  for (const c of cs) if (s.money >= c.cost) return c.buy();
  return false;
}

interface Row {
  hour: number;
  money: number;
  prisoners: number;
  capacity: number;
  blocks: number;
  incomePerMin: number;
  netPerMin: number;
  stars: number;
  stress: number;
  riots: number;
  quests: number;
}

/** Ist alles in Block b (Zellen und Duschraum) auf Maximum? */
function blockMaxed(s: GameState, b: number): boolean {
  const per = BALANCE.bettenProBlock / 2;
  for (let i = b * per; i < (b + 1) * per; i++) {
    for (const item of CELL_ITEMS) if (!s.cells[i] || s.cells[i][item] < BALANCE.zellenObjekte[item].kosten.length) return false;
  }
  const bt = s.baths[b];
  if (!bt) return false;
  for (const item of BATH_ITEMS) for (const v of bt[item]) if (v < BALANCE.duschraumObjekte[item].kosten.length) return false;
  return true;
}

/** Wann (Stunden) ist Block 0 komplett auf Maximum? null = in `hours` nicht geschafft */
export function hoursToMaxFirstBlock(hours: number, step = 30): number | null {
  const s = newGame(0);
  for (let t = 0; t < hours * 3600; t += step) {
    simulate(s, step);
    for (let k = 0; k < 20 && botMove(s); k++);
    if (blockMaxed(s, 0)) return Math.round(((t + step) / 3600) * 10) / 10;
  }
  return null;
}

export function playBot(hours: number, step = 10, unit = 3600): Row[] {
  const s = newGame(0);
  const rows: Row[] = [];
  let next = 1;
  for (let t = 0; t < hours * unit; t += step) {
    simulate(s, step, { maxRiots: undefined });
    for (let k = 0; k < 20 && botMove(s); k++); // pro Schritt mehrere Käufe möglich
    advanceBuilds(s, 0);
    if ((t + step) / unit >= next) {
      rows.push({
        hour: next,
        money: Math.round(s.money),
        prisoners: wholePrisoners(s),
        capacity: capacity(s),
        blocks: blocks(s),
        incomePerMin: Math.round(incomePerSecond(s) * 60),
        netPerMin: Math.round(netPerSecond(s) * 60),
        stars: Math.round(prisonRating(s).stars * 10) / 10,
        stress: Math.round(stress(s)),
        riots: s.riots,
        quests: s.questsDone.length,
      });
      next++;
    }
  }
  return rows;
}

describe('Balancing-Bot', () => {
  const rows = playBot(24, 30);

  it('Frühphase: Minuten-Bericht (nur mit BOT_REPORT)', () => {
    const fruehe = playBot(30, 10, 60);
    if (REPORT) {
      console.log('Minute | Geld | Häftlinge/Platz | Blöcke | Einnahmen/Min | Sterne | Stress | Riots | Aufträge');
      for (const r of fruehe.filter((x) => [1, 2, 3, 5, 8, 10, 15, 20, 30].includes(x.hour))) console.log(`${r.hour} | ${r.money} | ${r.prisoners}/${r.capacity} | ${r.blocks} | ${r.incomePerMin} | ${r.stars} | ${r.stress} | ${r.riots} | ${r.quests}`);
    }
    expect(fruehe.length).toBe(30);
  });

  it('der Bot kommt voran: Einnahmen und Gefängnisgröße wachsen, nie Stillstand', () => {
    if (REPORT) {
      console.log('Stunde | Geld | Häftlinge/Platz | Blöcke | Einnahmen/Min | Netto/Min | Sterne | Stress | Riots | Aufträge');
      for (const r of rows) console.log(`${r.hour} | ${r.money} | ${r.prisoners}/${r.capacity} | ${r.blocks} | ${r.incomePerMin} | ${r.netPerMin} | ${r.stars} | ${r.stress} | ${r.riots} | ${r.quests}`);
    }
    for (let i = 1; i < rows.length; i++) expect(rows[i].incomePerMin).toBeGreaterThanOrEqual(rows[i - 1].incomePerMin * 0.7);
    expect(rows[rows.length - 1].incomePerMin).toBeGreaterThan(rows[0].incomePerMin);
  });

  it.skipIf(!REPORT)('Sweep: Block A auf Maximum je Kostenskala (nur mit BOT_REPORT)', () => {
    const alt = BALANCE.kostenSkala;
    for (const k of [10, 30, 100, 300]) {
      (BALANCE as { kostenSkala: number }).kostenSkala = k;
      console.log('Skala', k, '→ Block A max nach', hoursToMaxFirstBlock(200, 60), 'Std.');
    }
    (BALANCE as { kostenSkala: number }).kostenSkala = alt;
  }, 120000);

  it('Block A ist nach etwa einem Tag Bot-Spielzeit komplett ausgebaut (Ziel 8 bis 36 Stunden)', () => {
    const h = hoursToMaxFirstBlock(72);
    if (REPORT) console.log('Block A auf Maximum nach (Stunden):', h);
    expect(h).not.toBeNull();
    expect(h!).toBeGreaterThanOrEqual(8);
    expect(h!).toBeLessThanOrEqual(36);
  });

  it('der Bot kommt in den ersten Stunden zu einem zweiten Block', () => {
    expect(rows.slice(0, 4).some((r) => r.blocks >= 2)).toBe(true);
  });

  it('mit vernünftigem Spiel gibt es keine Riot-Serie', () => {
    expect(rows[rows.length - 1].riots).toBeLessThanOrEqual(3);
  });
});
