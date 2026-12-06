// Toutes les dates « jour » sont des chaînes YYYY-MM-DD dans le fuseau local du PC.

const pad = (n) => String(n).padStart(2, '0');

export function toDay(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function today() {
  return toDay(new Date());
}

export function parseDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day, n) {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export function diffDays(a, b) {
  return Math.round((parseDay(a) - parseDay(b)) / 86_400_000);
}

export function isDay(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(parseDay(value).getTime());
}

// Lundi de la semaine contenant `day`.
export function startOfWeek(day) {
  return addDays(day, -((parseDay(day).getDay() + 6) % 7));
}

export function startOfMonth(day) {
  return `${day.slice(0, 7)}-01`;
}

export function endOfMonth(day) {
  const d = parseDay(startOfMonth(day));
  return toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

const pad2 = (n) => String(n).padStart(2, '0');
export const toTime = (date) => `${pad2(date.getHours())}:${pad2(date.getMinutes())}`;

// Durée en minutes entre deux heures HH:MM (une fin avant le début = session passée minuit).
export function minutesBetween(start, end) {
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const diff = toMin(end) - toMin(start);
  return diff < 0 ? diff + 24 * 60 : diff;
}
