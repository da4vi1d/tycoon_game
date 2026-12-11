/**
 * Riot-Alarm: Desktop-Benachrichtigung (Notification API) und als Rückfall ein blinkender Tab-Titel.
 * Die Benachrichtigung braucht einmal die Erlaubnis im Browser; ein-/ausschalten im Menü.
 * Die Einstellung liegt bewusst nicht im Spielstand (gehört zum Browser, nicht zum Gefängnis).
 */
const KEY = 'tycoon_alarm';

export function alarmEnabled(): boolean {
  return localStorage.getItem(KEY) === 'an';
}

export function alarmPermission(): NotificationPermission | 'nicht-unterstuetzt' {
  return 'Notification' in window ? Notification.permission : 'nicht-unterstuetzt';
}

/** Schaltet den Alarm um. Beim Einschalten wird (falls nötig) die Erlaubnis abgefragt. */
export async function toggleAlarm(): Promise<boolean> {
  if (alarmEnabled()) {
    localStorage.setItem(KEY, 'aus');
    return false;
  }
  if ('Notification' in window && Notification.permission === 'default') {
    await Notification.requestPermission();
  }
  localStorage.setItem(KEY, 'an');
  return true;
}

/** Meldung auf den Desktop – nur wenn eingeschaltet und erlaubt. Gibt zurück, ob sie raus ist. */
export function notify(title: string, body: string): boolean {
  if (!alarmEnabled() || alarmPermission() !== 'granted') return false;
  try {
    const n = new Notification(title, { body, tag: 'tycoon-riot' });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

// ---------- Blinkender Tab-Titel (funktioniert immer, auch ohne Erlaubnis) ----------

const baseTitle = document.title;
let blink: number | null = null;

export function setTitleAlarm(text: string | null): void {
  if (text === null) {
    if (blink !== null) clearInterval(blink);
    blink = null;
    document.title = baseTitle;
    return;
  }
  if (blink !== null) return;
  let on = false;
  blink = window.setInterval(() => {
    on = !on;
    document.title = on ? text : baseTitle;
  }, 1000);
}
