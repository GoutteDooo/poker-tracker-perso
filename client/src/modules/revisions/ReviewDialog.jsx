import { useEffect, useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { api } from '../../api.js';
import { formatLong, formatShort } from '../../dates.js';
import { RATINGS } from './ratings.jsx';

// Fin de révision d'un spot : durée, commentaire, puis note sur 4 boutons (FSRS).
// Si la date calculée est déjà prise par un autre spot, on propose de décaler au prochain jour libre.
export default function ReviewDialog({ spot, onClose, onDone }) {
  const [preview, setPreview] = useState(null);
  const [duration, setDuration] = useState('');
  const [comment, setComment] = useState('');
  const [conflict, setConflict] = useState(null);
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/revisions/spots/${spot.id}/preview`).then(setPreview, (e) => setError(e.message));
  }, [spot.id]);

  const submit = async (rating, dueDate) => {
    setSaving(true);
    try {
      await api.post(`/revisions/spots/${spot.id}/reviews`, { rating, duration_min: duration, comment, due_date: dueDate ?? undefined });
      onDone();
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };

  const choose = (p) => (p.taken.length ? setConflict(p) : submit(p.rating));

  return (
    <Modal title={`Révision : ${spot.name}`} onClose={onClose} width={640}>
      {spot.notes && (
        <details className="memo">
          <summary>À retenir sur ce spot</summary>
          <p className="prewrap">{spot.notes}</p>
        </details>
      )}

      {!conflict ? (
        <>
          <div className="form-grid">
            <label className="field">
              <span>Durée (min)</span>
              <input type="number" min="0" value={duration} onChange={(e) => setDuration(e.target.value)} autoFocus />
            </label>
            <label className="field wide">
              <span>Commentaire (difficultés, choses importantes à retenir)</span>
              <textarea rows={5} value={comment} onChange={(e) => setComment(e.target.value)} />
            </label>
          </div>

          <p className="label">Comment s’est passée la révision ?</p>
          <div className="rating-buttons">
            {(preview ?? []).map((p) => (
              <button key={p.rating} className={`rating-btn ${RATINGS[p.rating].className}`} disabled={saving} onClick={() => choose(p)}>
                <strong>{p.label}</strong>
                <span>dans {p.interval} j</span>
                <small>{formatShort(p.date)}{p.taken.length > 0 && ' · déjà pris'}</small>
              </button>
            ))}
          </div>
        </>
      ) : (
        <div className="conflict">
          <p>
            Le <strong>{formatLong(conflict.date)}</strong> est déjà prévu pour :{' '}
            <strong>{conflict.taken.map((s) => s.name).join(', ')}</strong>.
          </p>
          <p>Décaler la prochaine révision au prochain jour libre, le <strong>{formatLong(conflict.nextFree)}</strong> ?</p>
          <div className="form-actions">
            <button className="btn ghost" onClick={() => setConflict(null)} disabled={saving}>Retour</button>
            <button className="btn" onClick={() => submit(conflict.rating)} disabled={saving}>
              Garder le {formatShort(conflict.date)}
            </button>
            <button className="btn primary" onClick={() => submit(conflict.rating, conflict.nextFree)} disabled={saving}>
              Décaler au {formatShort(conflict.nextFree)}
            </button>
          </div>
        </div>
      )}
      {error && <p className="error">{error}</p>}
    </Modal>
  );
}
