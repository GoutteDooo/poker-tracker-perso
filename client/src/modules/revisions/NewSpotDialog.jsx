import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import DayPicker from '../../components/DayPicker.jsx';
import { api, useApi } from '../../api.js';
import { todayDay } from '../../dates.js';
import SpotBuilder, { canCreate } from './SpotBuilder.jsx';

export default function NewSpotDialog({ onClose, onCreated }) {
  const { data: spots } = useApi('/revisions/spots');
  const [path, setPath] = useState({ format: null, actions: [] });
  const [opponent, setOpponent] = useState(null);
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(todayDay());
  const [error, setError] = useState(null);

  const ready = canCreate(path, opponent, spots ?? []);

  const changePath = (p) => { setPath(p); setOpponent(null); setError(null); };

  const submit = async (e) => {
    e.preventDefault();
    try {
      onCreated(await api.post('/revisions/spots', { ...path, opponent, notes, due_date: date }));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal title="Nouveau spot" onClose={onClose} width={720}>
      <form className="form" onSubmit={submit}>
        <SpotBuilder value={path} onChange={changePath} opponent={opponent} onOpponent={setOpponent} existing={spots ?? []} />
        {path.format && (
          <div className="form-grid">
            <label className="field">
              <span>Première étude prévue le</span>
              <DayPicker value={date} onChange={setDate} />
            </label>
            <label className="field">
              <span>À retenir (optionnel)</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary" disabled={!ready}>Créer le spot</button>
        </div>
      </form>
    </Modal>
  );
}
