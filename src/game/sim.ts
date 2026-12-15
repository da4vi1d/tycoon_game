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
  /** Ausbau jeder einzelnen Zelle (Index = Zellennummer, 0-basiert) */
  cells: CellUp[];
  /** Ausbau des Duschraums je Zellenblock */
  baths: BathUp[];
  /** Bauaufträge in Reihenfolge: die ersten `bauSlots` werden gebaut, der Rest wartet (Geld ist schon bezahlt) */
  builds: Build[];
  /** Erledigte und abgeholte Aufträge (Index in `BALANCE.auftraege`) */
  questsDone: number[];
  /** Zufällige Ereignisse: Sekunden bis zum nächsten, laufende Grippewelle (Sekunden) und das letzte Ergebnis für die Anzeige */
  eventIn: number;
  flu: number;
  eventCount: number;
  lastEvent: GameEvent | null;
}

export type EventId = 'inspektion' | 'schmuggel' | 'grippe';
export interface GameEvent {
  id: EventId;
  /** gut = Prämie, schlecht = Strafe/Unruhe, neutral = Grippe */
  outcome: 'gut' | 'schlecht';
  /** Geld (+ Prämie, − Strafe) oder 0 */
  amount: number;
  /** Spielzeit (`time`) des Ereignisses */
  at: number;
}

// ---------- Einzel-Upgrades (Zellen, Duschräume), Bauzeit, Aufträge ----------

export type CellItem = keyof typeof BALANCE.zellenObjekte;
export type BathItem = keyof typeof BALANCE.duschraumObjekte;
export const CELL_ITEMS = Object.keys(BALANCE.zellenObjekte) as CellItem[];
export const BATH_ITEMS = Object.keys(BALANCE.duschraumObjekte) as BathItem[];

/** Stufen der Objekte einer Zelle */
export interface CellUp {
  bett: number;
  regal: number;
  fernseher: number;
}
/** Stufen der Duschraum-Objekte eines Blocks (je Sorte `duschraumAnzahl` Stück) */
export interface BathUp {
  dusche: number[];
  waschbecken: number[];
  klo: number[];
}
export interface Build {
  /** Schlüssel des Ziels, siehe `targetKey` */
  key: string;
  remaining: number;
  total: number;
}

/** Was ausgebaut wird: Objekt einer Zelle, Objekt im Duschraum oder ein neuer Block */
export type Target =
  | { t: 'cell'; i: number; item: CellItem }
  | { t: 'bath'; b: number; item: BathItem; slot: number }
  | { t: 'block' };

export function targetKey(t: Target): string {
  return t.t === 'cell' ? `cell:${t.i}:${t.item}` : t.t === 'bath' ? `bath:${t.b}:${t.item}:${t.slot}` : 'block';
}

export function parseTarget(key: string): Target | null {
  const p = key.split(':');
  if (key === 'block') return { t: 'block' };
  if (p[0] === 'cell' && p.length === 3 && p[2] in BALANCE.zellenObjekte) return { t: 'cell', i: Number(p[1]), item: p[2] as CellItem };
  if (p[0] === 'bath' && p.length === 4 && p[2] in BALANCE.duschraumObjekte) return { t: 'bath', b: Number(p[1]), item: p[2] as BathItem, slot: Number(p[3]) };
  return null;
}

function startBath(first: boolean): BathUp {
  const st = first ? BALANCE.duschraumStartErster : BALANCE.duschraumStartNeu;
  return { dusche: [...st.dusche], waschbecken: [...st.waschbecken], klo: [...st.klo] };
}

/** Zellen und Duschräume so weit anlegen, wie es Zellen und Blöcke gibt (neue starten bei Stufe 0 bzw. mit dem Startausbau) */
export function syncStructure(s: GameState): void {
  const n = Math.ceil(capacity(s) / 2);
  while (s.cells.length < n) s.cells.push({ bett: 0, regal: 0, fernseher: 0 });
  const b = blocks(s);
  while (s.baths.length < b) s.baths.push(startBath(s.baths.length === 0));
}

export function newGame(now: number): GameState {
  const levels = Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as Record<UpgradeId, number>;
  const s: GameState = {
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
    cells: [],
    baths: [],
    builds: [],
    questsDone: [],
    eventIn: BALANCE.ereignisse.abstandMax,
    flu: 0,
    eventCount: 0,
    lastEvent: null,
  };
  syncStructure(s);
  return s;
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
  if (id === 'zellen') return capacity(s) + (pendingBuilds(s, 'zellen') + 1) * BALANCE.upgrades.zellen.wirkung > maxBeds(s);
  if (id === 'block' && s.builds.some((b) => b.key === 'block')) return true; // ein Block wird schon gebaut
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

/** Durchschnittliche Stufe eines Zellen-Objekts über alle Zellen */
export function cellAverage(s: GameState, item: CellItem): number {
  const n = Math.ceil(capacity(s) / 2);
  let sum = 0;
  for (let i = 0; i < n; i++) sum += cellLevel(s, i, item);
  return n > 0 ? sum / n : 0;
}

export function cellLevel(s: GameState, i: number, item: CellItem): number {
  return s.cells[i]?.[item] ?? 0;
}

export function bathLevel(s: GameState, b: number, item: BathItem, slot: number): number {
  return s.baths[b]?.[item][slot] ?? 0;
}

/** Summe der Stufen einer Objektsorte im Duschraum von Block b */
export function bathPoints(s: GameState, b: number, item: BathItem): number {
  let sum = 0;
  for (let k = 0; k < BALANCE.duschraumAnzahl; k++) sum += bathLevel(s, b, item, k);
  return sum;
}

/** Zufriedenheit 0–100 aus der Zellen-Ausstattung */
export function happiness(s: GameState): number {
  const z = BALANCE.zellenObjekte;
  const f = BALANCE.freizeit;
  return Math.min(
    100,
    Math.max(0, cellAverage(s, 'bett') - 2) * BALANCE.bettKomfort +
    cellAverage(s, 'regal') * z.regal.wirkung +
      cellAverage(s, 'fernseher') * z.fernseher.wirkung +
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
  return Math.max(0, BALANCE.schlafMangelBasis - cellAverage(s, 'bett') * BALANCE.zellenObjekte.bett.wirkung);
}

/** Stress-Punkte weniger durch ausgebaute Duschraum-Klos (Durchschnitt der Blöcke) */
export function toiletRelief(s: GameState): number {
  const b = blocks(s);
  let sum = 0;
  for (let i = 0; i < b; i++) sum += bathPoints(s, i, 'klo');
  return (b > 0 ? sum / b : 0) * BALANCE.duschraumObjekte.klo.wirkung;
}

/** Stress, 0–100: gewichteter Mix der Bedürfnisse (Gewichte in balance.ts) plus Nervosität, wo Wachen fehlen */
export function stress(s: GameState): number {
  const g = BALANCE.stressGewichte;
  const calm = s.calm > 0 ? BALANCE.ruheStressSenkung : 0;
  const unguarded = BALANCE.stressUnbewacht * (1 - guardCover(s));
  const happy = happiness(s) * BALANCE.zufriedenheitGegenStress;
  const dark = powerOk(s) ? 0 : BALANCE.stressStromausfall;
  return Math.min(100, Math.max(0, g.hunger * s.hunger + g.dreck * s.dirt + g.schlaf * sleepLack(s) + unguarded + dark - happy - calm - freizeitStress(s) - toiletRelief(s)));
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

// ---------- Zufällige Ereignisse ----------

/** Fester „Zufall“ aus einer Zahl (0–1), damit Tests und Spielstände nachvollziehbar bleiben */
function hash01(n: number): number {
  let x = Math.imul(n + 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13;
  x = Math.imul(x, 0xc2b2ae35);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/** Abstand bis zum nächsten Ereignis, Sekunden */
function nextEventGap(s: GameState): number {
  const e = BALANCE.ereignisse;
  return e.abstandMin + hash01(s.eventCount * 7 + 1) * (e.abstandMax - e.abstandMin);
}

/** Welches Ereignis als nächstes kommt (aus der Zählung, nicht aus der Zeit) */
export function nextEventId(s: GameState): EventId {
  const r = hash01(s.eventCount * 13 + 5);
  return r < 0.4 ? 'inspektion' : r < 0.75 ? 'schmuggel' : 'grippe';
}

/** Löst ein Ereignis aus und trägt das Ergebnis in `lastEvent` ein */
export function triggerEvent(s: GameState, id: EventId): GameEvent {
  const e = BALANCE.ereignisse;
  const perMin = incomePerSecond(s) * 60;
  let ev: GameEvent;
  if (id === 'inspektion') {
    const gut = prisonRating(s).stars >= e.inspektionSterne;
    const amount = gut ? perMin * e.inspektionPraemieMinuten : -Math.min(s.money, perMin * e.inspektionStrafeMinuten);
    s.money += amount;
    ev = { id, outcome: gut ? 'gut' : 'schlecht', amount, at: s.time };
  } else if (id === 'schmuggel') {
    const gut = guardCover(s) >= e.schmuggelAbdeckung;
    const amount = gut ? perMin * e.schmuggelPraemieMinuten : 0;
    if (gut) s.money += amount;
    else s.unrest = Math.min(99, s.unrest + e.schmuggelUnruhe);
    ev = { id, outcome: gut ? 'gut' : 'schlecht', amount, at: s.time };
  } else {
    s.flu = e.grippeDauer;
    ev = { id, outcome: 'schlecht', amount: 0, at: s.time };
  }
  s.lastEvent = ev;
  s.eventCount += 1;
  s.eventIn = nextEventGap(s);
  return ev;
}

/** Ereignis-Uhr für `dt` Sekunden (Ereignisse gibt es nur mit genug Häftlingen und nicht mitten im Riot) */
export function advanceEvents(s: GameState, dt: number): void {
  if (s.flu > 0) s.flu = Math.max(0, s.flu - dt);
  if (wholePrisoners(s) < BALANCE.ereignisse.abHaeftlingen || s.riot > 0) return;
  s.eventIn -= dt;
  if (s.eventIn <= 0) triggerEvent(s, nextEventId(s));
}

/** Faktor auf die Pauschale durch die Grippewelle */
export function eventFactor(s: GameState): number {
  return s.flu > 0 ? BALANCE.ereignisse.grippeFaktor : 1;
}

// ---------- Gefängnis-Bewertung ----------

export interface Rating {
  /** Die fünf Teile, je 0–100 */
  parts: { zufrieden: number; sauber: number; essen: number; sicherheit: number; ausstattung: number };
  /** Gesamt, 0–100 */
  score: number;
  /** Sterne, 1–5 (mit Kommastellen) */
  stars: number;
}

/** Wie gut ist das Gefängnis? Baut auf Zufriedenheit, Hunger, Dreck, Wachen/Unruhe und dem Zustand der Räume auf */
export function prisonRating(s: GameState): Rating {
  const rooms = BALANCE.bewertung.ausstattungRaeume;
  const zustand = rooms.reduce((a, r) => a + Math.max(0, roomCondition(s, r)), 0) / Math.max(1, rooms.length);
  const parts = {
    zufrieden: Math.min(100, happiness(s) + freizeitStress(s)),
    sauber: 100 - s.dirt,
    essen: 100 - s.hunger,
    sicherheit: Math.max(0, guardCover(s) * 100 - s.unrest * 0.5),
    ausstattung: (zustand / 3) * 100,
  };
  const g = BALANCE.bewertung.gewichte;
  const score = Math.max(0, Math.min(100, parts.zufrieden * g.zufrieden + parts.sauber * g.sauber + parts.essen * g.essen + parts.sicherheit * g.sicherheit + parts.ausstattung * g.ausstattung));
  return { parts, score, stars: 1 + (score / 100) * 4 };
}

/** Faktor auf die Pauschale: 1 bei 3 Sternen, darüber mehr, darunter weniger */
export function ratingFactor(s: GameState): number {
  return 1 + BALANCE.bewertung.bonusProStern * (prisonRating(s).stars - 3);
}

/** Während eines Riots zahlt der Staat nichts */
export function incomePerSecond(s: GameState): number {
  if (s.riot > 0) return 0;
  return wholePrisoners(s) * incomePerPrisoner(s) * stressFactor(s) * ratingFactor(s) * eventFactor(s);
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

/** Duschen-Punkte (Summe der Stufen der Duschen) im Duschraum von Block b */
export function showerPoints(s: GameState, b: number): number {
  return bathPoints(s, b, 'dusche');
}

/** Häftlinge in Block b (die Blöcke werden der Reihe nach belegt, wie in der Welt) */
export function prisonersInBlock(s: GameState, b: number): number {
  return Math.min(BALANCE.bettenProBlock, Math.max(0, wholePrisoners(s) - b * BALANCE.bettenProBlock));
}

/** Um wie viel die Waschbecken des Blocks den Duschbedarf senken (0–1) */
export function sinkRelief(s: GameState, b: number): number {
  return Math.min(0.9, bathPoints(s, b, 'waschbecken') * BALANCE.duschraumObjekte.waschbecken.wirkung);
}

/** Duschgänge pro Minute: Bedarf und was die Duschen des eigenen Blocks schaffen */
export function showerStats(s: GameState): { need: number; served: number; perBlock: number } {
  let need = 0;
  let served = 0;
  let cap = 0;
  const nb = blocks(s);
  for (let b = 0; b < nb; b++) {
    const perBlock = showerPoints(s, b) * BALANCE.duschgaengeProPlatzProMinute;
    cap += perBlock;
    const n = ((prisonersInBlock(s, b) * BALANCE.duschenProTag) / BALANCE.tagInMinuten) * (1 - sinkRelief(s, b));
    need += n;
    // jede Dusche hilft nur ihrem eigenen Block; ohne Wasser läuft keine
    served += waterOk(s) ? Math.min(n, perBlock) : 0;
  }
  return { need, served, perBlock: nb > 0 ? cap / nb : 0 };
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
/** Alle ausgebauten Objektstufen zusammen (Grundlage für den Unterhalt) */
export function totalObjectLevels(s: GameState): number {
  let n = 0;
  for (const c of s.cells) n += c.bett + c.regal + c.fernseher;
  for (const b of s.baths) for (const item of BATH_ITEMS) for (const v of b[item]) n += v;
  return n;
}

/** Unterhalt der Ausbauten, € pro Sekunde */
export function maintenancePerSecond(s: GameState): number {
  return (totalObjectLevels(s) * BALANCE.unterhaltProStufeProMinute) / 60;
}

export function utilitiesPerSecond(s: GameState): number {
  return (powerDemand(s) * BALANCE.stromPreisProMinute + waterDemand(s) * BALANCE.wasserPreisProMinute) / 60 + maintenancePerSecond(s);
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
      level = Math.round(cellAverage(s, 'bett') + cellAverage(s, 'regal') + cellAverage(s, 'fernseher'));
      type = 'zelle';
      break;
    case 'kantine': level = L.kantine; break;
    case 'duschen': {
      const nb = blocks(s);
      let pts = 0;
      for (let i = 0; i < nb; i++) pts += bathPoints(s, i, 'dusche') + bathPoints(s, i, 'waschbecken') + bathPoints(s, i, 'klo');
      level = Math.round(pts / Math.max(1, nb) / 3);
      break;
    }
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
  return Math.ceil(u.basisKosten * Math.pow(u.kostenFaktor, s.levels[id] + pendingBuilds(s, id)));
}

/** Wie viele Bauaufträge dieser Sorte (`zellen` oder `block`) sind schon bezahlt, aber noch nicht fertig? */
export function pendingBuilds(s: GameState, id: UpgradeId): number {
  return id === 'zellen' || id === 'block' ? s.builds.filter((b) => b.key === id).length : 0;
}

// ---------- Aktionen ----------

export function canAfford(s: GameState, id: UpgradeId): boolean {
  return !upgradeBlocked(s, id) && s.money >= upgradeCost(s, id);
}

export function buyUpgrade(s: GameState, id: UpgradeId): boolean {
  const cost = upgradeCost(s, id);
  if (upgradeBlocked(s, id) || s.money < cost) return false;
  s.money -= cost;
  // Neue Zellen und Blöcke werden gebaut (Bauzeit); alles andere steht sofort
  if (id === 'block' || id === 'zellen') {
    const total = id === 'block' ? BALANCE.blockBauzeit : BALANCE.zellenBauzeit;
    s.builds.push({ key: id, remaining: total, total });
    return true;
  }
  s.levels[id] += 1;
  syncStructure(s);
  return true;
}

// ---------- Einzel-Upgrades kaufen und bauen ----------

/** Aktuelle Stufe des Ziels (Block: Zahl der gebauten Zusatzblöcke) */
export function targetLevel(s: GameState, t: Target): number {
  if (t.t === 'cell') return cellLevel(s, t.i, t.item);
  if (t.t === 'bath') return bathLevel(s, t.b, t.item, t.slot);
  return s.levels.block;
}

/** Höchste Stufe des Ziels */
export function targetMax(t: Target): number {
  if (t.t === 'cell') return BALANCE.zellenObjekte[t.item].kosten.length;
  if (t.t === 'bath') return BALANCE.duschraumObjekte[t.item].kosten.length;
  return Infinity;
}

/** Wird dieses Ziel gerade gebaut oder wartet in der Schlange? */
export function targetQueued(s: GameState, t: Target): boolean {
  const k = targetKey(t);
  return s.builds.some((b) => b.key === k);
}

/** In welchem Block steht das Ziel? (12 Zellen je Block) */
function targetBlock(t: Target): number {
  return t.t === 'cell' ? Math.floor(t.i / (BALANCE.bettenProBlock / 2)) : t.t === 'bath' ? t.b : 0;
}

export function targetCost(s: GameState, t: Target): number {
  if (t.t === 'block') return upgradeCost(s, 'block');
  const list = t.t === 'cell' ? BALANCE.zellenObjekte[t.item].kosten : BALANCE.duschraumObjekte[t.item].kosten;
  const base = list[Math.min(targetLevel(s, t), list.length - 1)];
  return Math.ceil(base * BALANCE.kostenSkala * Math.pow(BALANCE.kostenProBlock, targetBlock(t)));
}

/** Geht dieser Ausbau gerade gar nicht (unabhängig vom Geld)? Grund als Text, sonst null */
export function targetBlockedReason(s: GameState, t: Target): 'fertig' | 'baut' | 'braucht-regal' | 'gibt-es-nicht' | 'block-voll' | null {
  if (t.t === 'block') return upgradeBlocked(s, 'block') || targetQueued(s, t) ? (targetQueued(s, t) ? 'baut' : 'fertig') : null;
  if (t.t === 'cell' && (t.i < 0 || t.i >= Math.ceil(capacity(s) / 2))) return 'gibt-es-nicht';
  if (t.t === 'bath' && (t.b < 0 || t.b >= blocks(s) || t.slot < 0 || t.slot >= BALANCE.duschraumAnzahl)) return 'gibt-es-nicht';
  if (targetLevel(s, t) >= targetMax(t)) return 'fertig';
  if (targetQueued(s, t)) return 'baut';
  if (t.t === 'cell' && t.item === 'fernseher' && cellLevel(s, t.i, 'regal') <= 0) return 'braucht-regal';
  return null;
}

export function canAffordTarget(s: GameState, t: Target): boolean {
  return targetBlockedReason(s, t) === null && s.money >= targetCost(s, t);
}

/** Objekt bezahlen und aufstellen: Möbel und Geräte stehen sofort (nur Zellen und Blöcke haben Bauzeit). */
export function buyTarget(s: GameState, t: Target): boolean {
  if (t.t === 'block') return buyUpgrade(s, 'block');
  if (!canAffordTarget(s, t)) return false;
  s.money -= targetCost(s, t);
  if (t.t === 'cell') s.cells[t.i][t.item] += 1;
  else s.baths[t.b][t.item][t.slot] += 1;
  return true;
}

/** Ein Bau ist fertig: neue Zelle, neuer Block (oder, aus alten Spielständen, eine Objektstufe) */
function finishBuild(s: GameState, b: Build): void {
  if (b.key === 'zellen') {
    s.levels.zellen += 1;
    syncStructure(s);
    return;
  }
  const t = parseTarget(b.key);
  if (!t) return;
  if (t.t === 'block') {
    s.levels.block += 1;
  } else if (t.t === 'cell') {
    syncStructure(s);
    if (s.cells[t.i]) s.cells[t.i][t.item] += 1;
  } else {
    syncStructure(s);
    const arr = s.baths[t.b]?.[t.item];
    if (arr && t.slot in arr) arr[t.slot] += 1;
  }
  syncStructure(s);
}

/** Wie viele Bauaufträge gerade wirklich gebaut werden (der Rest wartet) */
export function activeBuilds(s: GameState): Build[] {
  return s.builds.slice(0, BALANCE.bauSlots);
}

/** Baufortschritt für `dt` Sekunden: die ersten `bauSlots` Aufträge laufen */
export function advanceBuilds(s: GameState, dt: number): void {
  if (s.builds.length === 0) return;
  const running = s.builds.slice(0, BALANCE.bauSlots);
  const done: Build[] = [];
  for (const b of running) {
    b.remaining -= dt;
    if (b.remaining <= 0) done.push(b);
  }
  if (done.length === 0) return;
  s.builds = s.builds.filter((b) => !done.includes(b));
  for (const b of done) finishBuild(s, b);
}

/** Mehrere gleiche Ausbauten auf einmal in die Schlange stellen (so viele, wie das Geld reicht). Gibt die Zahl zurück. */
export function buyMany(s: GameState, targets: Target[]): number {
  let n = 0;
  for (const t of targets) if (buyTarget(s, t)) n++;
  return n;
}

// ---------- Aufträge ----------

export interface Quest {
  /** Position in `BALANCE.auftraege` */
  index: number;
  objekt: string;
  stufe: number;
  anzahl: number;
  belohnung: number;
  /** Wie viele Objekte schon auf der verlangten Stufe sind (höchstens `anzahl`) */
  fortschritt: number;
}

/** Wie viele Objekte stehen mindestens auf `stufe`? */
export function countAtLevel(s: GameState, objekt: string, stufe: number): number {
  let n = 0;
  if (objekt in BALANCE.zellenObjekte) {
    for (const c of s.cells) if (c[objekt as CellItem] >= stufe) n++;
  } else if (objekt in BALANCE.duschraumObjekte) {
    for (const b of s.baths) for (const v of b[objekt as BathItem]) if (v >= stufe) n++;
  }
  return n;
}

/** Die ersten drei noch nicht abgeholten Aufträge */
export function activeQuests(s: GameState): Quest[] {
  const out: Quest[] = [];
  BALANCE.auftraege.forEach((q, index) => {
    if (out.length >= 3 || s.questsDone.includes(index)) return;
    out.push({ index, ...q, fortschritt: Math.min(q.anzahl, countAtLevel(s, q.objekt, q.stufe)) });
  });
  return out;
}

/** Belohnung abholen, wenn der Auftrag erfüllt ist */
export function claimQuest(s: GameState, index: number): boolean {
  const q = activeQuests(s).find((x) => x.index === index);
  if (!q || q.fortschritt < q.anzahl) return false;
  s.money += q.belohnung;
  s.questsDone.push(index);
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
    advanceBuilds(s, dt);
    advanceEvents(s, dt);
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
