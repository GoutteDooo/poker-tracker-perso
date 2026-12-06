export const STATUSES = [
  { value: 'a_etudier', label: 'À étudier' },
  { value: 'en_cours', label: 'En cours' },
  { value: 'conclu', label: 'Conclu' },
];

export const statusLabel = (value) => STATUSES.find((s) => s.value === value)?.label ?? value;

// Suggestions de noms selon la profondeur dans l'arbre (simples raccourcis, le nom reste libre).
const SUGGESTIONS = [
  ['HU', '3-way'],
  ['BTN', 'SB', 'BB'],
  ['Pot limpé vs Fish', 'Pot limpé vs Reg', 'Pot raise vs Fish', 'Pot raise vs Reg', 'Pot 3bet vs Fish', 'Pot 3bet vs Reg'],
];
const STREETS = [
  'Flop : check-check', 'Flop : bet-call', 'Flop : check-raise', 'Flop : à moi de parler', 'Flop : face à un bet',
  'Turn : à moi de parler', 'Turn : face à un bet', 'River : à moi de parler', 'River : face à un bet',
];
export const suggestionsFor = (depth) => SUGGESTIONS[depth] ?? STREETS;

// Reconstruit la hiérarchie à partir de la liste à plat renvoyée par /library/tree.
export function buildTree(flat) {
  const byId = new Map(flat.map((n) => [n.id, { ...n, children: [] }]));
  const roots = [];
  for (const n of byId.values()) (n.parent_id ? byId.get(n.parent_id)?.children : roots)?.push(n);
  return { roots, byId };
}

export function ancestorsOf(byId, id) {
  const out = [];
  for (let n = byId.get(id); n?.parent_id; n = byId.get(n.parent_id)) out.push(n.parent_id);
  return out;
}

export function countDescendants(node) {
  return node.children.reduce((t, c) => t + 1 + countDescendants(c), 0);
}
