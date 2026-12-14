const full = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 0 });
const compact = new Intl.NumberFormat('de-DE', { notation: 'compact', maximumFractionDigits: 2 });

/** 12.345 € bis unter 1 Mio., danach 1,23 Mio. € */
export function money(n: number): string {
  return (Math.abs(n) < 1_000_000 ? full.format(Math.floor(n)) : compact.format(n)) + '\u00a0€';
}

const oneDecimal = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 1 });

/** 7,5 – höchstens eine Nachkommastelle */
export function decimal(n: number): string {
  return Math.abs(n) < 1_000_000 ? oneDecimal.format(n) : compact.format(n);
}

export function number(n: number): string {
  return Math.abs(n) < 1_000_000 ? full.format(n) : compact.format(n);
}

export function duration(seconds: number): string {
  const s = Math.floor(seconds);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h > 0) return `${h} Std. ${m} Min.`;
  if (m > 0) return `${m} Min.`;
  return `${s} Sek.`;
}

/** Spieluhr: 08:30 */
export function time(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
