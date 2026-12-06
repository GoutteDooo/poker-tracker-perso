import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import { suggestionsFor } from './shared.js';

export default function NameDialog({ title, depth, initial = '', submitLabel = 'Créer', onClose, onSubmit }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    try {
      await onSubmit(name.trim());
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal title={title} onClose={onClose} width={520}>
      <form className="form" onSubmit={submit}>
        <input value={name} onChange={(e) => setName(e.target.value)} required autoFocus placeholder="Nom de la situation" />
        {depth != null && (
          <div className="suggestions">
            {suggestionsFor(depth).map((s) => (
              <button type="button" key={s} className="node-chip clickable" onClick={() => setName(s)}>{s}</button>
            ))}
          </div>
        )}
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary">{submitLabel}</button>
        </div>
      </form>
    </Modal>
  );
}
