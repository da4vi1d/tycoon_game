import { BALANCE, STAFF_IDS, UPGRADE_IDS } from './balance';
import { ensureSupply, newGame, type GameState } from './sim';

const KEY = 'tycoon_game_save';

export function save(s: GameState): void {
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function load(now: number): GameState | null {
  const raw = localStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return parse(raw, now);
  } catch {
    return null;
  }
}

export function clear(): void {
  localStorage.removeItem(KEY);
}

/** Spielstand als kopierbarer Text (Base64) – Backup gegen gelöschte Browserdaten. */
export function exportString(s: GameState): string {
  return btoa(unescape(encodeURIComponent(JSON.stringify(s))));
}

export function importString(text: string, now: number): GameState {
  const json = decodeURIComponent(escape(atob(text.trim())));
  return parse(json, now);
}

/** Liest einen Spielstand und füllt fehlende Felder mit Standardwerten auf. */
function parse(json: string, now: number): GameState {
  const data = JSON.parse(json);
  if (typeof data !== 'object' || data === null || data.version !== 1) {
    throw new Error('Unbekanntes Spielstand-Format');
  }
  const base = newGame(now);
  const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
  for (const id of UPGRADE_IDS) {
    base.levels[id] = Math.max(0, Math.floor(num(data.levels?.[id], 0)));
  }
  base.money = num(data.money, base.money);
  base.prisoners = Math.max(0, num(data.prisoners, 0));
  // Haftdauer je Häftling (seit der Entlassung); ältere Stände haben keine – dann werden sie beim ersten Schritt gewürfelt
  base.sentences = Array.isArray(data.sentences)
    ? data.sentences.filter((v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)).slice(0, Math.floor(base.prisoners + 1e-9))
    : [];
  base.released = Math.max(0, Math.floor(num(data.released, 0)));
  base.totalEarned = num(data.totalEarned, 0);
  base.lastTick = num(data.lastTick, now);
  // seit Phase 3a – ältere Spielstände haben diese Felder nicht und starten mit Tag 1
  base.time = Math.max(0, num(data.time, 0));
  base.strike = data.strike === true;
  base.unpaid = data.unpaid === true;
  // Personal: fehlt es (älterer Spielstand), bleibt das Startpersonal
  for (const id of STAFF_IDS) {
    if (data.staff && id in data.staff) base.staff[id] = Math.max(0, Math.floor(num(data.staff[id], 0)));
  }
  base.hunger = Math.min(100, Math.max(0, num(data.hunger, 0)));
  base.dirt = Math.min(100, Math.max(0, num(data.dirt, 0)));
  base.unrest = Math.min(100, Math.max(0, num(data.unrest, 0)));
  base.riot = Math.max(0, num(data.riot, 0));
  base.calm = Math.max(0, num(data.calm, 0));
  base.riots = Math.max(0, Math.floor(num(data.riots, 0)));
  // Seit den Zellenblöcken passen nur 32 Betten in einen Block. Wer schon mehr Zellen hat,
  // bekommt die nötigen Blöcke geschenkt – niemand verliert Zellen.
  const beds = BALANCE.startBetten + base.levels.zellen * BALANCE.upgrades.zellen.wirkung;
  const needed = Math.ceil(beds / BALANCE.bettenProBlock) - 1;
  base.levels.block = Math.max(base.levels.block, needed);
  // Früher war „Bequemere Zellen“ ein Upgrade mit 4 Stufen (3 = Regal, 4 = Fernseher).
  // Jetzt sind Betten, Regal und Fernseher einzeln – alte Stufen werden aufgeteilt.
  const maxBed = BALANCE.upgrades.komfort.maxStufe;
  if (base.levels.komfort > maxBed) {
    if (base.levels.komfort >= 3) base.levels.regal = Math.max(base.levels.regal, 1);
    if (base.levels.komfort >= 4) base.levels.fernseher = Math.max(base.levels.fernseher, 1);
    base.levels.komfort = maxBed;
  }
  // Seit Strom & Wasser: ältere Spielstände bekommen so viele Generatoren/Pumpen geschenkt, dass nichts ausfällt
  if (data.levels?.generator === undefined && data.levels?.pumpe === undefined) ensureSupply(base);
  return base;
}
