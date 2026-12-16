import './style.css';
import { iconSvg, type IconId } from './ui/icons';
import { BALANCE, STAFF_IDS, type StaffId, type UpgradeId } from './game/balance';
import {
  advanceTo,
  buyUpgrade,
  canAfford,
  canHire,
  blocks,
  canteenCapacity,
  capacity,
  dirtTarget,
  maxBeds,
  showerStats,
  sleepLack,
  upgradeBlocked,
  upgradeNeeds,
  happiness,
  clock,
  cookOutput,
  dayPhase,
  roomCondition,
  guardCover,
  riotDuration,
  repairCost,
  unrestPerMinute,
  fire,
  hire,
  mealsNeeded,
  mealsServed,
  stress,
  stressFactor,
  incomePerPrisoner,
  intakePerSecond,
  counters,
  serviceSeconds,
  netPerSecond,
  newGame,
  upgradeCost,
  wholePrisoners,
  wagesPerSecond,
  incomePerSecond,
  powerDemand,
  powerOk,
  powerSupply,
  supplyProblem,
  utilitiesPerSecond,
  waterDemand,
  waterOk,
  waterSupply,
  activeBuilds,
  prisonRating,
  ratingFactor,
  activeQuests,
  buyMany,
  buyTarget,
  canAffordTarget,
  claimQuest,
  parseTarget,
  targetBlockedReason,
  targetCost,
  targetLevel,
  targetMax,
  type BathItem,
  type CellItem,
  type GameState,
  type StepResult,
  type Target,
} from './game/sim';
import * as saves from './game/save';
import * as fmt from './ui/format';
import { bindUiScale } from './ui/scale';
import { alarmEnabled, alarmPermission, notify, setTitleAlarm, toggleAlarm } from './ui/alarm';
import { World3D } from './world3d/world3d';
import type { Room } from './world/layout';

const TICK_MS = 250;
const AUTOSAVE_MS = 10_000;

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

// ---------- Spielstand laden & Offline-Zeit nachholen ----------

let state: GameState = saves.load(Date.now()) ?? newGame(Date.now());
const offline = advanceTo(state, Date.now());
saves.save(state);

// ---------- Upgrade-Karten aufbauen ----------

function effectText(id: UpgradeId): string {
  const next: GameState = { ...state, levels: { ...state.levels, [id]: state.levels[id] + 1 } };
  switch (id) {
    case 'zellen':
      return `Betten: ${capacity(state)}\u00a0» ${capacity(next)}`;
    case 'aufnahme':
      return `Schalter: ${counters(state)}\u00a0» ${counters(next)} (${fmt.decimal(intakePerSecond(state) * 60)}\u00a0» ${fmt.decimal(intakePerSecond(next) * 60)} Neue/Min.)`;
    case 'computer':
      return `Pro Häftling: ${fmt.number(serviceSeconds(state))}\u00a0s\u00a0» ${fmt.number(serviceSeconds(next))}\u00a0s`;
    case 'vertrag':
      return `Pauschale: ${incomePerPrisoner(state).toFixed(2)}\u00a0» ${incomePerPrisoner(next).toFixed(2)} €/s je Häftling`;
    case 'kantine':
      return `Kantine: ${fmt.number(canteenCapacity(state))}\u00a0» ${fmt.number(canteenCapacity(next))} Portionen/Min.`;
    case 'block':
      return `Blöcke: ${blocks(state)}\u00a0» ${blocks(next)} · Platz für ${maxBeds(next)} Betten`;
    case 'generator':
      return `Strom: ${fmt.number(powerSupply(state))}\u00a0» ${fmt.number(powerSupply(next))} kW (Verbrauch jetzt ${fmt.decimal(powerDemand(state))} kW)`;
    case 'pumpe':
      return `Wasser: ${fmt.number(waterSupply(state))}\u00a0» ${fmt.number(waterSupply(next))} Einheiten/Min. (Pumpen brauchen +${fmt.decimal(BALANCE.stromProPumpenStufe)} kW)`;
    case 'ausruestung':
      return `Riot: ${fmt.decimal(riotDuration(state) / 60)}\u00a0» ${fmt.decimal(riotDuration(next) / 60)} Min. · Reparatur ${fmt.money(repairCost(state))}\u00a0» ${fmt.money(repairCost(next))}`;
    case 'hof':
    case 'basketball':
    case 'gym':
    case 'bibliothek': {
      const verb = state.levels[id] === 0 ? 'Ruine → renoviert · ' : '';
      const extra =
        id === 'hof' ? ` · braucht ${Math.round(BALANCE.hofWachenAufschlag * 100)}\u00a0% mehr Wachen` : id === 'gym' ? ` · Riots ${Math.round(BALANCE.gymRiotAufschlag * 100)}\u00a0% länger` : '';
      return `${verb}Stress: ${Math.round(stress(state))}\u00a0» ${Math.round(stress(next))}\u00a0%${extra}`;
    }
  }
}

/** Was das Personal gerade schafft – und ob es zu wenige sind */
function staffStatus(id: StaffId): { text: string; short: boolean } {
  if (state.strike && state.staff[id] > 0) return { text: 'Streik: Die Kasse ist leer, niemand arbeitet.', short: true };
  switch (id) {
    case 'koch': {
      const need = mealsNeeded(state);
      const cooks = cookOutput(state);
      const short = cooks < need && cooks < canteenCapacity(state);
      return {
        text: `Kochen ${fmt.decimal(cooks)} von ${fmt.decimal(need)} nötigen Portionen/Min.` + (short ? ' Zu wenig Köche!' : ''),
        short,
      };
    }
    case 'wache': {
      const cover = guardCover(state);
      const short = cover < 1 && wholePrisoners(state) > 0;
      return {
        text: `Bewacht: ${Math.round(cover * 100)}\u00a0% der Häftlinge.` + (short ? ` Für alle bräuchtest du ${Math.ceil(wholePrisoners(state) / BALANCE.haeftlingeProWache)}.` : ''),
        short,
      };
    }
  }
}

const UPGRADE_ROOM: Record<UpgradeId, Room['type'] | 'slot-block'> = {
  zellen: 'zelle',
  block: 'slot-block',
  kantine: 'kantine',
  generator: 'strom',
  pumpe: 'wasser',
  hof: 'hof',
  basketball: 'hof',
  gym: 'hof',
  bibliothek: 'bibliothek',
  ausruestung: 'wachraum',
  aufnahme: 'aufnahme',
  computer: 'aufnahme',
  vertrag: 'verwaltung',
};

function spawnMoneyPopup(amount: number, target: Room['type'] | 'slot-block' = 'zelle') {
  if (!world || Math.abs(amount) < 1) return;
  const host = document.getElementById('world-overlays');
  if (!host) return;
  const pos = world.raumBildschirmPos(target) ?? world.raumBildschirmPos('aufnahme');
  if (!pos) return;
  const el = document.createElement('div');
  el.className = `money-pop ${amount >= 0 ? 'plus' : 'minus'}`;
  el.textContent = `${amount >= 0 ? '+' : '−'}${fmt.money(Math.abs(Math.round(amount)))}`;
  el.style.left = `${pos.x + (Math.random() - 0.5) * 28}px`;
  el.style.top = `${pos.y + (Math.random() - 0.5) * 14}px`;
  host.append(el);
  el.addEventListener('animationend', () => el.remove(), { once: true });
  setTimeout(() => el.remove(), 1500);
}

/** Personal-Karte: wie viele angestellt, Gehalt, Einstellen / Entlassen */
function makeStaffCard(id: StaffId): { el: HTMLElement; update: () => void } {
  const def = BALANCE.personal[id];
  const el = document.createElement('article');
  el.className = 'upgrade staff';
  el.innerHTML = `
    <header><h3>${def.mehrzahl}</h3><span class="level"></span></header>
    <p class="desc">${def.beschreibung}</p>
    <p class="effect"></p>
    <p class="status"></p>
    <div class="buttons">
      <button class="buy"></button>
      <button class="fire">Entlassen</button>
    </div>`;
  const level = el.querySelector<HTMLElement>('.level')!;
  const effect = el.querySelector<HTMLElement>('.effect')!;
  const buy = el.querySelector<HTMLButtonElement>('.buy')!;
  const fireBtn = el.querySelector<HTMLButtonElement>('.fire')!;
  const status = el.querySelector<HTMLElement>('.status')!;
  buy.addEventListener('click', () => {
    if (hire(state, id)) {
      spawnMoneyPopup(-def.einstellKosten, id === 'koch' ? 'kantine' : 'wachraum');
      saves.save(state);
      render();
    }
  });
  fireBtn.addEventListener('click', () => {
    if (fire(state, id)) {
      saves.save(state);
      render();
    }
  });
  return {
    el,
    update() {
      const n = state.staff[id];
      level.textContent = state.strike && n > 0 ? `${n} angestellt · STREIK` : `${n} angestellt`;
      level.classList.toggle('negative', state.strike && n > 0);
      effect.textContent = `Gehalt ${fmt.money(def.gehaltProMinute)}/Min. je Kopf · zusammen ${fmt.money(n * def.gehaltProMinute)}/Min.`;
      buy.textContent = `Einstellen ${fmt.money(def.einstellKosten)}`;
      buy.disabled = !canHire(state, id);
      fireBtn.disabled = n <= 0;
      const st = staffStatus(id);
      status.textContent = st.text;
      status.classList.toggle('negative', st.short);
    },
  };
}

/** Eine Upgrade-Karte (kommt im Bauen-Menü und im Raum-Panel vor, immer eine eigene Instanz). */
function makeCard(id: UpgradeId): { el: HTMLElement; update: () => void } {
  const u = BALANCE.upgrades[id];
  const el = document.createElement('article');
  el.className = 'upgrade';
  el.innerHTML = `
    <header><h3>${iconSvg(id, true)}${u.name}</h3><span class="level"></span></header>
    <p class="desc">${u.beschreibung}</p>
    <p class="effect"></p>
    <button class="buy"></button>`;
  const level = el.querySelector<HTMLElement>('.level')!;
  const effect = el.querySelector<HTMLElement>('.effect')!;
  const button = el.querySelector<HTMLButtonElement>('.buy')!;
  button.addEventListener('click', () => {
    const cost = upgradeCost(state, id);
    if (buyUpgrade(state, id)) {
      spawnMoneyPopup(-cost, UPGRADE_ROOM[id]);
      saves.save(state);
      render();
    }
  });
  return {
    el,
    update() {
      level.textContent = `Stufe ${state.levels[id]}`;
      const blocked = upgradeBlocked(state, id);
      const full = id === 'zellen';
      const needs = upgradeNeeds(state, id);
      effect.textContent = !blocked
        ? effectText(id)
        : full
          ? `Block voll (${maxBeds(state)} Betten). Erst einen neuen Zellenblock bauen.`
          : needs
            ? `Braucht erst: ${BALANCE.upgrades[needs].name}.`
            : 'Ganz ausgebaut.';
      const bauText = !blocked && (id === 'zellen' || id === 'block')
        ? ` · ${fmt.duration(id === 'block' ? BALANCE.blockBauzeit : BALANCE.zellenBauzeit)}`
        : '';
      button.textContent = blocked ? (full ? 'Block voll' : needs ? 'Gesperrt' : 'Fertig') : `${fmt.money(upgradeCost(state, id))}${bauText}`;
      button.disabled = !canAfford(state, id);
    },
  };
}

/**
 * Die Bau-Gruppen: je ein Knopf in der Leiste, je ein Panel. „Versorgung“ hat zusätzlich Strom-/Wasser-Balken
 * und ein eigenes Panel in index.html, die anderen Panels entstehen hier.
 */
interface Group {
  id: string;
  title: string;
  icon: IconId;
  upgrades: UpgradeId[];
  panel?: HTMLElement;
  button?: HTMLButtonElement;
  badge?: HTMLElement;
  cards: { el: HTMLElement; update: () => void }[];
}
const GROUPS: Group[] = [
  { id: 'zellen', title: 'Zellen', icon: 'zellen', upgrades: ['zellen', 'block'], cards: [] },
  { id: 'versorgung', title: 'Versorgung', icon: 'versorgung', upgrades: ['kantine', 'generator', 'pumpe'], cards: [] },
  { id: 'freizeit', title: 'Freizeit', icon: 'freizeit', upgrades: ['hof', 'basketball', 'gym', 'bibliothek'], cards: [] },
  { id: 'sicherheit', title: 'Sicherheit', icon: 'sicherheit', upgrades: ['ausruestung'], cards: [] },
  { id: 'verwaltung', title: 'Verwaltung', icon: 'verwaltung', upgrades: ['aufnahme', 'computer', 'vertrag'], cards: [] },
];

const bar = $('btn-staff').parentElement!;
for (const g of GROUPS) {
  g.cards = g.upgrades.map((id) => makeCard(id));
  g.button = document.createElement('button');
  g.button.id = `btn-${g.id}`;
  g.button.className = 'group';
  g.button.innerHTML = `${iconSvg(g.icon)}<span class="name">${g.title}</span> <span class="badge" hidden></span>`;
  g.badge = g.button.querySelector<HTMLElement>('.badge')!;
  bar.insertBefore(g.button, $('btn-staff'));
  if (g.id === 'versorgung') {
    g.panel = $('supply-panel');
    $('supply-cards').append(...g.cards.map((c) => c.el));
  } else {
    g.panel = document.createElement('section');
    g.panel.id = `${g.id}-panel`;
    g.panel.className = 'popover popover-wide';
    g.panel.hidden = true;
    g.panel.setAttribute('aria-label', g.title);
    const list = document.createElement('div');
    list.className = 'upgrades';
    list.append(...g.cards.map((c) => c.el));
    g.panel.innerHTML = `<h2>${g.title}</h2>`;
    g.panel.append(list);
    $('supply-panel').before(g.panel);
  }
}
$('btn-staff').querySelector('.ico-slot')!.outerHTML = iconSvg('personal');

const staffCards = STAFF_IDS.map((id) => makeStaffCard(id));
$('staff-cards').append(...staffCards.map((c) => c.el));

// ---------- Einzel-Upgrades: Zellen und Duschräume ----------

const ITEM_ICON: Record<string, IconId> = {
  bett: 'komfort', regal: 'regal', fernseher: 'fernseher', dusche: 'duschen', waschbecken: 'waschbecken', klo: 'klo',
};
const itemName = (item: string): string =>
  item in BALANCE.zellenObjekte ? BALANCE.zellenObjekte[item as CellItem].name : BALANCE.duschraumObjekte[item as BathItem].name;
const targetItem = (t: Target): string => (t.t === 'block' ? 'block' : t.item);

/** Ein Knopf je Objekt: Symbol, Name, Stufe und was der nächste Ausbau kostet */
function makeItemButton(t: Target, label: string): { el: HTMLButtonElement; update: () => void } {
  const el = document.createElement('button');
  el.className = 'item';
  const name = `${label}`;
  el.innerHTML = `${iconSvg(ITEM_ICON[targetItem(t)] ?? 'zellen', true)}<span class="item-name">${name}</span><span class="item-lv"></span><span class="item-cost"></span>`;
  const lv = el.querySelector<HTMLElement>('.item-lv')!;
  const cost = el.querySelector<HTMLElement>('.item-cost')!;
  el.addEventListener('click', () => {
    const kosten = targetCost(state, t);
    if (buyTarget(state, t)) {
      spawnMoneyPopup(-kosten, t.t === 'bath' ? 'duschen' : 'zelle');
      saves.save(state);
      render();
    }
  });
  return {
    el,
    update() {
      const reason = targetBlockedReason(state, t);
      lv.textContent = `${targetLevel(state, t)}/${targetMax(t)}`;
      el.classList.toggle('maxed', reason === 'fertig');
      el.classList.toggle('building', reason === 'baut');
      if (reason === 'fertig') cost.textContent = 'MAX';
      else if (reason === 'baut') cost.textContent = 'wird gebaut';
      else if (reason === 'braucht-regal') cost.textContent = 'braucht Regal';
      else cost.textContent = fmt.money(targetCost(state, t));
      el.disabled = !canAffordTarget(state, t);
    },
  };
}

/** Knopf „alle dieser Sorte im Block“: stellt jeden möglichen nächsten Ausbau in die Bauschlange */
function makeBulkButton(item: string, targetsOf: () => Target[], what: string): { el: HTMLButtonElement; update: () => void } {
  const el = document.createElement('button');
  el.className = 'bulk';
  el.addEventListener('click', () => {
    if (buyMany(state, targetsOf()) > 0) {
      saves.save(state);
      render();
    }
  });
  return {
    el,
    update() {
      const ok = targetsOf().filter((t) => targetBlockedReason(state, t) === null);
      const sum = ok.reduce((a, t) => a + targetCost(state, t), 0);
      el.textContent = ok.length === 0 ? `${what}: nichts zu tun` : `${what}: ${ok.length}× ${itemName(item)} (${fmt.money(sum)})`;
      el.disabled = ok.length === 0 || !ok.some((t) => state.money >= targetCost(state, t));
    },
  };
}

/** Panel einer einzelnen Zelle: Raster ihrer Objekte, Pfeile zur Nachbarzelle, Sammelknöpfe für den Block */
function makeCellPanel(i: number, goTo: (i: number) => void): { el: HTMLElement; update: () => void } {
  const el = document.createElement('article');
  el.className = 'upgrade cellpanel';
  const cells = Math.ceil(capacity(state) / 2);
  const block = Math.floor(i / (BALANCE.bettenProBlock / 2));
  el.innerHTML = `
    <header class="cellnav"><button class="prev" aria-label="Vorherige Zelle">◀</button><h3>Zelle ${i + 1} <span class="level">von ${cells}</span></h3><button class="next" aria-label="Nächste Zelle">▶</button></header>
    <div class="itemgrid"></div>
    <p class="desc">Block ${String.fromCharCode(65 + block)} · so wird der ganze Block auf einmal ausgebaut:</p>
    <div class="bulks"></div>`;
  el.querySelector<HTMLButtonElement>('.prev')!.addEventListener('click', () => goTo((i - 1 + cells) % cells));
  el.querySelector<HTMLButtonElement>('.next')!.addEventListener('click', () => goTo((i + 1) % cells));
  const grid = el.querySelector<HTMLElement>('.itemgrid')!;
  const bulks = el.querySelector<HTMLElement>('.bulks')!;
  const parts: { el: HTMLElement; update: () => void }[] = [];
  for (const item of Object.keys(BALANCE.zellenObjekte) as CellItem[]) {
    const b = makeItemButton({ t: 'cell', i, item }, item === 'fernseher' ? 'TV' : itemName(item));
    grid.append(b.el);
    parts.push(b);
    const inBlock = () => {
      const per = BALANCE.bettenProBlock / 2;
      const out: Target[] = [];
      for (let k = block * per; k < Math.min(cells, (block + 1) * per); k++) out.push({ t: 'cell', i: k, item });
      return out;
    };
    const bk = makeBulkButton(item, inBlock, 'Alle');
    bulks.append(bk.el);
    parts.push(bk);
  }
  return { el, update: () => parts.forEach((p) => p.update()) };
}

/** Panel eines Duschraums: 3 Duschen, 3 Waschbecken, 3 Klos */
function makeBathPanel(b: number): { el: HTMLElement; update: () => void } {
  const el = document.createElement('article');
  el.className = 'upgrade cellpanel';
  el.innerHTML = `<header><h3>Duschraum Block ${String.fromCharCode(65 + b)}</h3></header><div class="itemgrid bathgrid"></div><div class="bulks"></div>`;
  const grid = el.querySelector<HTMLElement>('.itemgrid')!;
  const bulks = el.querySelector<HTMLElement>('.bulks')!;
  const parts: { el: HTMLElement; update: () => void }[] = [];
  for (const item of Object.keys(BALANCE.duschraumObjekte) as BathItem[]) {
    const all: Target[] = [];
    for (let slot = 0; slot < BALANCE.duschraumAnzahl; slot++) {
      const t: Target = { t: 'bath', b, item, slot };
      all.push(t);
      const btn = makeItemButton(t, `${item === 'waschbecken' ? 'Becken' : itemName(item)} ${slot + 1}`);
      grid.append(btn.el);
      parts.push(btn);
    }
    const bk = makeBulkButton(item, () => all, 'Alle');
    bulks.append(bk.el);
    parts.push(bk);
  }
  return { el, update: () => parts.forEach((p) => p.update()) };
}

// ---------- Bauschlange und Aufträge ----------

const buildQueueEl = $('build-queue');
const questsEl = $('quests');

function targetLabel(t: Target): string {
  if (t.t === 'block') return `Neuer Zellenblock`;
  if (t.t === 'cell') return `${itemName(t.item)} · Zelle ${t.i + 1}`;
  return `${itemName(t.item)} ${t.slot + 1} · Duschraum ${String.fromCharCode(65 + t.b)}`;
}

function renderBuilds() {
  const running = new Set(activeBuilds(state));
  const rows = state.builds.map((b) => {
    const t = parseTarget(b.key);
    const text = b.key === 'zellen' ? 'Neue Zelle' : t ? targetLabel(t) : b.key;
    const rest = running.has(b) ? fmt.duration(Math.ceil(b.remaining)) : 'wartet';
    return `<div class="build-row${running.has(b) ? '' : ' waiting'}"><span>${text}</span><span class="build-time">${rest}</span></div>`;
  });
  buildQueueEl.hidden = rows.length === 0;
  const html = rows.length ? `<strong>Baustelle ${running.size}/${BALANCE.bauSlots}</strong>${rows.slice(0, 8).join('')}${rows.length > 8 ? `<div class="build-row waiting"><span>… +${rows.length - 8}</span></div>` : ''}` : '';
  if (buildQueueEl.innerHTML !== html) buildQueueEl.innerHTML = html;
}

let questsHtml = '';
function renderQuests() {
  const list = activeQuests(state);
  const html = list
    .map((q) => {
      const done = q.fortschritt >= q.anzahl;
      return `<button class="quest${done ? ' done' : ''}" data-q="${q.index}" ${done ? '' : 'disabled'}>
        <span class="quest-text">${itemName(q.objekt)}: ${q.anzahl}× auf Stufe ${q.stufe}</span>
        <span class="quest-bar">${iconSvg(ITEM_ICON[q.objekt] ?? 'zellen')}<b>${q.fortschritt}/${q.anzahl}</b></span>
        <span class="quest-reward">${done ? 'Abholen ' : 'Belohnung '}${fmt.money(q.belohnung)}</span></button>`;
    })
    .join('');
  if (html !== questsHtml) {
    questsHtml = html;
    questsEl.innerHTML = html;
  }
  questsEl.hidden = list.length === 0;
}
questsEl.addEventListener('click', (e) => {
  const q = (e.target as HTMLElement).closest<HTMLElement>('[data-q]');
  if (q && claimQuest(state, Number(q.dataset.q))) {
    saves.save(state);
    render();
  }
});

// ---------- Darstellung ----------

let world: World3D | null = null;

function syncWorld() {
  const aktiv = activeBuilds(state);
  const cellBuilds = aktiv.filter((b) => b.key === 'zellen').map((b) => ({ remaining: b.remaining, total: b.total }));
  const blockJob = aktiv.find((b) => b.key === 'block') ?? null;
  world?.setState({
    beds: capacity(state),
    prisoners: wholePrisoners(state),
    kantineLevel: state.levels.kantine,
    cooks: state.staff.koch,
    counters: counters(state),
    serviceSeconds: serviceSeconds(state),
    hunger: state.hunger,
    dirt: state.dirt,
    blocks: blocks(state),
    furnish: { bed: 0, shelf: false, tv: false },
    cellUp: state.cells.map((c) => ({ bed: c.bett, shelf: c.regal > 0, tv: c.fernseher > 0 })),
    baths: state.baths.map((b) => ({ dusche: [...b.dusche], waschbecken: [...b.waschbecken], klo: [...b.klo] })),
    generators: 1 + state.levels.generator,
    tanks: 1 + state.levels.pumpe,
    riot: state.riot > 0,
    guards: state.staff.wache,
    guardGear: state.levels.ausruestung,
    ...dayPhase(state),
    hour: clock(state).hour + clock(state).minute / 60,
    hof: { sitz: state.levels.hof > 0, basket: state.levels.basketball > 0, gym: state.levels.gym > 0 },
    bibliothek: state.levels.bibliothek,
    computers: state.levels.computer,
    power: powerOk(state),
    strike: state.strike,
    stress: stress(state),
    activeCellBuilds: cellBuilds,
    activeBlockBuild: blockJob ? { remaining: blockJob.remaining, total: blockJob.total } : null,
    condition: {
      ...Object.fromEntries(
        ['zelle', 'flur', 'kantine', 'duschen', 'strom', 'wasser', 'aufnahme', 'verwaltung', 'wachraum', 'hof', 'bibliothek'].map((t) => [t, roomCondition(state, t)]),
      ),
      // Die Küche ist so sauber wie die Kantine, zu der sie gehört
      kueche: roomCondition(state, 'kantine'),
    },
  });
}

function render() {
  $('money').textContent = fmt.money(state.money);
  const net = netPerSecond(state) * 60;
  const income = $('income');
  income.textContent = `${net < 0 ? '−' : ''}${fmt.money(Math.abs(net))}/Min.`;
  income.classList.toggle('negative', net < 0);
  const c = clock(state);
  const step = BALANCE.uhrSchrittMinuten;
  $('day').textContent = `Tag ${fmt.number(c.day)}`;
  $('clock').textContent = fmt.time(c.hour, Math.floor(c.minute / step) * step);
  $('prisoners').textContent = `${wholePrisoners(state)} / ${capacity(state)}`;
  $('intake').textContent = `${fmt.number(intakePerSecond(state) * 60)}/Min.`;
  const st = stress(state);
  const stressEl = $('stress');
  stressEl.textContent = `${Math.round(st)}\u00a0%`;
  stressEl.classList.toggle('negative', st >= 50);
  const rt = prisonRating(state);
  $('rating').textContent = `★ ${fmt.decimal(Math.round(rt.stars * 10) / 10)}`;
  $('stat-rating').title =
    `Gefängnis-Bewertung (1–5 Sterne). Zufriedenheit ${Math.round(rt.parts.zufrieden)}, Sauberkeit ${Math.round(rt.parts.sauber)}, Essen ${Math.round(rt.parts.essen)}, Sicherheit ${Math.round(rt.parts.sicherheit)}, Ausstattung ${Math.round(rt.parts.ausstattung)}. Pauschale ${rt.stars >= 3 ? '+' : '−'}${Math.round(Math.abs(ratingFactor(state) - 1) * 100)} %`;
  renderRiot();
  renderEvents();
  $('income-label').textContent = state.strike ? 'Streik!' : 'Einnahmen';
  $('income-label').classList.toggle('negative', state.strike);
  $('stat-total').textContent = fmt.money(state.totalEarned);

  for (const g of GROUPS) {
    for (const c of g.cards) c.update();
    // Badge = wie viele Upgrades der Gruppe gerade bezahlbar sind (Versorgung zeigt bei Problemen stattdessen „!“, siehe renderSupply)
    const n = g.upgrades.filter((id) => canAfford(state, id)).length;
    if (g.id !== 'versorgung') {
      g.badge!.hidden = n === 0;
      g.badge!.textContent = String(n);
    }
  }

  for (const c of staffCards) c.update();
  $('staff-info').textContent =
    `Gehälter zusammen ${fmt.money(wagesPerSecond(state) * 60)}/Min. bei ${fmt.money(incomePerSecond(state) * 60)}/Min. Pauschalen.`;
  $('staff-badge').hidden = !STAFF_IDS.some((id) => staffStatus(id).short);

  renderSupply();
  renderBuilds();
  renderQuests();
  updateRoomPanel();
  syncWorld();
}

// ---------- Strom & Wasser ----------

let supplyAnnounced: ReturnType<typeof supplyProblem> = null;
let supplyTitle: string | null = null;

/** Ein Balken: Verbrauch gegen Leistung. Rot, wenn es nicht reicht; Warnfarbe, wenn es knapp wird. */
function setMeter(id: string, demand: number, supply: number, unit: string, broken: boolean, note: string) {
  const el = $(id);
  const ratio = supply > 0 ? demand / supply : 1;
  el.classList.toggle('out', broken);
  el.classList.toggle('warn', !broken && ratio >= BALANCE.versorgungWarnung);
  el.querySelector<HTMLElement>('.meter-val')!.textContent =
    `${fmt.decimal(demand)} von ${fmt.decimal(supply)} ${unit}`;
  el.querySelector<HTMLElement>('i')!.style.width = `${Math.min(100, Math.round(ratio * 100))}%`;
  el.querySelector<HTMLElement>('.meter-note')!.textContent = note;
}

function renderSupply() {
  const problem = supplyProblem(state);
  const pRatio = powerDemand(state) / powerSupply(state);
  const wRatio = waterDemand(state) / waterSupply(state);
  const tight = pRatio >= BALANCE.versorgungWarnung || wRatio >= BALANCE.versorgungWarnung;
  setMeter(
    'meter-power',
    powerDemand(state),
    powerSupply(state),
    'kW',
    !powerOk(state),
    state.unpaid
      ? 'Rechnung offen: Die Kasse ist leer, der Strom ist abgestellt.'
      : !powerOk(state)
        ? 'AUSFALL: zu wenig Leistung. Kein Licht, keine Pumpen, mehr Stress.'
        : pRatio >= BALANCE.versorgungWarnung
          ? 'Wird knapp – bald einen Generator ausbauen.'
          : 'Läuft.',
  );
  setMeter(
    'meter-water',
    waterDemand(state),
    waterSupply(state),
    'Einh./Min.',
    !waterOk(state),
    !powerOk(state)
      ? 'Aus: Die Pumpen haben keinen Strom.'
      : !waterOk(state)
        ? 'AUSFALL: zu wenig Förderung. Duschen aus, Küche nur halb.'
        : wRatio >= BALANCE.versorgungWarnung
          ? 'Wird knapp – bald Pumpen ausbauen.'
          : 'Läuft.',
  );
  const topPower = $('top-power');
  topPower.textContent = `${Math.round(powerDemand(state))}/${Math.round(powerSupply(state))}\u00a0kW`;
  topPower.classList.toggle('negative', !powerOk(state));
  const topWater = $('top-water');
  topWater.textContent = `${Math.round(waterDemand(state))}/${Math.round(waterSupply(state))}`;
  topWater.classList.toggle('negative', !waterOk(state));
  $('supply-info').textContent =
    `Betriebskosten ${fmt.money(utilitiesPerSecond(state) * 60)}/Min. Pumpen brauchen Strom: Fällt er aus, fließt auch kein Wasser.`;
  const badge = GROUPS.find((g) => g.id === 'versorgung')!.badge!;
  const buyable = ['kantine', 'generator', 'pumpe'].filter((id) => canAfford(state, id as UpgradeId)).length;
  const alert = !!(problem || tight);
  badge.hidden = !alert && buyable === 0;
  badge.textContent = alert ? '!' : String(buyable);
  badge.classList.toggle('badge-alert', alert);
  // Banner und Alarm
  const banner = $('supply-banner');
  banner.hidden = !problem;
  const text = {
    rechnung: 'STROM ABGESTELLT! Die Kasse ist leer – die Rechnung ist offen.',
    strom: 'STROMAUSFALL! Kein Licht, keine Pumpen – bitte Generator ausbauen.',
    wasser: 'KEIN WASSER! Duschen aus, Küche nur halb – bitte Pumpen ausbauen.',
  };
  if (problem) banner.textContent = text[problem];
  if (problem && problem !== supplyAnnounced) notify('Versorgung ausgefallen', text[problem]);
  supplyAnnounced = problem;
  supplyTitle = problem ? '⚠ AUSFALL!' : null;
  if (state.riot <= 0) setTitleAlarm(supplyTitle);
}

// ---------- Unruhe, Riot & Alarm ----------

/** Warnung bei hoher Unruhe nur einmal, bis sie wieder deutlich gesunken ist */
let unrestWarned = false;
let riotAnnounced = false;

/** Meldung zum letzten Ereignis (25 Sekunden lang) und zur laufenden Grippewelle */
function eventText(): { text: string; good: boolean } | null {
  const e = state.lastEvent;
  if (e && state.time - e.at < 25) {
    const money = fmt.money(Math.abs(e.amount));
    if (e.id === 'inspektion') return e.outcome === 'gut' ? { text: `Inspektion bestanden: Prämie ${money}`, good: true } : { text: `Inspektion mit Mängeln: Strafe ${money}`, good: false };
    if (e.id === 'schmuggel') return e.outcome === 'gut' ? { text: `Schmuggel entdeckt, die Wachen waren aufmerksam: Prämie ${money}`, good: true } : { text: 'Schmuggel im Block! Zu wenige Wachen, die Unruhe steigt', good: false };
    if (e.id === 'grippe') return { text: `Grippewelle! Weniger Pauschale, noch ca. ${fmt.duration(state.flu)}`, good: false };
  }
  if (state.flu > 0) return { text: `Grippewelle: Pauschale −${Math.round((1 - BALANCE.ereignisse.grippeFaktor) * 100)} %, noch ca. ${fmt.duration(state.flu)}`, good: false };
  return null;
}

function renderEvents() {
  const el = $('event-banner');
  const t = eventText();
  el.hidden = !t;
  if (t) {
    el.textContent = t.text;
    el.classList.toggle('gut', t.good);
  }
}

function renderRiot() {
  const u = state.unrest;
  const rate = unrestPerMinute(state);
  const el = $('unrest');
  el.textContent = state.riot > 0 ? 'RIOT' : `${Math.round(u)}\u00a0%${rate > 0 && u > 0 ? ' ▲' : ''}`;
  el.classList.toggle('negative', state.riot > 0 || u >= 75);
  const riot = state.riot > 0;
  document.body.classList.toggle('riot', riot);
  const banner = $('riot-banner');
  banner.hidden = !riot;
  if (riot) {
    banner.textContent = `RIOT! Keine Pauschale, bis die Wachen alles im Griff haben – noch ca. ${fmt.duration(state.riot)}`;
  }
  // Alarm: einmal pro Riot, Warnung einmal pro Anstieg über 75 %
  if (riot && !riotAnnounced) {
    riotAnnounced = true;
    notify('RIOT im Gefängnis!', `Die Häftlinge randalieren. Noch ca. ${fmt.duration(state.riot)} ohne Pauschale.`);
  }
  if (!riot) riotAnnounced = false;
  if (!riot && u >= 75 && !unrestWarned) {
    unrestWarned = true;
    notify('Es brodelt …', `Unruhe ${Math.round(u)}\u00a0%. Bei 100 % bricht ein Riot aus.`);
  }
  if (u < 60) unrestWarned = false;
  setTitleAlarm(riot ? '⚠ RIOT!' : supplyTitle);
}

// ---------- Spielschleife ----------
// Läuft auch im Hintergrund-Tab (gedrosselt). Weil die Simulation mit echter
// vergangener Zeit rechnet, geht dabei nichts verloren.

let lastTickAt = Date.now();
let popupAccum = 0;
let popupTimer = 0;

function tick() {
  const now = Date.now();
  const dtMs = now - lastTickAt;
  lastTickAt = now;
  const before = state.money;
  advanceTo(state, now);
  if (dtMs > 0 && dtMs < 3000) {
    popupAccum += state.money - before;
    popupTimer += dtMs;
    if (popupTimer >= 2600) {
      if (Math.abs(popupAccum) >= 1) {
        spawnMoneyPopup(popupAccum, wholePrisoners(state) > 0 ? 'zelle' : 'aufnahme');
      }
      popupAccum = 0;
      popupTimer = 0;
    }
  } else {
    popupAccum = 0;
    popupTimer = 0;
  }
  render();
}

setInterval(tick, TICK_MS);
setInterval(() => saves.save(state), AUTOSAVE_MS);
addEventListener('beforeunload', () => saves.save(state));

// Rückkehr in den Tab nach längerer Zeit: Zusammenfassung zeigen
let hiddenSnapshot: { time: number; money: number; prisoners: number; riots: number } | null = null;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saves.save(state);
    hiddenSnapshot = { time: Date.now(), money: state.money, prisoners: wholePrisoners(state), riots: state.riots };
  } else {
    tick();
    if (hiddenSnapshot) {
      showWelcome({
        seconds: (Date.now() - hiddenSnapshot.time) / 1000,
        earned: state.money - hiddenSnapshot.money,
        newPrisoners: wholePrisoners(state) - hiddenSnapshot.prisoners,
        riots: state.riots - hiddenSnapshot.riots,
        repairs: 0,
        riotSeconds: 0,
        freed: 0,
      });
      hiddenSnapshot = null;
    }
  }
});

function showWelcome(r: StepResult) {
  if (r.seconds < BALANCE.rueckkehrMeldungAbSekunden || (r.earned <= 0 && r.riots === 0)) return;
  $('away-time').textContent = fmt.duration(r.seconds);
  $('away-money').textContent = (r.earned < 0 ? '−' : '+') + fmt.money(Math.abs(r.earned));
  const riot = $('away-riot');
  riot.hidden = r.riots === 0;
  riot.textContent =
    r.riots === 0
      ? ''
      : `Riot! ${r.riotSeconds > 0 ? fmt.duration(r.riotSeconds) + ' Stillstand' : 'Es gab Krawall'}` +
        (r.repairs > 0 ? `, Reparatur ${fmt.money(r.repairs)}.` : '.');
  $('away-prisoners').textContent = '+' + fmt.number(r.newPrisoners);
  const d = $<HTMLDialogElement>('welcome');
  if (!d.open) d.showModal();
}

// ---------- Leiste: Bauen & Menü ----------

const staffPanel = $('staff-panel');
const menu = $('menu');
const roomPanel = $('room-panel');

function closePanels() {
  for (const g of GROUPS) g.panel!.hidden = true;
  staffPanel.hidden = true;
  menu.hidden = true;
  roomPanel.hidden = true;
}

function toggle(el: HTMLElement) {
  const wasHidden = el.hidden;
  closePanels();
  el.hidden = !wasHidden;
}

for (const g of GROUPS) g.button!.addEventListener('click', () => toggle(g.panel!));
$('btn-staff').addEventListener('click', () => toggle(staffPanel));
$('btn-menu').addEventListener('click', () => toggle(menu));
$('room-close').addEventListener('click', closePanels);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closePanels();
});

// ---------- Welt: Klick auf Raum → Upgrade-Panel ----------

let openRoom: Room | null = null;
let roomCards: { el: HTMLElement; update: () => void }[] = [];

function openCellPanel(i: number) {
  closePanels();
  tip.hidden = true;
  openRoom = { id: `zelle-${i}`, type: 'zelle', name: `Zelle ${i + 1}`, rects: [], group: `zelle-${i}` };
  roomCards = [makeCellPanel(i, openCellPanel)];
  $('room-title').textContent = `Zelle ${i + 1}`;
  $('room-upgrade').replaceChildren(...roomCards.map((c) => c.el));
  roomPanel.hidden = false;
  updateRoomPanel();
}

function onRoomClick(room: Room | null) {
  closePanels();
  tip.hidden = true;
  if (room?.id === 'slot-block') {
    openRoom = room;
    roomCards = [makeCard('block')];
    $('room-title').textContent = 'Neuer Zellenblock';
    $('room-upgrade').replaceChildren(...roomCards.map((c) => c.el));
    roomPanel.hidden = false;
    updateRoomPanel();
    return;
  }
  const zellenNr = room ? /^zelle-(\d+)$/.exec(room.id) : null;
  if (room && zellenNr && Number(zellenNr[1]) < Math.ceil(capacity(state) / 2)) {
    openCellPanel(Number(zellenNr[1]));
    return;
  }
  const duschNr = room ? /^duschen-(\d+)$/.exec(room.id) : null;
  if (room && duschNr && Number(duschNr[1]) < blocks(state)) {
    openRoom = room;
    roomCards = [makeBathPanel(Number(duschNr[1]))];
    $('room-title').textContent = 'Duschraum';
    $('room-upgrade').replaceChildren(...roomCards.map((c) => c.el));
    roomPanel.hidden = false;
    updateRoomPanel();
    return;
  }
  if (room?.type === 'kueche') room = { ...room, type: 'kantine', name: 'Kantine & Küche', upgrade: 'kantine', staff: 'koch' };
  if (!room?.upgrade && !room?.staff) return;
  openRoom = room;
  roomCards = room.upgrade ? [makeCard(room.upgrade)] : [];
  if (room.staff) roomCards.push(makeStaffCard(room.staff));
  if (room.type === 'aufnahme' || room.type === 'schalterbuero') roomCards.push(makeCard('computer'));
  if (room.type === 'wachraum') roomCards.push(makeCard('ausruestung'));
  if (room.type === 'hof') roomCards.push(makeCard('basketball'), makeCard('gym'));
  $('room-title').textContent = room.type === 'zelle' ? 'Zellenblock' : room.name;
  // Zellen: Neuer-Block-Karte gleich dazu (das ist das Upgrade, das man braucht, wenn der Block voll ist)
  if (room.type === 'zelle') roomCards.push(makeCard('block'));
  $('room-upgrade').replaceChildren(...roomCards.map((c) => c.el));
  roomPanel.hidden = false;
  updateRoomPanel();
}

const RAUM_HINWEIS: Partial<Record<Room['type'], string>> = {
  krankenstation: 'Eingangscheck und Versorgung',
  umkleide: 'Abgabe von Zivilkleidung (Einlass)',
  rueckgabe: 'Ausgabe bei Entlassung',
  waescherei: 'Häftlingskleidung waschen',
  lager: 'Vorräte und Lieferungen',
};
const tip = $('world-tip');
function onHover(room: Room | null, x: number, y: number) {
  if (!room) {
    tip.hidden = true;
    return;
  }
  const klickbar = !!(room.upgrade || room.staff || room.type === 'kueche' || room.type === 'duschen' || /^zelle-\d+$/.test(room.id));
  const ruin = (room.type === 'hof' && state.levels.hof === 0) || (room.type === 'bibliothek' && state.levels.bibliothek === 0);
  if (room.id === 'slot-block') {
    tip.innerHTML = `<strong>Neuer Zellenblock</strong> <span>klicken zum Bauen (${fmt.money(upgradeCost(state, 'block'))})</span>`;
  } else if (room.id === 'slot-zelle') {
    const voll = upgradeBlocked(state, 'zellen');
    tip.innerHTML = voll
      ? `<strong>Freie Zellenbucht</strong> <span>Block voll – erst neuen Zellenblock bauen</span>`
      : `<strong>Freier Bauplatz: Zelle</strong> <span>klicken zum Bauen (${fmt.money(upgradeCost(state, 'zellen'))})</span>`;
  } else if (klickbar) {
    tip.innerHTML = `<strong>${room.name}${ruin ? ' (Ruine)' : ''}</strong> <span>klicken zum ${ruin ? 'Renovieren' : room.type === 'zelle' ? 'Ausbauen' : 'Verbessern'}</span>`;
  } else {
    const hinweis = RAUM_HINWEIS[room.type] ?? 'Funktionsraum';
    tip.innerHTML = `<strong>${room.name}</strong> <span>${hinweis}</span>`;
  }
  tip.hidden = false;
  const host = $('world');
  const maxX = Math.max(8, host.clientWidth - tip.offsetWidth - 8);
  const maxY = Math.max(8, host.clientHeight - tip.offsetHeight - 8);
  tip.style.left = `${Math.max(8, Math.min(x + 16, maxX))}px`;
  tip.style.top = `${Math.max(8, Math.min(y + 16, maxY))}px`;
}

function roomInfoText(room: Room): string {
  if (room.id === 'slot-block') {
    return `Freier Bauplatz für Block ${blocks(state) + 1} (${BALANCE.bettenProBlock} zusätzliche Betten inkl. Duschraum).`;
  }
  switch (room.type) {
    case 'zelle':
      return `${blocks(state)} ${blocks(state) === 1 ? 'Block' : 'Blöcke'} · ${world?.info.cells ?? 0} Zellen · ${capacity(state)} von max. ${maxBeds(state)} Betten · ${wholePrisoners(state)} belegt. Schlafmangel ${sleepLack(state)}\u00a0%, Zufriedenheit ${happiness(state)}\u00a0%.`;
    case 'duschen': {
      const sh = showerStats(state);
      return `Duschleistung ${fmt.decimal(sh.perBlock)} Gänge/Min. je Block · Bedarf ${fmt.decimal(sh.need)} Duschgänge/Min., geschafft ${fmt.decimal(sh.served)}. ` +
        `Dreck ${Math.round(state.dirt)}\u00a0%. ${dirtTarget(state) < 0.5 ? 'Alle werden sauber.' : 'Engpass: zu wenig Duschen (Stufen ausbauen).'}`;
    }
    case 'strom':
      return `Die Generatoren liefern ${fmt.number(powerSupply(state))} kW, gebraucht werden ${fmt.decimal(powerDemand(state))} kW. ` +
        (powerOk(state) ? 'Der Strom läuft.' : 'Ausfall: Es reicht nicht – Licht und Pumpen sind aus.');
    case 'wasser':
      return `Die Pumpen fördern ${fmt.number(waterSupply(state))} Einheiten/Min., gebraucht werden ${fmt.decimal(waterDemand(state))}. ` +
        (waterOk(state) ? 'Das Wasser fließt.' : powerOk(state) ? 'Ausfall: Es reicht nicht – Duschen aus, Küche nur halb.' : 'Ausfall: Die Pumpen haben keinen Strom.');
    case 'aufnahme':
    case 'schalterbuero':
      return `Hier kommen die Neuen an: ${counters(state)} Schalter, ${fmt.decimal(intakePerSecond(state) * 60)} pro Minute.`;
    case 'verwaltung': {
      const cut = 1 - stressFactor(state);
      return `Hier werden die Verträge verhandelt: ${incomePerPrisoner(state).toFixed(2)} € pro Häftling und Sekunde.` +
        (cut > 0.005 ? ` Wegen Stress kürzt der Staat gerade um ${Math.round(cut * 100)}\u00a0%.` : '');
    }
    case 'wachraum': {
      const cover = Math.round(guardCover(state) * 100);
      return `Bewacht: ${cover}\u00a0% (eine Wache für ${BALANCE.haeftlingeProWache} Häftlinge). ` +
        `Unruhe ${Math.round(state.unrest)}\u00a0%, ein Riot würde jetzt ca. ${fmt.duration(riotDuration(state))} dauern.`;
    }
    case 'kueche':
    case 'kantine': {
      const need = mealsNeeded(state);
      const cap = canteenCapacity(state);
      const cooks = cookOutput(state);
      const limit = need <= mealsServed(state) ? 'Alle werden satt.' : cooks < cap ? 'Engpass: zu wenig Köche.' : 'Engpass: Kantine zu klein.';
      return `Bedarf ${fmt.decimal(need)} Portionen/Min. · Köche schaffen ${fmt.decimal(cooks)} · Platz für ${fmt.decimal(cap)}. ` +
        `Hunger ${Math.round(state.hunger)}\u00a0%. ${limit}`;
    }
    case 'hof': {
      if (state.levels.hof === 0) return 'Noch eine Ruine: Nach dem Renovieren nutzen Häftlinge den Hof in der Freizeit (senkt Stress und Unruhe).';
      const extras = [state.levels.basketball > 0 ? 'Basketballfeld' : '', state.levels.gym > 0 ? 'Sportplatz' : ''].filter(Boolean);
      return `Hof renoviert${extras.length ? ` (${extras.join(', ')})` : ''}. Häftlinge verbringen hier ihre Freizeit im Freien.`;
    }
    case 'bibliothek':
      if (state.levels.bibliothek === 0) return 'Noch eine Ruine: Nach dem Renovieren lesen Häftlinge hier in der Freizeit (Zufriedenheit und Ruhe).';
      return `Bibliothek Stufe ${state.levels.bibliothek} – ${state.levels.bibliothek >= 2 ? 'voll ausgebaut mit vier Lesetischen' : 'Ausbau auf Stufe 2 verdoppelt die Leseplätze'}.`;
    default:
      return '';
  }
}

function updateRoomPanel() {
  if (roomPanel.hidden || !openRoom) return;
  for (const c of roomCards) c.update();
  $('room-info').textContent = roomInfoText(openRoom);
}

// ---------- Welt: Kamera-Knöpfe ----------

function updateZoomLabel() {
  if (!world) return;
  const z = world.zoom;
  $('zoom-level').textContent = `${Number.isInteger(z) ? z : fmt.decimal(z)}×`;
}
$('zoom-in').addEventListener('click', () => { world?.zoomBy(1); updateZoomLabel(); });
$('zoom-out').addEventListener('click', () => { world?.zoomBy(-1); updateZoomLabel(); });
$('zoom-home').addEventListener('click', () => world?.recenter());
setInterval(updateZoomLabel, 300);

// ---------- Export / Import / Reset ----------

const io = $<HTMLDialogElement>('io');
const ioText = $<HTMLTextAreaElement>('io-text');
const ioError = $('io-error');
let ioMode: 'export' | 'import' = 'export';

function openIo(mode: 'export' | 'import') {
  ioMode = mode;
  ioError.hidden = true;
  if (mode === 'export') {
    $('io-title').textContent = 'Spielstand exportieren';
    $('io-hint').textContent = 'Diesen Text irgendwo sicher ablegen. Damit kannst du deinen Stand jederzeit wiederherstellen.';
    $('io-confirm').textContent = 'Kopieren';
    ioText.value = saves.exportString(state);
    ioText.readOnly = true;
  } else {
    $('io-title').textContent = 'Spielstand importieren';
    $('io-hint').textContent = 'Exportierten Text einfügen. Achtung: Der aktuelle Stand wird überschrieben.';
    $('io-confirm').textContent = 'Laden';
    ioText.value = '';
    ioText.readOnly = false;
  }
  menu.hidden = true;
  io.showModal();
  ioText.select();
}

$('io-cancel').addEventListener('click', () => io.close());
$('io-confirm').addEventListener('click', async () => {
  if (ioMode === 'export') {
    try {
      await navigator.clipboard.writeText(ioText.value);
      $('io-confirm').textContent = 'Kopiert ✓';
    } catch {
      ioText.select(); // Fallback: markiert, Strg+C reicht
    }
    return;
  }
  try {
    state = saves.importString(ioText.value, Date.now());
    advanceTo(state, Date.now());
    saves.save(state);
    render();
    io.close();
  } catch {
    ioError.textContent = 'Das sieht nicht nach einem gültigen Spielstand aus.';
    ioError.hidden = false;
  }
});

menu.addEventListener('click', (e) => {
  const action = (e.target as HTMLElement).closest('button')?.dataset.action;
  if (action === 'alarm') void toggleAlarm().then(updateAlarmButton);
  if (action === 'export') openIo('export');
  if (action === 'import') openIo('import');
  if (action === 'reset' && confirm('Wirklich neu anfangen? Der aktuelle Spielstand ist dann weg (außer du hast ihn exportiert).')) {
    state = newGame(Date.now());
    saves.save(state);
    menu.hidden = true;
    render();
  }
});

function updateAlarmButton() {
  const p = alarmPermission();
  const btn = document.querySelector<HTMLButtonElement>('[data-action="alarm"]')!;
  btn.textContent = `Riot-Alarm: ${alarmEnabled() ? 'an' : 'aus'}` + (alarmEnabled() && p === 'denied' ? ' (vom Browser blockiert – nur Tab-Titel)' : '');
}
updateAlarmButton();

// ---------- Start ----------

bindUiScale();
render();
showWelcome(offline);

World3D.create($('world'), { onRoomClick, onHover })
  .then((w) => {
    world = w;
    syncWorld();
    updateZoomLabel();
    if (import.meta.env.DEV) {
      // Nur für Entwicklung/Screenshots: window.__tycoon.state / .world
      (window as unknown as Record<string, unknown>).__tycoon = { state: () => state, world: () => world, render, openCell: openCellPanel, clickRoom: (id: string) => onRoomClick(world?.debug().layout.rooms.find((r) => r.id === id) ?? null) };
    }
  })
  .catch((err) => {
    console.error(err);
    const e = $('world-error');
    e.textContent = 'Die 3D-Welt konnte nicht gestartet werden (WebGL nicht verfügbar?). Das Spiel läuft trotzdem weiter.';
    e.hidden = false;
  });
