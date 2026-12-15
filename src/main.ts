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
  showerPlaces,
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
  type GameState,
  type StepResult,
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
      return `Beds: ${capacity(state)}\u00a0» ${capacity(next)}`;
    case 'aufnahme':
      return `Counters: ${counters(state)}\u00a0» ${counters(next)} (${fmt.decimal(intakePerSecond(state) * 60)}\u00a0» ${fmt.decimal(intakePerSecond(next) * 60)} new/min)`;
    case 'computer':
      return `Per prisoner: ${fmt.number(serviceSeconds(state))}\u00a0s\u00a0» ${fmt.number(serviceSeconds(next))}\u00a0s`;
    case 'vertrag':
      return `Payment: €${incomePerPrisoner(state).toFixed(2)}\u00a0» €${incomePerPrisoner(next).toFixed(2)} /s per prisoner`;
    case 'kantine':
      return `Canteen: ${fmt.number(canteenCapacity(state))}\u00a0» ${fmt.number(canteenCapacity(next))} meals/min`;
    case 'block':
      return `Blocks: ${blocks(state)}\u00a0» ${blocks(next)} · room for ${maxBeds(next)} beds`;
    case 'duschen':
      return `Shower stalls per block: ${showerPlaces(state)}\u00a0» ${showerPlaces(next)}`;
    case 'komfort':
      return `Sleep deprivation: ${sleepLack(state)}\u00a0» ${sleepLack(next)}\u00a0%`;
    case 'generator':
      return `Power: ${fmt.number(powerSupply(state))}\u00a0» ${fmt.number(powerSupply(next))} kW (demand now ${fmt.decimal(powerDemand(state))} kW)`;
    case 'pumpe':
      return `Water: ${fmt.number(waterSupply(state))}\u00a0» ${fmt.number(waterSupply(next))} units/min (pumps need +${fmt.decimal(BALANCE.stromProPumpenStufe)} kW)`;
    case 'ausruestung':
      return `Riot: ${fmt.decimal(riotDuration(state) / 60)}\u00a0» ${fmt.decimal(riotDuration(next) / 60)} min · repairs ${fmt.money(repairCost(state))}\u00a0» ${fmt.money(repairCost(next))}`;
    case 'hof':
    case 'basketball':
    case 'gym':
    case 'bibliothek': {
      const verb = state.levels[id] === 0 ? 'Ruin → renovated · ' : '';
      const extra =
        id === 'hof' ? ` · needs ${Math.round(BALANCE.hofWachenAufschlag * 100)}\u00a0% more guards` : id === 'gym' ? ` · riots ${Math.round(BALANCE.gymRiotAufschlag * 100)}\u00a0% longer` : '';
      return `${verb}Stress: ${Math.round(stress(state))}\u00a0» ${Math.round(stress(next))}\u00a0%${extra}`;
    }
    case 'regal':
    case 'fernseher':
      return `Contentment: ${happiness(state)}\u00a0» ${happiness(next)}\u00a0% · stress −${fmt.decimal(happiness(next) * BALANCE.zufriedenheitGegenStress)}`;
  }
}

/** Was das Personal gerade schafft – und ob es zu wenige sind */
function staffStatus(id: StaffId): { text: string; short: boolean } {
  if (state.strike && state.staff[id] > 0) return { text: 'Strike: the account is empty, nobody is working.', short: true };
  switch (id) {
    case 'koch': {
      const need = mealsNeeded(state);
      const cooks = cookOutput(state);
      const short = cooks < need && cooks < canteenCapacity(state);
      return {
        text: `Cooking ${fmt.decimal(cooks)} of ${fmt.decimal(need)} needed meals/min.` + (short ? ' Not enough cooks!' : ''),
        short,
      };
    }
    case 'wache': {
      const cover = guardCover(state);
      const short = cover < 1 && wholePrisoners(state) > 0;
      return {
        text: `Guarded: ${Math.round(cover * 100)}\u00a0% of prisoners.` + (short ? ` You would need ${Math.ceil(wholePrisoners(state) / BALANCE.haeftlingeProWache)} to cover everyone.` : ''),
        short,
      };
    }
  }
}

const UPGRADE_ROOM: Record<UpgradeId, Room['type'] | 'slot-block'> = {
  zellen: 'zelle',
  komfort: 'zelle',
  regal: 'zelle',
  fernseher: 'zelle',
  block: 'slot-block',
  kantine: 'kantine',
  duschen: 'duschen',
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
      <button class="fire">Fire</button>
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
      level.textContent = state.strike && n > 0 ? `${n} employed · STRIKE` : `${n} employed`;
      level.classList.toggle('negative', state.strike && n > 0);
      effect.textContent = `Wage ${fmt.money(def.gehaltProMinute)}/min each · total ${fmt.money(n * def.gehaltProMinute)}/min`;
      buy.textContent = `Hire ${fmt.money(def.einstellKosten)}`;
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
      level.textContent = `Level ${state.levels[id]}`;
      const blocked = upgradeBlocked(state, id);
      const full = id === 'zellen';
      const needs = upgradeNeeds(state, id);
      effect.textContent = !blocked
        ? effectText(id)
        : full
          ? `Block full (${maxBeds(state)} beds). Build a new cell block first.`
          : needs
            ? `Requires first: ${BALANCE.upgrades[needs].name}.`
            : 'Fully upgraded.';
      button.textContent = blocked ? (full ? 'Block full' : needs ? 'Locked' : 'Done') : fmt.money(upgradeCost(state, id));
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
  { id: 'zellen', title: 'Cells', icon: 'zellen', upgrades: ['zellen', 'block', 'komfort', 'regal', 'fernseher'], cards: [] },
  { id: 'versorgung', title: 'Supply', icon: 'versorgung', upgrades: ['kantine', 'duschen', 'generator', 'pumpe'], cards: [] },
  { id: 'freizeit', title: 'Leisure', icon: 'freizeit', upgrades: ['hof', 'basketball', 'gym', 'bibliothek'], cards: [] },
  { id: 'sicherheit', title: 'Security', icon: 'sicherheit', upgrades: ['ausruestung'], cards: [] },
  { id: 'verwaltung', title: 'Admin', icon: 'verwaltung', upgrades: ['aufnahme', 'computer', 'vertrag'], cards: [] },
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

// ---------- Darstellung ----------

let world: World3D | null = null;

function syncWorld() {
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
    showerPlaces: showerPlaces(state),
    furnish: { bed: state.levels.komfort, shelf: state.levels.regal > 0, tv: state.levels.fernseher > 0 },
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
  income.textContent = `${net < 0 ? '−' : ''}${fmt.money(Math.abs(net))}/min`;
  income.classList.toggle('negative', net < 0);
  const c = clock(state);
  const step = BALANCE.uhrSchrittMinuten;
  $('day').textContent = `Day ${fmt.number(c.day)}`;
  $('clock').textContent = fmt.time(c.hour, Math.floor(c.minute / step) * step);
  $('prisoners').textContent = `${wholePrisoners(state)} / ${capacity(state)}`;
  $('intake').textContent = `${fmt.number(intakePerSecond(state) * 60)}/min`;
  const st = stress(state);
  const stressEl = $('stress');
  stressEl.textContent = `${Math.round(st)}\u00a0%`;
  stressEl.classList.toggle('negative', st >= 50);
  renderRiot();
  $('income-label').textContent = state.strike ? 'Strike!' : 'Income';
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
    `Wages total ${fmt.money(wagesPerSecond(state) * 60)}/min against ${fmt.money(incomePerSecond(state) * 60)}/min in payments.`;
  $('staff-badge').hidden = !STAFF_IDS.some((id) => staffStatus(id).short);

  renderSupply();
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
    `${fmt.decimal(demand)} of ${fmt.decimal(supply)} ${unit}`;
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
      ? 'Bill unpaid: the account is empty and the power is cut off.'
      : !powerOk(state)
        ? 'OUTAGE: not enough output. No lights, no pumps, more stress.'
        : pRatio >= BALANCE.versorgungWarnung
          ? 'Getting tight – upgrade a generator soon.'
          : 'Running.',
  );
  setMeter(
    'meter-water',
    waterDemand(state),
    waterSupply(state),
    'units/min',
    !waterOk(state),
    !powerOk(state)
      ? 'Off: the pumps have no power.'
      : !waterOk(state)
        ? 'OUTAGE: not enough pumping. Showers off, kitchen at half speed.'
        : wRatio >= BALANCE.versorgungWarnung
          ? 'Getting tight – upgrade the pumps soon.'
          : 'Running.',
  );
  const topPower = $('top-power');
  topPower.textContent = `${Math.round(powerDemand(state))}/${Math.round(powerSupply(state))}\u00a0kW`;
  topPower.classList.toggle('negative', !powerOk(state));
  const topWater = $('top-water');
  topWater.textContent = `${Math.round(waterDemand(state))}/${Math.round(waterSupply(state))}`;
  topWater.classList.toggle('negative', !waterOk(state));
  $('supply-info').textContent =
    `Running costs ${fmt.money(utilitiesPerSecond(state) * 60)}/min. Pumps need power: if it fails, the water stops too.`;
  const badge = GROUPS.find((g) => g.id === 'versorgung')!.badge!;
  const buyable = ['kantine', 'duschen', 'generator', 'pumpe'].filter((id) => canAfford(state, id as UpgradeId)).length;
  const alert = !!(problem || tight);
  badge.hidden = !alert && buyable === 0;
  badge.textContent = alert ? '!' : String(buyable);
  badge.classList.toggle('badge-alert', alert);
  // Banner und Alarm
  const banner = $('supply-banner');
  banner.hidden = !problem;
  const text = {
    rechnung: 'POWER CUT OFF! The account is empty – the bill is unpaid.',
    strom: 'POWER OUTAGE! No lights, no pumps – please upgrade a generator.',
    wasser: 'NO WATER! Showers off, kitchen at half speed – please upgrade the pumps.',
  };
  if (problem) banner.textContent = text[problem];
  if (problem && problem !== supplyAnnounced) notify('Supply failure', text[problem]);
  supplyAnnounced = problem;
  supplyTitle = problem ? '⚠ OUTAGE!' : null;
  if (state.riot <= 0) setTitleAlarm(supplyTitle);
}

// ---------- Unruhe, Riot & Alarm ----------

/** Warnung bei hoher Unruhe nur einmal, bis sie wieder deutlich gesunken ist */
let unrestWarned = false;
let riotAnnounced = false;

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
    banner.textContent = `RIOT! No payments until the guards have it under control – about ${fmt.duration(state.riot)} left`;
  }
  // Alarm: einmal pro Riot, Warnung einmal pro Anstieg über 75 %
  if (riot && !riotAnnounced) {
    riotAnnounced = true;
    notify('RIOT in the prison!', `The prisoners are rioting. About ${fmt.duration(state.riot)} without payments.`);
  }
  if (!riot) riotAnnounced = false;
  if (!riot && u >= 75 && !unrestWarned) {
    unrestWarned = true;
    notify('Tension is rising …', `Unrest ${Math.round(u)}\u00a0%. At 100 % a riot breaks out.`);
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
      : `Riot! ${r.riotSeconds > 0 ? fmt.duration(r.riotSeconds) + ' of downtime' : 'There was a disturbance'}` +
        (r.repairs > 0 ? `, repairs ${fmt.money(r.repairs)}.` : '.');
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

function onRoomClick(room: Room | null) {
  closePanels();
  tip.hidden = true;
  if (room?.id === 'slot-block') {
    openRoom = room;
    roomCards = [makeCard('block')];
    $('room-title').textContent = 'New Cell Block';
    $('room-upgrade').replaceChildren(...roomCards.map((c) => c.el));
    roomPanel.hidden = false;
    updateRoomPanel();
    return;
  }
  if (room?.type === 'kueche') room = { ...room, type: 'kantine', name: 'Canteen & Kitchen', upgrade: 'kantine', staff: 'koch' };
  if (!room?.upgrade && !room?.staff) return;
  openRoom = room;
  roomCards = room.upgrade ? [makeCard(room.upgrade)] : [];
  if (room.staff) roomCards.push(makeStaffCard(room.staff));
  if (room.type === 'aufnahme' || room.type === 'schalterbuero') roomCards.push(makeCard('computer'));
  if (room.type === 'wachraum') roomCards.push(makeCard('ausruestung'));
  if (room.type === 'hof') roomCards.push(makeCard('basketball'), makeCard('gym'));
  $('room-title').textContent = room.type === 'zelle' ? 'Cell Block' : room.name;
  // Zellen: Neuer-Block-Karte gleich dazu (das ist das Upgrade, das man braucht, wenn der Block voll ist)
  if (room.type === 'zelle') roomCards.push(makeCard('komfort'), makeCard('regal'), makeCard('fernseher'), makeCard('block'));
  $('room-upgrade').replaceChildren(...roomCards.map((c) => c.el));
  roomPanel.hidden = false;
  updateRoomPanel();
}

const RAUM_HINWEIS: Partial<Record<Room['type'], string>> = {
  krankenstation: 'Entry check and care',
  umkleide: 'Handing in civilian clothes (admission)',
  rueckgabe: 'Handing back clothes on release',
  waescherei: 'Washing prisoner uniforms',
  lager: 'Supplies and deliveries',
};
const tip = $('world-tip');
function onHover(room: Room | null, x: number, y: number) {
  if (!room) {
    tip.hidden = true;
    return;
  }
  const klickbar = !!(room.upgrade || room.staff || room.type === 'kueche');
  const ruin = (room.type === 'hof' && state.levels.hof === 0) || (room.type === 'bibliothek' && state.levels.bibliothek === 0);
  if (room.id === 'slot-block') {
    tip.innerHTML = `<strong>New Cell Block</strong> <span>click to build (${fmt.money(upgradeCost(state, 'block'))})</span>`;
  } else if (klickbar) {
    tip.innerHTML = `<strong>${room.name}${ruin ? ' (ruin)' : ''}</strong> <span>click to ${ruin ? 'renovate' : room.type === 'zelle' ? 'expand' : 'upgrade'}</span>`;
  } else {
    const hinweis = RAUM_HINWEIS[room.type] ?? 'Utility room';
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
    return `Free building plot for block ${blocks(state) + 1} (${BALANCE.bettenProBlock} extra beds incl. shower room).`;
  }
  switch (room.type) {
    case 'zelle':
      return `${blocks(state)} ${blocks(state) === 1 ? 'block' : 'blocks'} · ${world?.info.cells ?? 0} cells · ${capacity(state)} of max. ${maxBeds(state)} beds · ${wholePrisoners(state)} occupied. Sleep deprivation ${sleepLack(state)}\u00a0%, contentment ${happiness(state)}\u00a0%.`;
    case 'duschen': {
      const sh = showerStats(state);
      return `${showerPlaces(state)} shower stalls per block · demand ${fmt.decimal(sh.need)} showers/min, served ${fmt.decimal(sh.served)}. ` +
        `Dirt ${Math.round(state.dirt)}\u00a0%. ${dirtTarget(state) < 0.5 ? 'Everyone gets clean.' : 'Bottleneck: not enough shower stalls.'}`;
    }
    case 'strom':
      return `The generators deliver ${fmt.number(powerSupply(state))} kW, ${fmt.decimal(powerDemand(state))} kW needed. ` +
        (powerOk(state) ? 'The power is on.' : 'Outage: not enough – lights and pumps are off.');
    case 'wasser':
      return `The pumps deliver ${fmt.number(waterSupply(state))} units/min, ${fmt.decimal(waterDemand(state))} needed. ` +
        (waterOk(state) ? 'The water is flowing.' : powerOk(state) ? 'Outage: not enough – showers off, kitchen at half speed.' : 'Outage: the pumps have no power.');
    case 'aufnahme':
    case 'schalterbuero':
      return `New arrivals are processed here: ${counters(state)} counters, ${fmt.decimal(intakePerSecond(state) * 60)} per minute.`;
    case 'verwaltung': {
      const cut = 1 - stressFactor(state);
      return `Contracts are negotiated here: €${incomePerPrisoner(state).toFixed(2)} per prisoner per second.` +
        (cut > 0.005 ? ` Because of stress, the state is currently cutting ${Math.round(cut * 100)}\u00a0%.` : '');
    }
    case 'wachraum': {
      const cover = Math.round(guardCover(state) * 100);
      return `Guarded: ${cover}\u00a0% (one guard per ${BALANCE.haeftlingeProWache} prisoners). ` +
        `Unrest ${Math.round(state.unrest)}\u00a0%, a riot would now last about ${fmt.duration(riotDuration(state))}.`;
    }
    case 'kueche':
    case 'kantine': {
      const need = mealsNeeded(state);
      const cap = canteenCapacity(state);
      const cooks = cookOutput(state);
      const limit = need <= mealsServed(state) ? 'Everyone is fed.' : cooks < cap ? 'Bottleneck: not enough cooks.' : 'Bottleneck: canteen too small.';
      return `Demand ${fmt.decimal(need)} meals/min · cooks manage ${fmt.decimal(cooks)} · room for ${fmt.decimal(cap)}. ` +
        `Hunger ${Math.round(state.hunger)}\u00a0%. ${limit}`;
    }
    case 'hof': {
      if (state.levels.hof === 0) return 'Still a ruin: once renovated, prisoners use the yard in their free time (lowers stress and unrest).';
      const extras = [state.levels.basketball > 0 ? 'basketball court' : '', state.levels.gym > 0 ? 'sports ground' : ''].filter(Boolean);
      return `Yard renovated${extras.length ? ` (${extras.join(', ')})` : ''}. Prisoners spend their free time outdoors here.`;
    }
    case 'bibliothek':
      if (state.levels.bibliothek === 0) return 'Still a ruin: once renovated, prisoners read here in their free time (contentment and calm).';
      return `Library level ${state.levels.bibliothek} – ${state.levels.bibliothek >= 2 ? 'fully built with four reading tables' : 'upgrading to level 2 doubles the reading seats'}.`;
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
    $('io-title').textContent = 'Export save';
    $('io-hint').textContent = 'Store this text somewhere safe. You can restore your progress with it at any time.';
    $('io-confirm').textContent = 'Copy';
    ioText.value = saves.exportString(state);
    ioText.readOnly = true;
  } else {
    $('io-title').textContent = 'Import save';
    $('io-hint').textContent = 'Paste the exported text. Careful: your current progress will be overwritten.';
    $('io-confirm').textContent = 'Load';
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
      $('io-confirm').textContent = 'Copied ✓';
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
    ioError.textContent = 'That does not look like a valid save.';
    ioError.hidden = false;
  }
});

menu.addEventListener('click', (e) => {
  const action = (e.target as HTMLElement).closest('button')?.dataset.action;
  if (action === 'alarm') void toggleAlarm().then(updateAlarmButton);
  if (action === 'export') openIo('export');
  if (action === 'import') openIo('import');
  if (action === 'reset' && confirm('Really start over? Your current save will be gone (unless you exported it).')) {
    state = newGame(Date.now());
    saves.save(state);
    menu.hidden = true;
    render();
  }
});

function updateAlarmButton() {
  const p = alarmPermission();
  const btn = document.querySelector<HTMLButtonElement>('[data-action="alarm"]')!;
  btn.textContent = `Riot alarm: ${alarmEnabled() ? 'on' : 'off'}` + (alarmEnabled() && p === 'denied' ? ' (blocked by the browser – tab title only)' : '');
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
      (window as unknown as Record<string, unknown>).__tycoon = { state: () => state, world: () => world, render };
    }
  })
  .catch((err) => {
    console.error(err);
    const e = $('world-error');
    e.textContent = 'The 3D world could not start (WebGL unavailable?). The game keeps running anyway.';
    e.hidden = false;
  });
