import './style.css';
import { BALANCE, UPGRADE_IDS, type UpgradeId } from './game/balance';
import {
  advanceTo,
  buyUpgrade,
  canAfford,
  capacity,
  clock,
  incomePerPrisoner,
  intakePerSecond,
  netPerSecond,
  newGame,
  upgradeCost,
  wholePrisoners,
  type GameState,
  type StepResult,
} from './game/sim';
import * as saves from './game/save';
import * as fmt from './ui/format';
import { bindUiScale } from './ui/scale';
import { World } from './world/world';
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
      return `Betten: ${capacity(state)} » ${capacity(next)}`;
    case 'aufnahme':
      return `Aufnahme: ${fmt.number(intakePerSecond(state) * 60)} » ${fmt.number(intakePerSecond(next) * 60)} /Min.`;
    case 'vertrag':
      return `Pauschale: ${incomePerPrisoner(state).toFixed(2)} » ${incomePerPrisoner(next).toFixed(2)} €/s je Häftling`;
  }
}

/** Eine Upgrade-Karte (kommt im Bauen-Menü und im Raum-Panel vor, immer eine eigene Instanz). */
function makeCard(id: UpgradeId): { el: HTMLElement; update: () => void } {
  const u = BALANCE.upgrades[id];
  const el = document.createElement('article');
  el.className = 'upgrade';
  el.innerHTML = `
    <header><h3>${u.name}</h3><span class="level"></span></header>
    <p class="desc">${u.beschreibung}</p>
    <p class="effect"></p>
    <button class="buy"></button>`;
  const level = el.querySelector<HTMLElement>('.level')!;
  const effect = el.querySelector<HTMLElement>('.effect')!;
  const button = el.querySelector<HTMLButtonElement>('.buy')!;
  button.addEventListener('click', () => {
    if (buyUpgrade(state, id)) {
      saves.save(state);
      render();
    }
  });
  return {
    el,
    update() {
      level.textContent = `Stufe ${state.levels[id]}`;
      effect.textContent = effectText(id);
      button.textContent = fmt.money(upgradeCost(state, id));
      button.disabled = !canAfford(state, id);
    },
  };
}

const cards: { update: () => void }[] = [];
for (const id of UPGRADE_IDS) {
  const card = makeCard(id);
  cards.push(card);
  $('upgrades').append(card.el);
}

// ---------- Darstellung ----------

let world: World | null = null;

function syncWorld() {
  world?.setState({ beds: capacity(state), prisoners: wholePrisoners(state) });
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
  $('stat-total').textContent = fmt.money(state.totalEarned);

  let affordable = 0;
  for (const id of UPGRADE_IDS) if (canAfford(state, id)) affordable++;
  for (const c of cards) c.update();
  const badge = $('build-badge');
  badge.hidden = affordable === 0;
  badge.textContent = String(affordable);

  updateRoomPanel();
  syncWorld();
}

// ---------- Spielschleife ----------
// Läuft auch im Hintergrund-Tab (gedrosselt). Weil die Simulation mit echter
// vergangener Zeit rechnet, geht dabei nichts verloren.

function tick() {
  advanceTo(state, Date.now());
  render();
}

setInterval(tick, TICK_MS);
setInterval(() => saves.save(state), AUTOSAVE_MS);
addEventListener('beforeunload', () => saves.save(state));

// Rückkehr in den Tab nach längerer Zeit: Zusammenfassung zeigen
let hiddenSnapshot: { time: number; money: number; prisoners: number } | null = null;

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    saves.save(state);
    hiddenSnapshot = { time: Date.now(), money: state.money, prisoners: wholePrisoners(state) };
  } else {
    tick();
    if (hiddenSnapshot) {
      showWelcome({
        seconds: (Date.now() - hiddenSnapshot.time) / 1000,
        earned: state.money - hiddenSnapshot.money,
        newPrisoners: wholePrisoners(state) - hiddenSnapshot.prisoners,
      });
      hiddenSnapshot = null;
    }
  }
});

function showWelcome(r: StepResult) {
  if (r.seconds < BALANCE.rueckkehrMeldungAbSekunden || r.earned <= 0) return;
  $('away-time').textContent = fmt.duration(r.seconds);
  $('away-money').textContent = '+' + fmt.money(r.earned);
  $('away-prisoners').textContent = '+' + fmt.number(r.newPrisoners);
  const d = $<HTMLDialogElement>('welcome');
  if (!d.open) d.showModal();
}

// ---------- Leiste: Bauen & Menü ----------

const buildPanel = $('build-panel');
const menu = $('menu');
const roomPanel = $('room-panel');

function closePanels() {
  buildPanel.hidden = true;
  menu.hidden = true;
  roomPanel.hidden = true;
}

function toggle(el: HTMLElement) {
  const wasHidden = el.hidden;
  closePanels();
  el.hidden = !wasHidden;
}

$('btn-build').addEventListener('click', () => toggle(buildPanel));
$('btn-menu').addEventListener('click', () => toggle(menu));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closePanels();
});

// ---------- Welt: Klick auf Raum → Upgrade-Panel ----------

let openRoom: Room | null = null;
let roomCard: { update: () => void } | null = null;

function onRoomClick(room: Room | null) {
  closePanels();
  tip.hidden = true;
  if (!room?.upgrade) return;
  openRoom = room;
  const card = makeCard(room.upgrade);
  roomCard = card;
  $('room-title').textContent = room.type === 'zelle' ? 'Zellenblock' : room.name;
  $('room-upgrade').replaceChildren(card.el);
  roomPanel.hidden = false;
  updateRoomPanel();
}

const tip = $('world-tip');
function onHover(room: Room | null, x: number, y: number) {
  if (!room) {
    tip.hidden = true;
    return;
  }
  tip.innerHTML = `<strong>${room.name}</strong> <span>klicken zum ${room.type === 'zelle' ? 'Ausbauen' : 'Verbessern'}</span>`;
  tip.style.left = `${x + 16}px`;
  tip.style.top = `${y + 16}px`;
  tip.hidden = false;
}

function roomInfoText(room: Room): string {
  switch (room.type) {
    case 'zelle':
      return `${world?.info.cells ?? 0} Zellen · ${capacity(state)} Betten · ${wholePrisoners(state)} belegt`;
    case 'aufnahme':
      return `Hier kommen die Neuen an: ${fmt.number(intakePerSecond(state) * 60)} pro Minute.`;
    case 'verwaltung':
      return `Hier werden die Verträge verhandelt: ${incomePerPrisoner(state).toFixed(2)} € pro Häftling und Sekunde.`;
    default:
      return '';
  }
}

function updateRoomPanel() {
  if (roomPanel.hidden || !openRoom) return;
  roomCard?.update();
  $('room-info').textContent = roomInfoText(openRoom);
}

// ---------- Welt: Kamera-Knöpfe ----------

function updateZoomLabel() {
  if (world) $('zoom-level').textContent = `${world.zoom}×`;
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
  if (action === 'export') openIo('export');
  if (action === 'import') openIo('import');
  if (action === 'reset' && confirm('Wirklich neu anfangen? Der aktuelle Spielstand ist dann weg (außer du hast ihn exportiert).')) {
    state = newGame(Date.now());
    saves.save(state);
    menu.hidden = true;
    render();
  }
});

// ---------- Start ----------

bindUiScale();
render();
showWelcome(offline);

World.create($('world'), { onRoomClick, onHover })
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
    e.textContent = 'Die Pixelwelt konnte nicht gestartet werden (WebGL nicht verfügbar?). Das Spiel läuft trotzdem weiter.';
    e.hidden = false;
  });
