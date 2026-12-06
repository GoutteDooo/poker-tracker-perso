const pad = (n) => String(n).padStart(2, '0');

export const toDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayDay = () => toDay(new Date());

export function parseDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day, n) {
  const d = parseDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

export const diffDays = (a, b) => Math.round((parseDay(a) - parseDay(b)) / 86_400_000);

// Lundi de la semaine contenant `day`.
export function startOfWeek(day) {
  const d = parseDay(day);
  return addDays(day, -((d.getDay() + 6) % 7));
}

const fmt = (opts) => new Intl.DateTimeFormat('fr-FR', opts);
const long = fmt({ weekday: 'long', day: 'numeric', month: 'long' });
const short = fmt({ weekday: 'short', day: 'numeric', month: 'short' });
const numeric = fmt({ day: '2-digit', month: '2-digit', year: '2-digit' });
const monthYear = fmt({ month: 'long', year: 'numeric' });

export const formatLong = (day) => long.format(parseDay(day));
export const formatShort = (day) => short.format(parseDay(day));
export const formatNumeric = (day) => (day ? numeric.format(parseDay(day)) : '—');
export const formatMonth = (day) => monthYear.format(parseDay(day));

// « aujourd'hui », « demain », « dans 5 j », « il y a 3 j »
export function relative(day, from = todayDay()) {
  const n = diffDays(day, from);
  if (n === 0) return 'aujourd’hui';
  if (n === 1) return 'demain';
  if (n === -1) return 'hier';
  return n > 0 ? `dans ${n} j` : `il y a ${-n} j`;
}
