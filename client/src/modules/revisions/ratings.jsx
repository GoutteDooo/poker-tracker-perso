export const RATINGS = {
  1: { label: 'À revoir', className: 'r-again' },
  2: { label: 'Difficile', className: 'r-hard' },
  3: { label: 'Bien', className: 'r-good' },
  4: { label: 'Facile', className: 'r-easy' },
};

export function RatingPill({ rating }) {
  const r = RATINGS[rating];
  return <span className={`pill ${r.className}`}>{r.label}</span>;
}
