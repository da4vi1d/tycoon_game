/**
 * Die Simulation: reine Zahlen, kein DOM, keine Grafik.
 * Alles ist zeitbasiert (Sekunden seit dem letzten Schritt), damit
 * gedrosselte Hintergrund-Tabs und Offline-Fortschritt identisch funktionieren.
 */
import { mulberry32 } from '../world/rng';
import { BALANCE, STAFF_IDS, UPGRADE_IDS, type StaffId, type UpgradeId } from './balance';

export interface GameState {
  version: 1;
  money: number;
  /** Kommazahl: Häftlinge "tröpfeln" kontinuierlich rein, gezählt wird nur ganze */
  prisoners: number;
  /** Restliche Haftdauer (Sekunden) je Häftling, in der Reihenfolge der Aufnahme */
  sentences: number[];
  /** Entlassene insgesamt (Statistik, nebenbei Zufallsquelle für neue Strafen) */
  released: number;
  levels: Record<UpgradeId, number>;
  totalEarned: number;
  /** Simulierte Sekunden seit Spielbeginn – daraus rechnet sich die Spieluhr */
  time: number;
  /** Angestelltes Personal je Sorte */
  staff: Record<StaffId, number>;
  /** Hunger im Block, 0 (satt) bis 100 (niemand kriegt was) */
  hunger: number;
  /** Dreck (fehlende Duschen), 0 (sauber) bis 100 */
  dirt: number;
  /** Unruhe 0–100: bei 100 bricht ein Riot aus */
  unrest: number;
  /** Laufender Riot: noch so viele Sekunden (0 = kein Riot) */
  riot: number;
  /** Ruhe nach einem Riot: noch so viele Sekunden */
  calm: number;
  /** Riots insgesamt (Statistik) */
  riots: number;
  /** Streikt das Personal gerade, weil die Kasse die Gehälter nicht deckt? */
  strike: boolean;
  /** Ist die Strom-/Wasserrechnung offen, weil die Kasse sie nicht deckt? Dann wird der Strom abgestellt */
  unpaid: boolean;
  /** Zeitstempel (ms) bis zu dem simuliert wurde */
  lastTick: number;
}

export function newGame(now: number): GameState {
  const levels = Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<UpgradeId, number>;
  return {
    version: 1,
    money: BALANCE.startGeld,
    prisoners: 0,
    sentences: [],
    released: 0,
    levels,
    totalEarned: 0,
    time: 0,
    staff: { ...BALANCE.startPersonal },
    hunger: 0,
    dirt: 0,
    unrest: 0,
    riot: 0,
    calm: 0,
    riots: 0,
    strike: false,
    unpaid: false,
    lastTick: now,
  };
}

// ---------- abgeleitete Werte ----------

export function capacity(s: GameState): number {
  return BALANCE.startBetten + s.levels.zellen * BALANCE.upgrades.zellen.wirkung;
}

/** Zellenblöcke (Block A ist immer da) */
export function blocks(s: GameState): number {
  return 1 + s.levels.block * BALANCE.upgrades.block.wirkung;
}

/** Mehr Betten passen in die vorhandenen Blöcke nicht */
export function maxBeds(s: GameState): number {
  return BALANCE.bettenProBlock * blocks(s);
}

/** Kann dieses Upgrade gerade gar nicht gekauft werden (unabhängig vom Geld)? */
export function upgradeBlocked(s: GameState, id: UpgradeId): boolean {
  if (id === 'zellen') return capacity(s) + BALANCE.upgrades.zellen.wirkung > maxBeds(s);
  const u = BALANCE.upgrades[id] as { maxStufe?: number; braucht?: UpgradeId };
  if (u.maxStufe !== undefined && s.levels[id] >= u.maxStufe) return true;
  if (u.braucht && s.levels[u.braucht] <= 0) return true;
  return false;
}

/** Fehlt nur ein anderes Upgrade (z. B. Fernseher ohne Regal)? */
export function upgradeNeeds(s: GameState, id: UpgradeId): UpgradeId | null {
  const u = BALANCE.upgrades[id] as { braucht?: UpgradeId };
  return u.braucht && s.levels[u.braucht] <= 0 ? u.braucht : null;
}

/** Zufriedenheit 0–100 aus der Zellen-Ausstattung */
export function happiness(s: GameState): number {
  const up = BALANCE.upgrades;
  const f = BALANCE.freizeit;
  return Math.min(
    100,
    s.levels.regal * up.regal.wirkung +
      s.levels.fernseher * up.fernseher.wirkung +
      s.levels.basketball * f.basketball.zufrieden +
      s.levels.bibliothek * f.bibliothek.zufrieden,
  );
}

/** Stress-Punkte, die Hof, Basketball, Gym und Bibliothek abziehen */
export function freizeitStress(s: GameState): number {
  const f = BALANCE.freizeit;
  return s.levels.hof * f.hof.stress + s.levels.basketball * f.basketball.stress + s.levels.gym * f.gym.stress + s.levels.bibliothek * f.bibliothek.stress;
}

/** Besetzte Schalter in der Aufnahme: 1 am Anfang, bis zu 4 mit dem Upgrade „Schalter“ */
export function counters(s: GameState): number {
  return 1 + Math.min(s.levels.aufnahme, BALANCE.upgrades.aufnahme.maxStufe);
}

/** Wie lange ein Schalter pro Häftling braucht (Sekunden); Computer machen es schneller */
export function serviceSeconds(s: GameState): number {
  const stufe = Math.min(s.levels.computer, BALANCE.upgrades.computer.maxStufe);
  return BALANCE.aufnahmeSekunden / (1 + stufe * BALANCE.upgrades.computer.wirkung);
}

/** Neuzugänge pro Sekunde: alle Schalter zusammen */
export function intakePerSecond(s: GameState): number {
  return counters(s) / serviceSeconds(s);
}

export function incomePerPrisoner(s: GameState): number {
  return BALANCE.pauschaleProHaeftling * (1 + s.levels.vertrag * BALANCE.upgrades.vertrag.wirkung);
}

export function wholePrisoners(s: GameState): number {
  return Math.floor(s.prisoners + 1e-9);
}

/** Schlafmangel 0–100: wie unbequem die Zellen sind (hängt nur am Ausbau, ändert sich sofort) */
export function sleepLack(s: GameState): number {
  return Math.max(0, BALANCE.schlafMangelBasis - s.levels.komfort * BALANCE.upgrades.komfort.wirkung);
}

/** Stress, 0–100: gewichteter Mix der Bedürfnisse (Gewichte in balance.ts) plus Nervosität, wo Wachen fehlen */
export function stress(s: GameState): number {
  const g = BALANCE.stressGewichte;
  const calm = s.calm > 0 ? BALANCE.ruheStressSenkung : 0;
  const unguarded = BALANCE.stressUnbewacht * (1 - guardCover(s));
  const happy = happiness(s) * BALANCE.zufriedenheitGegenStress;
  const dark = powerOk(s) ? 0 : BALANCE.stressStromausfall;
  return Math.min(100, Math.max(0, g.hunger * s.hunger + g.dreck * s.dirt + g.schlaf * sleepLack(s) + unguarded + dark - happy - calm - freizeitStress(s)));
}

// ---------- Wachen, Unruhe, Riot ----------

/** Wie gut der Block bewacht ist: 0 = keine Wachen, 1 = genug für alle (wer streikt, zählt nicht) */
export function guardCover(s: GameState): number {
  const p = wholePrisoners(s);
  if (p <= 0) return 1;
  // Mit Hof müssen mehr Leute draußen im Blick behalten werden
  const aufschlag = 1 + (s.levels.hof > 0 ? BALANCE.hofWachenAufschlag : 0);
  return Math.min(1, (workingStaff(s, 'wache') * BALANCE.haeftlingeProWache) / (p * aufschlag));
}

/** Wie schnell sich die Unruhe gerade ändert, Punkte pro Minute (negativ = sie baut sich ab) */
export function unrestPerMinute(s: GameState): number {
  const over = stress(s) - BALANCE.riotSchwelle;
  if (over <= 0) return -BALANCE.unruheAbbauProMinute;
  return over * BALANCE.unruheProStresspunktProMinute * (1 - BALANCE.wachenBremse * guardCover(s));
}

/** So lange würde ein Riot jetzt dauern (Sekunden) */
export function riotDuration(s: GameState): number {
  const cut = BALANCE.wachenRiotKuerzung + BALANCE.ausruestungRiotKuerzung * s.levels.ausruestung;
  return BALANCE.riotDauerMinuten * 60 * (1 - cut * guardCover(s)) * (1 + s.levels.gym * BALANCE.gymRiotAufschlag);
}

/** Reparaturkosten eines Riots: ein paar Minuten der normalen Einnahmen */
export function repairCost(s: GameState): number {
  const rabatt = 1 - BALANCE.ausruestungReparaturRabatt * s.levels.ausruestung;
  return wholePrisoners(s) * incomePerPrisoner(s) * BALANCE.reparaturMinutenEinnahmen * 60 * rabatt;
}

/** Anteil der Pauschale, den der Staat bei diesem Stress noch zahlt (1 = voll) */
export function stressFactor(s: GameState): number {
  return 1 - BALANCE.stressPauschaleAbzug * (stress(s) / 100);
}

/** Während eines Riots zahlt der Staat nichts */
export function incomePerSecond(s: GameState): number {
  if (s.riot > 0) return 0;
  return wholePrisoners(s) * incomePerPrisoner(s) * stressFactor(s);
}

// ---------- Kantine ----------

/** Köche, die gerade wirklich arbeiten (beim Streik: keiner) */
export function workingStaff(s: GameState, id: StaffId): number {
  return s.strike ? 0 : s.staff[id];
}

/** Was die Kantine an Plätzen/Ausgabe schafft, Portionen pro Minute */
export function canteenCapacity(s: GameState): number {
  return BALANCE.kantineBasisPortionenProMinute + s.levels.kantine * BALANCE.upgrades.kantine.wirkung;
}

/** Was die Köche schaffen, Portionen pro Minute */
export function cookOutput(s: GameState): number {
  return workingStaff(s, 'koch') * BALANCE.kochPortionenProMinute;
}

/** Tatsächlich ausgegebene Portionen pro Minute: das Kleinere von Kantine und Köchen */
export function mealsServed(s: GameState): number {
  const dry = waterOk(s) ? 1 : BALANCE.wasserKuecheAnteil;
  return Math.min(canteenCapacity(s), cookOutput(s)) * dry;
}

/** Bedarf aller Häftlinge, Portionen pro Minute */
export function mealsNeeded(s: GameState): number {
  return (wholePrisoners(s) * BALANCE.mahlzeitenProTag) / BALANCE.tagInMinuten;
}

/** Wohin der Hunger gerade läuft: fehlender Anteil am Essen, 0–100 */
export function hungerTarget(s: GameState): number {
  const need = mealsNeeded(s);
  if (need <= 0) return 0;
  return 100 * (1 - Math.min(1, mealsServed(s) / need));
}

// ---------- Duschen ----------

/** Duschplätze pro Block */
export function showerPlaces(s: GameState): number {
  return BALANCE.duschPlaetzeBasis + s.levels.duschen * BALANCE.upgrades.duschen.wirkung;
}

/** Häftlinge in Block b (die Blöcke werden der Reihe nach belegt, wie in der Welt) */
export function prisonersInBlock(s: GameState, b: number): number {
  return Math.min(BALANCE.bettenProBlock, Math.max(0, wholePrisoners(s) - b * BALANCE.bettenProBlock));
}

/** Duschgänge pro Minute: Bedarf und was die Duschen des eigenen Blocks schaffen */
export function showerStats(s: GameState): { need: number; served: number; perBlock: number } {
  const perBlock = showerPlaces(s) * BALANCE.duschgaengeProPlatzProMinute;
  let need = 0;
  let served = 0;
  for (let b = 0; b < blocks(s); b++) {
    const n = (prisonersInBlock(s, b) * BALANCE.duschenProTag) / BALANCE.tagInMinuten;
    need += n;
    // jede Dusche hilft nur ihrem eigenen Block; ohne Wasser läuft keine
    served += waterOk(s) ? Math.min(n, perBlock) : 0;
  }
  return { need, served, perBlock };
}

/** Wohin der Dreck gerade läuft: fehlender Anteil an Duschgängen, 0–100 */
export function dirtTarget(s: GameState): number {
  const { need, served } = showerStats(s);
  return need <= 0 ? 0 : 100 * (1 - served / need);
}

// ---------- Strom & Wasser ----------

/** Was die Generatoren liefern, kW */
export function powerSupply(s: GameState): number {
  return BALANCE.stromBasis + s.levels.generator * BALANCE.upgrades.generator.wirkung;
}

/** Strom, den die Pumpen selbst brauchen, kW */
export function pumpPower(s: GameState): number {
  return BALANCE.stromPumpeBasis + s.levels.pumpe * BALANCE.stromProPumpenStufe;
}

/** Was das Gefängnis gerade an Strom braucht, kW (inklusive der Pumpen) */
export function powerDemand(s: GameState): number {
  return (
    BALANCE.stromGrund +
    blocks(s) * BALANCE.stromProBlock +
    wholePrisoners(s) * BALANCE.stromProHaeftling +
    pumpPower(s)
  );
}

/** Läuft der Strom? Nur wenn die Generatoren reichen UND die Rechnung bezahlt ist. Hart: kein halber Strom. */
export function powerOk(s: GameState): boolean {
  return !s.unpaid && powerSupply(s) + 1e-9 >= powerDemand(s);
}

/** Was die Pumpen fördern (Einheiten/Min.) – ohne Strom nichts */
export function waterSupply(s: GameState): number {
  return BALANCE.wasserBasis + s.levels.pumpe * BALANCE.upgrades.pumpe.wirkung;
}

/** Wasserbedarf aller Häftlinge (Einheiten/Min.) */
export function waterDemand(s: GameState): number {
  return wholePrisoners(s) * BALANCE.wasserProHaeftling;
}

/** Fließt das Wasser? Braucht Strom für die Pumpen und genug Förderleistung. Hart: ganz oder gar nicht. */
export function waterOk(s: GameState): boolean {
  return powerOk(s) && waterSupply(s) + 1e-9 >= waterDemand(s);
}

/** Warum läuft etwas nicht? Für Anzeige und Meldungen */
export type SupplyProblem = 'rechnung' | 'strom' | 'wasser' | null;
export function supplyProblem(s: GameState): SupplyProblem {
  if (s.unpaid) return 'rechnung';
  if (!powerOk(s)) return 'strom';
  if (!waterOk(s)) return 'wasser';
  return null;
}

/** Betriebskosten für Strom und Wasser in € pro Sekunde */
export function utilitiesPerSecond(s: GameState): number {
  return (powerDemand(s) * BALANCE.stromPreisProMinute + waterDemand(s) * BALANCE.wasserPreisProMinute) / 60;
}

/** Rechnung für `dt` Sekunden zahlen. Alles oder nichts: Wer nicht zahlen kann, sitzt im Dunkeln. */
export function payUtilities(s: GameState, dt: number): void {
  const due = utilitiesPerSecond(s) * dt;
  if (s.money >= due) {
    s.money -= due;
    s.unpaid = false;
  } else {
    s.unpaid = true;
  }
}

/**
 * Für ältere Spielstände ohne Strom und Wasser: Generatoren und Pumpen werden so weit
 * geschenkt, dass nichts sofort ausfällt (niemand soll beim Laden im Dunkeln stehen).
 */
export function ensureSupply(s: GameState): void {
  for (let i = 0; i < 1000 && powerSupply(s) < powerDemand(s); i++) s.levels.generator += 1;
  for (let i = 0; i < 1000 && waterSupply(s) < waterDemand(s); i++) {
    s.levels.pumpe += 1;
    for (let j = 0; j < 1000 && powerSupply(s) < powerDemand(s); j++) s.levels.generator += 1;
  }
}

// ---------- Personal ----------

export function canHire(s: GameState, id: StaffId): boolean {
  return s.money >= BALANCE.personal[id].einstellKosten;
}

export function hire(s: GameState, id: StaffId): boolean {
  const cost = BALANCE.personal[id].einstellKosten;
  if (s.money < cost) return false;
  s.money -= cost;
  s.staff[id] += 1;
  return true;
}

/** Entlassen: kostet nichts, bringt nichts zurück */
export function fire(s: GameState, id: StaffId): boolean {
  if (s.staff[id] <= 0) return false;
  s.staff[id] -= 1;
  return true;
}

/** Gehälter aller Angestellten in € pro Sekunde (auch während eines Streiks – so viel *wäre* fällig) */
export function wagesPerSecond(s: GameState): number {
  let sum = 0;
  for (const id of STAFF_IDS) sum += (s.staff[id] * BALANCE.personal[id].gehaltProMinute) / 60;
  return sum;
}

/** Einnahmen minus Gehälter und Betriebskosten, € pro Sekunde. Kann negativ sein – die Kasse selbst aber nie. */
export function netPerSecond(s: GameState): number {
  return incomePerSecond(s) - wagesPerSecond(s) - utilitiesPerSecond(s);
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

export type Phase = (typeof BALANCE.tagesplan)[number]['phase'];

/** Welche Tagesphase ist zur Spielstunde h (0–24, mit Nachkomma)? */
export function phaseAt(h: number): Phase {
  for (const e of BALANCE.tagesplan) {
    const inside = e.von > e.bis ? h >= e.von || h < e.bis : h >= e.von && h < e.bis;
    if (inside) return e.phase;
  }
  return 'einschluss';
}

/**
 * NUR DARSTELLUNG: Was die Uhr gerade für die Männchen bedeutet.
 * `phase` kommt aus dem Tagesplan (balance.ts); meal/shower gelten nur, wenn die Küche/das Wasser auch liefert.
 */
export function dayPhase(s: GameState): { meal: boolean; night: boolean; shower: boolean; phase: Phase } {
  const c = clock(s);
  const phase = phaseAt(c.hour + c.minute / 60);
  return {
    meal: phase === 'essen' && mealsServed(s) > 0,
    night: phase === 'nachtruhe',
    shower: phase === 'duschen' && waterOk(s),
    phase,
  };
}

/** Zustand eines Raums für die Optik: -1 = Ruine (noch nicht renoviert), 0 = ranzig … 3 = top */
export function roomCondition(s: GameState, type: string): number {
  const L = s.levels;
  let level: number;
  switch (type) {
    case 'hof':
      if (L.hof <= 0) return -1;
      level = L.hof + L.basketball + L.gym;
      break;
    case 'bibliothek':
      if (L.bibliothek <= 0) return -1;
      level = L.bibliothek;
      break;
    case 'zelle':
    case 'flur':
      level = L.komfort + L.regal + L.fernseher;
      type = 'zelle';
      break;
    case 'kantine': level = L.kantine; break;
    case 'duschen': level = L.duschen; break;
    case 'strom': level = L.generator; break;
    case 'wasser': level = L.pumpe; break;
    case 'aufnahme': level = L.aufnahme; break;
    case 'verwaltung': level = L.vertrag; break;
    case 'wachraum': level = L.ausruestung; break;
    default: return 0;
  }
  const t = BALANCE.zustandSchwellen[type] ?? [];
  return t.filter((x) => level >= x).length;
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
  return !upgradeBlocked(s, id) && s.money >= upgradeCost(s, id);
}

export function buyUpgrade(s: GameState, id: UpgradeId): boolean {
  const cost = upgradeCost(s, id);
  if (upgradeBlocked(s, id) || s.money < cost) return false;
  s.money -= cost;
  s.levels[id] += 1;
  return true;
}

// ---------- Zeit ----------

export interface StepResult {
  seconds: number;
  earned: number;
  newPrisoners: number;
  /** Entlassene in diesem Zeitraum */
  freed: number;
  /** Riots, die in dieser Zeit ausgebrochen sind */
  riots: number;
  /** Reparaturkosten dafür */
  repairs: number;
  /** Sekunden Stillstand durch Riots */
  riotSeconds: number;
}

export interface SimOptions {
  /** Höchstens so viele Riots in diesem Zeitraum (Abwesenheit); danach bleibt die Unruhe knapp unter 100 */
  maxRiots?: number;
}

/** Wert läuft mit höchstens `step` auf das Ziel zu, ohne darüber hinaus */
function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(target, v + step) : Math.max(target, v - step);
}

/** Zufällige Haftdauer in Sekunden (zwischen haftTageMin und haftTageMax Spieltagen) */
export function drawSentence(s: GameState): number {
  const r = mulberry32(Math.floor(s.time * 1000) * 31 + s.sentences.length * 7919 + s.released * 104729)();
  const tage = BALANCE.haftTageMin + r * (BALANCE.haftTageMax - BALANCE.haftTageMin);
  return tage * BALANCE.tagInMinuten * 60;
}

/** Größter Einzelschritt. Kleine Schritte halten die Rechnung bei langen Pausen genau. */
const MAX_STEP = 1;

/** Simuliert `seconds` Sekunden. Verändert `s` direkt. */
export function simulate(s: GameState, seconds: number, opts: SimOptions = {}): StepResult {
  const before = { money: s.money, prisoners: wholePrisoners(s) };
  let riots = 0;
  let freed = 0;
  let repairs = 0;
  let riotSeconds = 0;
  let left = Math.max(0, seconds);
  while (left > 0) {
    const dt = Math.min(MAX_STEP, left);
    // erst kassieren (mit dem Stand zu Beginn des Schritts), dann Gehälter, dann Neuzugänge
    const earned = incomePerSecond(s) * dt;
    s.money += earned;
    s.totalEarned += earned;
    payWages(s, dt);
    payUtilities(s, dt);
    // Hunger läuft gleichmäßig auf seinen Zielwert zu (nie darüber hinaus)
    s.hunger = approach(s.hunger, hungerTarget(s), (BALANCE.hungerTempoProMinute / 60) * dt);
    s.dirt = approach(s.dirt, dirtTarget(s), (BALANCE.dreckTempoProMinute / 60) * dt);
    s.prisoners = Math.min(capacity(s), s.prisoners + intakePerSecond(s) * dt);
    // jeder neue Häftling bekommt seine Strafe; abgesessene werden entlassen
    for (let n = wholePrisoners(s); s.sentences.length < n; ) s.sentences.push(drawSentence(s));
    let free = 0;
    for (let i = s.sentences.length - 1; i >= 0; i--) {
      s.sentences[i] -= dt;
      if (s.sentences[i] <= 0) {
        s.sentences.splice(i, 1);
        free++;
      }
    }
    if (free > 0) {
      s.prisoners = Math.max(0, s.prisoners - free);
      s.released += free;
      freed += free;
    }
    // Riot läuft: abwarten, bis die Wachen ihn beendet haben; danach ist erst mal Ruhe
    if (s.riot > 0) {
      riotSeconds += Math.min(dt, s.riot);
      s.riot = Math.max(0, s.riot - dt);
      if (s.riot === 0) s.calm = BALANCE.ruheNachRiotMinuten * 60;
    } else {
      s.calm = Math.max(0, s.calm - dt);
      s.unrest = Math.min(100, Math.max(0, s.unrest + (unrestPerMinute(s) / 60) * dt));
      if (s.unrest >= 100) {
        if (opts.maxRiots === undefined || riots < opts.maxRiots) {
          const cost = Math.min(s.money, repairCost(s));
          s.money -= cost;
          repairs += cost;
          s.riot = riotDuration(s);
          s.unrest = 0;
          s.riots += 1;
          riots += 1;
        } else {
          s.unrest = 99.9; // abwesend: kein zweiter Riot
        }
      }
    }
    s.time += dt;
    left -= dt;
  }
  return {
    seconds,
    earned: s.money - before.money,
    newPrisoners: wholePrisoners(s) - before.prisoners + freed,
    freed,
    riots,
    repairs,
    riotSeconds,
  };
}

/** Bringt den Spielstand auf `now`. Offline-Zeit wird auf das Maximum begrenzt. */
export function advanceTo(s: GameState, now: number): StepResult {
  const maxSeconds = BALANCE.offlineMaxStunden * 3600;
  const elapsed = Math.min(Math.max(0, (now - s.lastTick) / 1000), maxSeconds);
  s.lastTick = now;
  // Lange weg (Tab zu, Rechner aus): höchstens ein Riot – ärgerlich, aber nicht ruinös
  const away = elapsed >= BALANCE.abwesendAbSekunden;
  return simulate(s, elapsed, away ? { maxRiots: BALANCE.maxRiotsAbwesend } : {});
}
