import './style.css';
import { BALANCE, UPGRADE_IDS, type UpgradeId } from './game/balance';
import {
  advanceTo,
  buyUpgrade,
  canAfford,
  capacity,
  incomePerPrisoner,
  incomePerSecond,
  intakePerSecond,
  newGame,
  upgradeCost,
  wholePrisoners,
  type GameState,
  type StepResult,
} from './game/sim';
import * as saves from './game/save';
import * as fmt from './ui/format';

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
      return `Betten: ${capacity(state)} → ${capacity(next)}`;
    case 'aufnahme':
      return `Aufnahme: ${fmt.number(intakePerSecond(state) * 60)} → ${fmt.number(intakePerSecond(next) * 60)} /Min.`;
    case 'vertrag':
      return `Pauschale: ${incomePerPrisoner(state).toFixed(2)} → ${incomePerPrisoner(next).toFixed(2)} €/s je Häftling`;
  }
}

const cards = new Map<UpgradeId, { level: HTMLElement; effect: HTMLElement; button: HTMLButtonElement }>();

for (const id of UPGRADE_IDS) {
  const u = BALANCE.upgrades[id];
  const card = document.createElement('article');
  card.className = 'upgrade';
  card.innerHTML = `
    <header><h3>${u.name}</h3><span class="level"></span></header>
    <p class="desc">${u.beschreibung}</p>
    <p class="effect"></p>
    <button class="buy"></button>`;
  const button = card.querySelector<HTMLButtonElement>('.buy')!;
  button.addEventListener('click', () => {
    if (buyUpgrade(state, id)) {
      saves.save(state);
      render();
    }
  });
  cards.set(id, {
    level: card.querySelector('.level')!,
    effect: card.querySelector('.effect')!,
    button,
  });
  $('upgrades').append(card);
}

// ---------- Darstellung ----------

const bedsEl = $('beds');
const MAX_BED_TILES = 400;

function renderBeds() {
  const cap = Math.min(capacity(state), MAX_BED_TILES);
  const occupied = Math.min(wholePrisoners(state), cap);
  while (bedsEl.children.length < cap) bedsEl.append(document.createElement('span'));
  while (bedsEl.children.length > cap) bedsEl.lastElementChild!.remove();
  for (let i = 0; i < cap; i++) {
    bedsEl.children[i].classList.toggle('occupied', i < occupied);
  }
}

function render() {
  $('money').textContent = fmt.money(state.money);
  $('income').textContent = `${fmt.money(incomePerSecond(state) * 60)}/Min.`;
  $('prisoners').textContent = `${wholePrisoners(state)} / ${capacity(state)}`;
  $('intake').textContent = `${fmt.number(intakePerSecond(state) * 60)}/Min.`;
  $('stat-total').textContent = fmt.money(state.totalEarned);

  let affordable = 0;
  for (const id of UPGRADE_IDS) {
    const c = cards.get(id)!;
    const ok = canAfford(state, id);
    if (ok) affordable++;
    c.level.textContent = `Stufe ${state.levels[id]}`;
    c.effect.textContent = effectText(id);
    c.button.textContent = fmt.money(upgradeCost(state, id));
    c.button.disabled = !ok;
  }
  const badge = $('build-badge');
  badge.hidden = affordable === 0;
  badge.textContent = String(affordable);

  renderBeds();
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

function toggle(el: HTMLElement, other: HTMLElement) {
  other.hidden = true;
  el.hidden = !el.hidden;
}

$('btn-build').addEventListener('click', () => toggle(buildPanel, menu));
$('btn-menu').addEventListener('click', () => toggle(menu, buildPanel));
$('world').addEventListener('click', () => {
  buildPanel.hidden = true;
  menu.hidden = true;
});
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    buildPanel.hidden = true;
    menu.hidden = true;
  }
});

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

render();
showWelcome(offline);
