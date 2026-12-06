import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../../api.js';
import Modal from '../../components/Modal.jsx';
import EntityForm from '../../components/EntityForm.jsx';
import { useCrud } from '../../useCrud.js';
import { formatNumeric, todayDay } from '../../dates.js';

export const HAND_FIELDS = [
  { name: 'hand_id', label: 'ID de la main', required: true },
  { name: 'date', label: 'Date', type: 'date' },
  { name: 'comment_ingame', label: 'Commentaire ingame (ma réflexion au moment de jouer)', type: 'textarea' },
  { name: 'analyzed', label: 'Analysée à froid', type: 'checkbox' },
  { name: 'analyzer', label: 'Analyseur', placeholder: 'Moi, ou le joueur qui l’a analysée' },
  { name: 'theme', label: 'Thème', placeholder: 'ex. 3bet pot OOP, river bluff…' },
  { name: 'conclusion', label: 'Conclusion', type: 'textarea' },
];

const FILTERS = [
  { value: 'all', label: 'Toutes', test: () => true },
  { value: 'todo', label: 'À analyser', test: (h) => !h.analyzed },
  { value: 'done', label: 'Analysées', test: (h) => h.analyzed },
];

export default function HandsPage() {
  const hands = useCrud('hands');
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('all');

  const save = async (values) => {
    if (editing.id) await hands.update(editing.id, values);
    else await hands.create(values);
    setEditing(null);
  };

  const visible = hands.items.filter(FILTERS.find((f) => f.value === filter).test);
  const todo = hands.items.filter((h) => !h.analyzed).length;

  return (
    <div className="page wide">
      <header className="page-header">
        <h1>Hand histories {todo > 0 && <span className="count">{todo} à analyser</span>}</h1>
        <div className="toolbar">
          <div className="segmented">
            {FILTERS.map((f) => (
              <button key={f.value} className={filter === f.value ? 'active' : ''} onClick={() => setFilter(f.value)}>{f.label}</button>
            ))}
          </div>
          <button className="btn primary" onClick={() => setEditing({ date: todayDay() })}>+ Nouvelle main</button>
        </div>
      </header>

      <div className="card table-wrap">
        <table className="table clickable hands">
          <thead>
            <tr><th>ID main</th><th>Date</th><th>Commentaire ingame</th><th className="center">Analysée ?</th><th>Analyseur</th><th>Thème</th><th>Conclusion</th></tr>
          </thead>
          <tbody>
            {visible.map((h) => (
              <tr key={h.id} className={h.analyzed ? 'analyzed' : ''} onClick={() => setEditing(h)}>
                <td><code>{h.hand_id}</code></td>
                <td>{formatNumeric(h.date)}</td>
                <td className="prewrap clamp">{h.comment_ingame}</td>
                <td className="center" onClick={(e) => e.stopPropagation()}>
                  <input type="checkbox" checked={!!h.analyzed} onChange={(e) => hands.update(h.id, { analyzed: e.target.checked })} aria-label="Analysée" />
                </td>
                <td>{h.analyzer}</td>
                <td>{h.theme}</td>
                <td className="prewrap clamp">{h.conclusion}</td>
              </tr>
            ))}
            {hands.loaded && visible.length === 0 && <tr><td colSpan={7} className="muted center">Aucune main.</td></tr>}
          </tbody>
        </table>
      </div>

      {editing && (
        <Modal title={editing.id ? `Main ${editing.hand_id}` : 'Nouvelle main'} onClose={() => setEditing(null)} width={680}>
          {editing.id && <LinkedNodes handId={editing.id} />}
          <EntityForm fields={HAND_FIELDS} initial={editing} onSubmit={save} onCancel={() => setEditing(null)} />
          {editing.id && (
            <button className="link danger small" onClick={async () => { if (confirm('Supprimer cette main ?')) { await hands.remove(editing.id); setEditing(null); } }}>
              Supprimer la main
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}

function LinkedNodes({ handId }) {
  const { data } = useApi(`/library/hands/${handId}/nodes`);
  if (!data?.length) return null;
  return (
    <div className="notice linked-nodes">
      Exemple dans la bibliothèque :
      <ul>
        {data.map((n) => <li key={n.id}><Link to={`/bibliotheque/${n.id}`}>{n.path.join(' › ')}</Link></li>)}
      </ul>
    </div>
  );
}
