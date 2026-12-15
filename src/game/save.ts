import { BALANCE, STAFF_IDS, UPGRADE_IDS } from './balance';

import { BATH_ITEMS, ensureSupply, newGame, parseTarget, syncStructure, type GameState } from './sim';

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
  // Zellen und Duschräume neu anlegen (Zahl der Zellen/Blöcke steht jetzt fest), dann den Ausbau einlesen
  base.cells = [];
  base.baths = [];
  syncStructure(base);
  const nz = (v: unknown, max: number) => Math.min(max, Math.max(0, Math.floor(num(v, 0))));
  if (Array.isArray(data.cells)) {
    // aktuelles Format: Ausbau je Zelle und je Duschraum
    data.cells.forEach((c: Record<string, unknown>, i: number) => {
      if (!base.cells[i] || typeof c !== 'object' || c === null) return;
      base.cells[i] = {
        bett: nz(c.bett, BALANCE.zellenObjekte.bett.kosten.length),
        regal: nz(c.regal, BALANCE.zellenObjekte.regal.kosten.length),
        fernseher: nz(c.fernseher, BALANCE.zellenObjekte.fernseher.kosten.length),
      };
    });
    if (Array.isArray(data.baths)) {
      const max = BALANCE.duschraumObjekte;
      data.baths.forEach((bt: Record<string, unknown>, i: number) => {
        if (!base.baths[i] || typeof bt !== 'object' || bt === null) return;
        for (const item of BATH_ITEMS) {
          const arr = Array.isArray(bt[item]) ? (bt[item] as unknown[]) : [];
          base.baths[i][item] = base.baths[i][item].map((_, k) => nz(arr[k], max[item].kosten.length));
        }
      });
    }
  } else {
    // Älterer Stand: Betten, Regal, Fernseher und Duschen galten für ALLE Zellen/Blöcke gemeinsam.
    // Sie werden auf jede vorhandene Zelle bzw. jeden Duschraum übertragen, niemand verliert etwas.
    // (Früher war „Bequemere Zellen“ ein Upgrade mit 4 Stufen: 3 = Regal, 4 = Fernseher.)
    const old = (key: string) => Math.max(0, Math.floor(num(data.levels?.[key], 0)));
    let bett = old('komfort');
    let regal = old('regal');
    let tv = old('fernseher');
    if (bett > 2) {
      if (bett >= 3) regal = Math.max(regal, 1);
      if (bett >= 4) tv = Math.max(tv, 1);
      bett = 2;
    }
    for (const c of base.cells) {
      c.bett = Math.min(BALANCE.zellenObjekte.bett.kosten.length, bett);
      c.regal = regal > 0 ? 1 : 0;
      c.fernseher = tv > 0 && regal > 0 ? 1 : 0;
    }
    // Duschen: früher 2 + Stufe Duschplätze je Block; jetzt 3 Duschen mit je bis zu 3 Stufen (Punkte werden verteilt)
    const punkte = Math.min(BALANCE.duschraumAnzahl * 3, 2 + old('duschen'));
    for (const bath of base.baths) {
      // reihum verteilen: 2 Punkte → zwei Duschen auf Stufe 1, nicht eine auf Stufe 2
      const v = bath.dusche.map(() => 0);
      for (let k = 0; k < punkte; k++) v[k % v.length] += 1;
      bath.dusche = v;
    }
  }
  // Zufällige Ereignisse
  base.eventIn = Math.max(0, num(data.eventIn, BALANCE.ereignisse.abstandMax));
  base.flu = Math.max(0, num(data.flu, 0));
  base.eventCount = Math.max(0, Math.floor(num(data.eventCount, 0)));
  const le = data.lastEvent;
  base.lastEvent =
    le && typeof le === 'object' && ['inspektion', 'schmuggel', 'grippe'].includes(le.id) && ['gut', 'schlecht'].includes(le.outcome)
      ? { id: le.id, outcome: le.outcome, amount: num(le.amount, 0), at: num(le.at, 0) }
      : null;
  // Bauaufträge und abgeholte Aufträge
  if (Array.isArray(data.builds)) {
    base.builds = data.builds
      .filter((b: Record<string, unknown>) => typeof b?.key === 'string' && parseTarget(b.key as string) !== null)
      .map((b: Record<string, unknown>) => ({ key: b.key as string, remaining: Math.max(0, num(b.remaining, 0)), total: Math.max(1, num(b.total, 60)) }));
  }
  if (Array.isArray(data.questsDone)) {
    base.questsDone = data.questsDone.filter((v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < BALANCE.auftraege.length);
  }
  // Seit Strom & Wasser: ältere Spielstände bekommen so viele Generatoren/Pumpen geschenkt, dass nichts ausfällt
  if (data.levels?.generator === undefined && data.levels?.pumpe === undefined) ensureSupply(base);
  return base;
}
