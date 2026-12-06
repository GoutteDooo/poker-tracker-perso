import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { api, useApi } from '../../api.js';
import { formatLong, formatNumeric, relative, todayDay } from '../../dates.js';
import Modal from '../../components/Modal.jsx';
import DayPicker from '../../components/DayPicker.jsx';
import ReviewDialog from './ReviewDialog.jsx';
import TreeSpotDialog from './TreeSpotDialog.jsx';
import { ACTION_CLASS } from './SpotBuilder.jsx';
import { replay } from '../../../../shared/preflop.js';
import { RatingPill } from './ratings.jsx';
import { formatMinutes } from './SpotsPage.jsx';

export default function SpotPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: spot, error, reload } = useApi(`/revisions/spots/${id}`);
  const [notes, setNotes] = useState('');
  const [reviewing, setReviewing] = useState(false);
  const [moving, setMoving] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [treeEditing, setTreeEditing] = useState(false);

  useEffect(() => { if (spot) setNotes(spot.notes); }, [spot]);

  if (error) return <p className="error">{error.message}</p>;
  if (!spot) return null;

  const update = async (body) => {
    try {
      await api.patch(`/revisions/spots/${spot.id}`, body);
      reload();
    } catch (e) {
      alert(e.message);
    }
  };

  const undo = async (review) => {
    if (!confirm('Annuler cette révision ? La date de révision précédente sera restaurée.')) return;
    await api.del(`/revisions/reviews/${review.id}`);
    reload();
  };

  const remove = async () => {
    if (!confirm(`Supprimer définitivement « ${spot.name} » et tout son historique ?`)) return;
    await api.del(`/revisions/spots/${spot.id}`);
    navigate('/spots');
  };

  const late = !spot.archived && spot.due_date < todayDay();

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Spot</p>
          <h1>
            {spot.name}{' '}
            {spot.format
              ? <button className="link small" onClick={() => setTreeEditing(true)}>modifier</button>
              : <button className="link small" onClick={() => setRenaming(true)}>renommer</button>}
          </h1>
          {spot.format && <SpotPath format={spot.format} actions={JSON.parse(spot.actions)} />}
        </div>
        {!spot.archived && <button className="btn primary big" onClick={() => setReviewing(true)}>J’ai révisé ce spot</button>}
      </header>

      {!spot.format && (
        <div className="notice legacy">
          Ce spot a été saisi à la main.{' '}
          <button className="link" onClick={() => setTreeEditing(true)}>Le rattacher à l’arbre</button>{' '}
          pour lui donner un nom standard (son historique est conservé).
        </div>
      )}

      <div className="stats">
        <div className="stat">
          <span className="stat-label">Prochaine révision</span>
          {spot.archived ? <span className="stat-value">Archivé</span> : (
            <>
              <span className={`stat-value capitalize ${late ? 'late' : ''}`}>{formatLong(spot.due_date)}</span>
              <span className="muted">{relative(spot.due_date)} · <button className="link" onClick={() => setMoving(true)}>déplacer</button></span>
            </>
          )}
        </div>
        <div className="stat"><span className="stat-label">Révisions</span><span className="stat-value">{spot.reviews_count}</span></div>
        <div className="stat"><span className="stat-label">Temps total</span><span className="stat-value">{formatMinutes(spot.total_minutes)}</span></div>
        <div className="stat"><span className="stat-label">Dernière révision</span><span className="stat-value">{formatNumeric(spot.last_review_date)}</span></div>
      </div>

      <section className="card">
        <h2>À retenir</h2>
        <textarea
          className="notes"
          rows={Math.max(4, notes.split('\n').length + 1)}
          value={notes}
          placeholder="Ranges clés, règles à ne pas oublier… (enregistré automatiquement)"
          onChange={(e) => setNotes(e.target.value)}
          onBlur={() => notes !== spot.notes && update({ notes })}
        />
      </section>

      <section className="card">
        <h2>Historique</h2>
        {spot.reviews.length === 0 && <p className="muted">Pas encore révisé.</p>}
        <ul className="history">
          {spot.reviews.map((r, i) => (
            <li key={r.id}>
              <div className="history-head">
                <strong className="capitalize">{formatLong(r.review_date)}</strong>
                <RatingPill rating={r.rating} />
                {r.duration_min && <span className="muted">{r.duration_min} min</span>}
                <span className="muted">→ prochaine : {formatNumeric(r.next_due_date)}</span>
                {i === 0 && <button className="link small danger" onClick={() => undo(r)}>annuler</button>}
              </div>
              {r.comment && <p className="prewrap">{r.comment}</p>}
            </li>
          ))}
        </ul>
      </section>

      <footer className="danger-zone">
        <button className="btn ghost" onClick={() => update({ archived: !spot.archived })}>
          {spot.archived ? 'Désarchiver' : 'Archiver (ne plus réviser)'}
        </button>
        <button className="btn ghost danger" onClick={remove}>Supprimer</button>
      </footer>

      {reviewing && <ReviewDialog spot={spot} onClose={() => setReviewing(false)} onDone={() => { setReviewing(false); reload(); }} />}
      {moving && <MoveDialog spot={spot} onClose={() => setMoving(false)} onSave={(due_date) => { setMoving(false); update({ due_date }); }} />}
      {treeEditing && <TreeSpotDialog spot={spot} onClose={() => setTreeEditing(false)} onSaved={() => { setTreeEditing(false); reload(); }} />}
      {renaming && <RenameDialog spot={spot} onClose={() => setRenaming(false)} onSave={(name) => { setRenaming(false); update({ name }); }} />}
    </div>
  );
}

function MoveDialog({ spot, onClose, onSave }) {
  const [date, setDate] = useState(spot.due_date);
  return (
    <Modal title="Déplacer la prochaine révision" onClose={onClose} width={460}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); onSave(date); }}>
        <DayPicker value={date} onChange={setDate} excludeSpotId={spot.id} />
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

function RenameDialog({ spot, onClose, onSave }) {
  const [name, setName] = useState(spot.name);
  return (
    <Modal title="Renommer le spot" onClose={onClose} width={460}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); onSave(name.trim()); }}>
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

function SpotPath({ format, actions }) {
  const { history } = replay(format, actions);
  return (
    <p className="spot-path">
      <span className="seq-chip format">{format}</span>
      {history.map((h, i) => (
        <span key={i} className="seq-step"><span className="sep">›</span><span className={`seq-chip ${ACTION_CLASS[h.action]}`}>{h.pos} {h.label}</span></span>
      ))}
    </p>
  );
}
