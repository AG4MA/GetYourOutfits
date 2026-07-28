const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Data locale in formato YYYY-MM-DD, senza conversioni UTC. */
export function localIsoDate(offsetDays = 0): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Controlla formato e validità reale (esclude, per esempio, 2026-02-31). */
export function isValidIsoDate(value: string): boolean {
  const match = DATE_RE.exec(value);
  if (!match) return false;

  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day, 12);

  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** Converte una data valida a mezzogiorno locale, evitando scarti di fuso. */
export function dateAtLocalNoon(value: string): Date | null {
  if (!isValidIsoDate(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year!, month! - 1, day, 12);
}
