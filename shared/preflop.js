// Arbre préflop façon GTO Wizard : rejoue une séquence d'actions, donne le joueur qui doit parler,
// ses actions possibles, et le nom du spot. Partagé entre le serveur et l'interface.

export const FORMATS = {
  '3max': ['BTN', 'SB', 'BB'],
  HU: ['SB', 'BB'],
};

export const OPPONENTS = [
  { value: 'fish', label: 'Fish' },
  { value: 'reg', label: 'Reg' },
  { value: 'mixte', label: 'Mixte' },
];

const ALLIN = Number.POSITIVE_INFINITY;

// Rejoue `actions` ([{ pos, action }]) et renvoie l'état du coup.
// Lève une erreur si une action n'est pas possible à ce moment-là.
export function replay(format, actions = []) {
  const order = FORMATS[format];
  if (!order) throw new Error(`Format inconnu : ${format}`);
  const players = Object.fromEntries(order.map((pos) => [pos, {
    pos, folded: false, allin: false, acted: false, matched: pos === 'BB' ? 1 : pos === 'SB' ? 0.5 : 0, last: null,
  }]));
  const s = { format, order, players, bet: 1, raises: 0, limpers: 0, aggressor: null, firstLimper: null, history: [], toAct: order[0] };

  for (const { pos, action } of actions) {
    if (s.toAct !== pos) throw new Error(`Ce n'est pas à ${pos} de parler`);
    const option = options(s).find((o) => o.action === action);
    if (!option) throw new Error(`Action impossible pour ${pos} : ${action}`);
    apply(s, pos, action, option.label);
    s.toAct = nextToAct(s, pos);
  }
  return s;
}

// Actions possibles pour le joueur qui doit parler, avec leur libellé.
export function options(s) {
  if (!s.toAct) return [];
  const p = s.players[s.toAct];
  if (s.bet === ALLIN) return [opt('fold'), opt('call')];
  if (s.raises === 0) {
    const raise = opt('raise', s.limpers > 0 ? 'Iso' : 'Raise');
    if (p.matched === s.bet) return [opt('check'), raise, opt('allin')]; // BB face à des limps
    return [opt('fold'), opt('limp'), raise, opt('allin')];
  }
  if (s.raises === 1) return [opt('fold'), opt('call'), opt('raise', '3bet'), opt('allin')];
  return [opt('fold'), opt('call'), opt('allin')];
}

const LABELS = { fold: 'Fold', limp: 'Limp', check: 'Check', call: 'Call', allin: 'All-in', raise: 'Raise' };
const opt = (action, label = LABELS[action]) => ({ action, label });

function apply(s, pos, action, label) {
  const p = s.players[pos];
  p.acted = true;
  p.last = { action, label };
  s.history.push({ pos, action, label });
  switch (action) {
    case 'fold': p.folded = true; break;
    case 'check': break;
    case 'limp':
      p.matched = s.bet;
      s.limpers++;
      s.firstLimper ??= pos;
      break;
    case 'call':
      p.matched = s.bet;
      if (s.bet === ALLIN) p.allin = true;
      break;
    case 'raise':
      s.raises++;
      s.bet = s.raises + 1;
      p.matched = s.bet;
      s.aggressor = pos;
      break;
    case 'allin':
      s.bet = ALLIN;
      p.matched = ALLIN;
      p.allin = true;
      s.aggressor = pos;
      break;
  }
}

// Joueur suivant qui doit encore agir, ou null si le préflop est terminé.
function nextToAct(s, last) {
  const live = s.order.filter((pos) => !s.players[pos].folded);
  if (live.length < 2) return null;
  const start = s.order.indexOf(last);
  for (let i = 1; i <= s.order.length; i++) {
    const p = s.players[s.order[(start + i) % s.order.length]];
    if (p.folded || p.allin) continue;
    if (!p.acted || p.matched < s.bet) {
      // Seul joueur encore capable d'agir et rien à suivre : le coup est joué.
      return p.pos;
    }
  }
  return null;
}

// Une action mène-t-elle à la fin du préflop (plus aucune décision à prendre) ?
export function endsHand(format, actions, next) {
  return replay(format, [...actions, next]).toAct === null;
}

const lower = (label) => label.toLowerCase();

// Actions d'un joueur une fois entré dans le coup (un fold avant d'entrer n'apparaît pas) : « limp-all-in ».
function line(s, pos) {
  const acts = s.history.filter((h) => h.pos === pos).map((h) => lower(h.label));
  return acts.join('-');
}

// Nom du spot : format · héros [ses actions] vs adversaire [ses actions] (autres joueurs entrés dans le coup).
// L'open raise du héros est sous-entendu : « 3max · BTN vs SB all-in ».
export function spotName(format, actions) {
  const s = replay(format, actions);
  if (!s.toAct) throw new Error('Le préflop est terminé : aucun spot à étudier');
  const hero = s.toAct;
  const prefix = format === 'HU' ? 'HU' : '3max';
  const entered = (pos) => s.history.some((h) => h.pos === pos && h.action !== 'fold');

  if (!s.order.some(entered)) return `${prefix} · ${hero} open`;

  const heroLine = line(s, hero);
  const heroPart = heroLine && heroLine !== 'raise' ? `${hero} ${heroLine}` : hero;
  const villain = s.aggressor ?? s.firstLimper;
  const others = s.order.filter((pos) => pos !== hero && pos !== villain && entered(pos)).map((pos) => `${pos} ${line(s, pos)}`);

  return `${prefix} · ${heroPart} vs ${villain} ${line(s, villain)}${others.length ? ` (${others.join(', ')})` : ''}`;
}

export const opponentLabel = (value) => OPPONENTS.find((o) => o.value === value)?.label ?? value;

export const fullSpotName = (format, actions, opponent) => `${spotName(format, actions)} · ${opponentLabel(opponent)}`;

// Clé unique d'une séquence (sans le type d'adversaire).
export const pathKey = (format, actions) => `${format}|${actions.map((a) => `${a.pos}:${a.action}`).join(',')}`;

// Tous les spots (nœuds où un joueur doit décider) d'un format, pour vérifier l'arbre.
export function allSpots(format) {
  const out = [];
  const walk = (actions) => {
    const s = replay(format, actions);
    if (!s.toAct) return;
    out.push({ actions, name: spotName(format, actions) });
    for (const o of options(s)) walk([...actions, { pos: s.toAct, action: o.action }]);
  };
  walk([]);
  return out;
}
