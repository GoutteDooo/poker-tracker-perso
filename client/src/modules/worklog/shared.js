export const KINDS = [
  { value: 'jeu', label: 'Jeu' },
  { value: 'hors_table', label: 'Hors table' },
];
export const kindLabel = (k) => KINDS.find((x) => x.value === k)?.label ?? k;

export const FEELINGS = [
  { value: 1, label: 'Très faible' },
  { value: 2, label: 'Faible' },
  { value: 3, label: 'Normal' },
  { value: 4, label: 'Fort' },
  { value: 5, label: 'Très fort' },
];

// 0 → « 0 h », 45 → « 45 min », 150 → « 2 h 30 », 600 → « 10 h »
export function formatHours(minutes) {
  const m = Math.round(minutes ?? 0);
  if (m > 0 && m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const rest = m % 60;
  return rest ? `${h} h ${String(rest).padStart(2, '0')}` : `${h} h`;
}

export function minutesBetween(start, end) {
  if (!start || !end) return null;
  const toMin = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const diff = toMin(end) - toMin(start);
  return diff < 0 ? diff + 24 * 60 : diff;
}

export const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
