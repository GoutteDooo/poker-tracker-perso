import { endsHand, FORMATS, options, OPPONENTS, pathKey, replay, spotName } from '../../../../shared/preflop.js';

export const ACTION_CLASS = { fold: 'act-fold', check: 'act-passive', call: 'act-passive', limp: 'act-passive', raise: 'act-raise', allin: 'act-allin' };

// Sélection d'un spot dans l'arbre préflop : format, puis actions joueur par joueur.
// `existing` = spots déjà créés ({ id, path_key, opponent, name }) pour signaler doublons et branches déjà travaillées.
export default function SpotBuilder({ value, onChange, opponent, onOpponent, existing = [], excludeId = 0 }) {
  const { format, actions } = value;
  const others = existing.filter((s) => s.path_key && s.id !== excludeId);

  if (!format) {
    return (
      <div className="builder">
        <p className="label">Format</p>
        <div className="format-picker">
          {Object.keys(FORMATS).map((f) => (
            <button type="button" key={f} className="format-btn" onClick={() => onChange({ format: f, actions: [] })}>
              <strong>{f}</strong>
              <span className="muted small">{FORMATS[f].join(' · ')}</span>
            </button>
          ))}
        </div>
      </div>
    );
  }

  const state = replay(format, actions);
  const key = pathKey(format, actions);
  const here = others.filter((s) => s.path_key === key);
  const countUnder = (k) => others.filter((s) => s.path_key === k || s.path_key.startsWith(`${k},`)).length;
  const takenOpponent = (o) => here.some((s) => s.opponent === o);

  return (
    <div className="builder">
      <div className="sequence">
        <button type="button" className="seq-chip format" onClick={() => onChange({ format: null, actions: [] })} title="Changer de format">{format}</button>
        {actions.map((a, i) => (
          <span key={i} className="seq-step">
            <span className="sep">›</span>
            <button
              type="button"
              className={`seq-chip ${ACTION_CLASS[a.action]}`}
              title="Revenir à cette décision"
              onClick={() => onChange({ format, actions: actions.slice(0, i) })}
            >
              {a.pos} {state.history[i].label}
            </button>
          </span>
        ))}
      </div>

      <div className="decision">
        <p className="decision-title">À <strong>{state.toAct}</strong> de parler</p>
        <div className="action-row">
          {options(state).map((o) => {
            const next = { pos: state.toAct, action: o.action };
            const ends = endsHand(format, actions, next);
            const n = ends ? 0 : countUnder(pathKey(format, [...actions, next]));
            return (
              <button
                type="button"
                key={o.action}
                className={`action-btn ${ACTION_CLASS[o.action]}`}
                disabled={ends}
                title={ends ? 'Termine le coup préflop : pas de décision à étudier après' : `${state.toAct} ${o.label}`}
                onClick={() => onChange({ format, actions: [...actions, next] })}
              >
                {o.label}
                {n > 0 && <span className="branch-count" title={`${n} spot(s) déjà créé(s) dans cette branche`}>{n}</span>}
              </button>
            );
          })}
        </div>
        <p className="muted small">Choisis l’action de {state.toAct} pour avancer dans l’arbre, ou garde ce spot.</p>
      </div>

      <div className="spot-preview">
        <p className="eyebrow">Spot</p>
        <p className="spot-preview-name">{spotName(format, actions)}{opponent ? ` · ${OPPONENTS.find((o) => o.value === opponent).label}` : ''}</p>
        <div className="segmented opponent-picker">
          {OPPONENTS.map((o) => {
            const taken = takenOpponent(o.value);
            return (
              <button type="button" key={o.value} disabled={taken} className={opponent === o.value ? 'active' : ''}
                title={taken ? 'Ce spot existe déjà contre ce type d’adversaire' : ''} onClick={() => onOpponent(o.value)}>
                vs {o.label}
              </button>
            );
          })}
        </div>
        {here.length > 0 && (
          <p className="muted small">Déjà créé : {here.map((s) => s.name.split(' · ').at(-1)).join(', ')}</p>
        )}
      </div>
    </div>
  );
}

// Le spot choisi est-il créable (séquence + adversaire non pris) ?
export function canCreate({ format, actions }, opponent, existing, excludeId = 0) {
  if (!format || !opponent) return false;
  const here = existing.filter((s) => s.path_key === pathKey(format, actions) && s.id !== excludeId);
  return !here.some((s) => s.opponent === opponent);
}
