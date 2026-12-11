/**
 * Die Simulation: reine Zahlen, kein DOM, keine Grafik.
 * Alles ist zeitbasiert (Sekunden seit dem letzten Schritt), damit
 * gedrosselte Hintergrund-Tabs und Offline-Fortschritt identisch funktionieren.
 */
import { BALANCE, UPGRADE_IDS, type UpgradeId } from './balance';

export interface GameState {
  version: 1;
  money: number;
  /** Kommazahl: Häftlinge "tröpfeln" kontinuierlich rein, gezählt wird nur ganze */
  prisoners: number;
  levels: Record<UpgradeId, number>;
  totalEarned: number;
  /** Simulierte Sekunden seit Spielbeginn – daraus rechnet sich die Spieluhr */
  time: number;
  /** Angestelltes Personal je Sorte (Schlüssel aus BALANCE.personal) */
  staff: Record<string, number>;
  /** Streikt das Personal gerade, weil die Kasse die Gehälter nicht deckt? */
  strike: boolean;
  /** Zeitstempel (ms) bis zu dem simuliert wurde */
  lastTick: number;
}

export function newGame(now: number): GameState {
  const levels = Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<UpgradeId, number>;
  return {
    version: 1,
    money: BALANCE.startGeld,
    prisoners: 0,
    levels,
    totalEarned: 0,
    time: 0,
    staff: {},
    strike: false,
    lastTick: now,
  };
}

// ---------- abgeleitete Werte ----------

export function capacity(s: GameState): number {
  return BALANCE.startBetten + s.levels.zellen * BALANCE.upgrades.zellen.wirkung;
}

export function intakePerSecond(s: GameState): number {
  return (BALANCE.aufnahmeProMinute / 60) * (1 + s.levels.aufnahme * BALANCE.upgrades.aufnahme.wirkung);
}

export function incomePerPrisoner(s: GameState): number {
  return BALANCE.pauschaleProHaeftling * (1 + s.levels.vertrag * BALANCE.upgrades.vertrag.wirkung);
}

export function wholePrisoners(s: GameState): number {
  return Math.floor(s.prisoners + 1e-9);
}

export function incomePerSecond(s: GameState): number {
  return wholePrisoners(s) * incomePerPrisoner(s);
}

/** Gehälter aller Angestellten in € pro Sekunde (auch während eines Streiks – so viel *wäre* fällig) */
export function wagesPerSecond(s: GameState): number {
  let sum = 0;
  for (const [id, count] of Object.entries(s.staff)) {
    const p = BALANCE.personal[id];
    if (p) sum += (count * p.gehaltProMinute) / 60;
  }
  return sum;
}

/** Einnahmen minus Gehälter, € pro Sekunde. Kann negativ sein – die Kasse selbst aber nie. */
export function netPerSecond(s: GameState): number {
  return incomePerSecond(s) - wagesPerSecond(s);
}

// ---------- Spieluhr ----------

export interface Clock {
  /** Spieltag, ab 1 */
  day: number;
  /** Spielstunde 0–23 */
  hour: number;
  /** Spielminute 0–59 */
  minute: number;
}

const DAY_SECONDS = BALANCE.tagInMinuten * 60;

/** Spieluhr aus der simulierten Zeit: 24 Spielstunden = BALANCE.tagInMinuten echte Minuten */
export function clock(s: GameState): Clock {
  const t = s.time + (BALANCE.startUhrzeit / 24) * DAY_SECONDS;
  const day = Math.floor(t / DAY_SECONDS) + 1;
  const minutesOfDay = Math.floor((((t % DAY_SECONDS) / DAY_SECONDS) * 24 * 60) + 1e-6);
  return { day, hour: Math.floor(minutesOfDay / 60) % 24, minute: minutesOfDay % 60 };
}

/**
 * Gehälter für `dt` Sekunden zahlen. Alles oder nichts: Reicht die Kasse nicht,
 * streikt das Personal (kein Gehalt, keine Arbeit) – die Kasse geht nie ins Minus.
 */
export function payWages(s: GameState, dt: number): void {
  const due = wagesPerSecond(s) * dt;
  if (due <= 0) {
    s.strike = false;
    return;
  }
  if (s.money >= due) {
    s.money -= due;
    s.strike = false;
  } else {
    s.strike = true;
  }
}

export function upgradeCost(s: GameState, id: UpgradeId): number {
  const u = BALANCE.upgrades[id];
  return Math.ceil(u.basisKosten * Math.pow(u.kostenFaktor, s.levels[id]));
}

// ---------- Aktionen ----------

export function canAfford(s: GameState, id: UpgradeId): boolean {
  return s.money >= upgradeCost(s, id);
}

export function buyUpgrade(s: GameState, id: UpgradeId): boolean {
  const cost = upgradeCost(s, id);
  if (s.money < cost) return false;
  s.money -= cost;
  s.levels[id] += 1;
  return true;
}

// ---------- Zeit ----------

export interface StepResult {
  seconds: number;
  earned: number;
  newPrisoners: number;
}

/** Größter Einzelschritt. Kleine Schritte halten die Rechnung bei langen Pausen genau. */
const MAX_STEP = 1;

/** Simuliert `seconds` Sekunden. Verändert `s` direkt. */
export function simulate(s: GameState, seconds: number): StepResult {
  const before = { money: s.money, prisoners: wholePrisoners(s) };
  let left = Math.max(0, seconds);
  while (left > 0) {
    const dt = Math.min(MAX_STEP, left);
    // erst kassieren (mit dem Stand zu Beginn des Schritts), dann Gehälter, dann Neuzugänge
    const earned = incomePerSecond(s) * dt;
    s.money += earned;
    s.totalEarned += earned;
    payWages(s, dt);
    s.prisoners = Math.min(capacity(s), s.prisoners + intakePerSecond(s) * dt);
    s.time += dt;
    left -= dt;
  }
  return {
    seconds,
    earned: s.money - before.money,
    newPrisoners: wholePrisoners(s) - before.prisoners,
  };
}

/** Bringt den Spielstand auf `now`. Offline-Zeit wird auf das Maximum begrenzt. */
export function advanceTo(s: GameState, now: number): StepResult {
  const maxSeconds = BALANCE.offlineMaxStunden * 3600;
  const elapsed = Math.min(Math.max(0, (now - s.lastTick) / 1000), maxSeconds);
  s.lastTick = now;
  return simulate(s, elapsed);
}
