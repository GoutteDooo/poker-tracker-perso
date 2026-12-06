import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../../api.js';
import { formatNumeric, relative, todayDay } from '../../dates.js';
import NewSpotDialog from './NewSpotDialog.jsx';

export default function SpotsPage() {
  const { data, reload } = useApi('/revisions/spots');
  const [creating, setCreating] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const navigate = useNavigate();
  const today = todayDay();
  const spots = (data ?? []).filter((s) => showArchived || !s.archived);

  return (
    <div className="page">
      <header className="page-header">
        <h1>Spots</h1>
        <div className="toolbar">
          <label className="checkbox">
            <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Afficher les archivés
          </label>
          <button className="btn primary" onClick={() => setCreating(true)}>+ Nouveau spot</button>
        </div>
      </header>

      <div className="card table-wrap">
        <table className="table clickable">
          <thead>
            <tr><th>Spot</th><th>Prochaine révision</th><th>Dernière révision</th><th className="num">Révisions</th><th className="num">Temps total</th></tr>
          </thead>
          <tbody>
            {spots.map((s) => (
              <tr key={s.id} onClick={() => navigate(`/spots/${s.id}`)} className={s.archived ? 'archived' : ''}>
                <td><strong>{s.name}</strong>{s.archived ? <span className="pill">archivé</span> : null}</td>
                <td className={!s.archived && s.due_date < today ? 'late' : ''}>
                  {s.archived ? '—' : `${formatNumeric(s.due_date)} (${relative(s.due_date)})`}
                </td>
                <td>{formatNumeric(s.last_review_date)}</td>
                <td className="num">{s.reviews_count}</td>
                <td className="num">{formatMinutes(s.total_minutes)}</td>
              </tr>
            ))}
            {data && spots.length === 0 && (
              <tr><td colSpan={5} className="muted center">Aucun spot. Crée ton premier spot ou importe ton tableau Calc.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {creating && <NewSpotDialog onClose={() => setCreating(false)} onCreated={(s) => navigate(`/spots/${s.id}`)} />}
    </div>
  );
}

export function formatMinutes(min) {
  if (!min) return '—';
  const h = Math.floor(min / 60);
  return h ? `${h} h ${String(min % 60).padStart(2, '0')}` : `${min} min`;
}
