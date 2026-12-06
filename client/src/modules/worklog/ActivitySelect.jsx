import { useState } from 'react';
import { api } from '../../api.js';

const NEW = '__new';

// Liste déroulante des activités hors table, avec en dernier choix « Créer une nouvelle activité… ».
export default function ActivitySelect({ activities, value, onChange, onCreated }) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState(null);

  const create = async () => {
    if (!name.trim()) return;
    try {
      const activity = await api.post('/worklog/activities', { name });
      await onCreated?.();
      onChange(activity.id);
      setCreating(false);
      setName('');
      setError(null);
    } catch (e) {
      setError(e.message);
    }
  };

  if (creating) {
    return (
      <div className="activity-create">
        <input
          autoFocus
          value={name}
          placeholder="Nom de la nouvelle activité"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); create(); }
            if (e.key === 'Escape') { e.stopPropagation(); setCreating(false); }
          }}
        />
        <button type="button" className="btn primary" onClick={create}>Ajouter</button>
        <button type="button" className="btn ghost" onClick={() => setCreating(false)}>Annuler</button>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  return (
    <select
      value={value ?? ''}
      onChange={(e) => (e.target.value === NEW ? setCreating(true) : onChange(e.target.value ? Number(e.target.value) : null))}
    >
      <option value="">— Choisir une activité —</option>
      {activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
      <option value={NEW}>+ Créer une nouvelle activité…</option>
    </select>
  );
}
