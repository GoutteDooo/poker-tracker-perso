import { useState } from 'react';
import ActivitySelect from './ActivitySelect.jsx';
import { FEELINGS, formatHours, KINDS, minutesBetween } from './shared.js';

export default function SessionForm({ initial, activities, onActivityCreated, onSubmit, onCancel, onDelete }) {
  const [v, setV] = useState(() => ({
    kind: 'jeu', date: '', start_time: '', end_time: '', duration_min: '', activity_id: null,
    tables_count: '', stake: '', feeling: '', comment: '',
    ...Object.fromEntries(Object.entries(initial).map(([k, val]) => [k, val ?? (k === 'activity_id' ? null : '')])),
  }));
  const [error, setError] = useState(null);
  const [saving, setSaving] = useState(false);
  const set = (name) => (e) => setV((s) => ({ ...s, [name]: e?.target ? e.target.value : e }));

  const computed = minutesBetween(v.start_time, v.end_time);
  const isPlay = v.kind === 'jeu';

  const submit = async (e) => {
    e.preventDefault();
    if (computed == null && !v.duration_min) return setError('Indique une heure de début et de fin, ou une durée.');
    if (!isPlay && !v.activity_id) return setError('Choisis une activité.');
    setSaving(true);
    setError(null);
    const body = {
      kind: v.kind, date: v.date, start_time: v.start_time, end_time: v.end_time,
      duration_min: computed ?? v.duration_min, comment: v.comment,
      ...(isPlay
        ? { tables_count: v.tables_count, stake: v.stake, feeling: v.feeling, activity_id: null }
        : { activity_id: v.activity_id, tables_count: null, stake: '', feeling: null }),
    };
    try {
      await onSubmit(body);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  };

  return (
    <form className="form" onSubmit={submit}>
      <div className="segmented kind-picker">
        {KINDS.map((k) => (
          <button type="button" key={k.value} className={v.kind === k.value ? `active kind-${k.value}` : ''} onClick={() => set('kind')(k.value)}>
            {k.label}
          </button>
        ))}
      </div>
      <div className="form-grid three">
        <label className="field"><span>Date *</span><input type="date" required value={v.date} onChange={set('date')} /></label>
        <label className="field"><span>Début</span><input type="time" value={v.start_time} onChange={set('start_time')} /></label>
        <label className="field"><span>Fin</span><input type="time" value={v.end_time} onChange={set('end_time')} /></label>
      </div>
      <p className="duration-line">
        Durée :{' '}
        {computed != null ? (
          <strong>{formatHours(computed)}</strong>
        ) : (
          <span className="inline-duration">
            <input type="number" min="0" value={v.duration_min} onChange={set('duration_min')} /> min
            <span className="muted small"> (ou renseigne début et fin)</span>
          </span>
        )}
      </p>

      {isPlay ? (
        <div className="form-grid three">
          <label className="field"><span>Nombre de tables</span><input type="number" min="1" value={v.tables_count} onChange={set('tables_count')} /></label>
          <label className="field"><span>Limite</span><input value={v.stake} placeholder="ex. Spin 5 €" onChange={set('stake')} /></label>
          <label className="field">
            <span>Feeling</span>
            <select value={v.feeling} onChange={set('feeling')}>
              <option value="">—</option>
              {FEELINGS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
            </select>
          </label>
        </div>
      ) : (
        <label className="field">
          <span>Activité *</span>
          <ActivitySelect activities={activities} value={v.activity_id} onChange={set('activity_id')} onCreated={onActivityCreated} />
        </label>
      )}

      <label className="field"><span>Commentaire</span><textarea rows={4} value={v.comment} onChange={set('comment')} /></label>
      {error && <p className="error">{error}</p>}
      <div className="form-actions">
        {onDelete && <button type="button" className="btn ghost danger push-left" onClick={onDelete}>Supprimer</button>}
        <button type="button" className="btn ghost" onClick={onCancel}>Annuler</button>
        <button className="btn primary" disabled={saving}>Enregistrer</button>
      </div>
    </form>
  );
}
