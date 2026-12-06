import { useState } from 'react';
import Modal from '../../components/Modal.jsx';
import EntityForm from '../../components/EntityForm.jsx';
import { useCrud } from '../../useCrud.js';
import { formatNumeric, relative } from '../../dates.js';

const KINDS = [
  { value: 'volume', label: 'Volume', unit: 'mains' },
  { value: 'winrate_ev', label: 'Winrate (EV)', unit: 'bb/100' },
  { value: 'autre', label: 'Autre', unit: '' },
];
const STATUSES = [
  { value: 'en_cours', label: 'En cours' },
  { value: 'atteint', label: 'Atteint' },
  { value: 'abandonne', label: 'Abandonné' },
];

const FIELDS = [
  { name: 'title', label: 'Objectif', required: true, wide: true, placeholder: 'ex. 50 000 mains en novembre' },
  { name: 'kind', label: 'Type', type: 'select', options: KINDS },
  { name: 'unit', label: 'Unité', placeholder: 'mains, bb/100…' },
  { name: 'target', label: 'Cible', type: 'number' },
  { name: 'current', label: 'Valeur actuelle', type: 'number' },
  { name: 'start_date', label: 'Début', type: 'date' },
  { name: 'end_date', label: 'Échéance', type: 'date' },
  { name: 'status', label: 'Statut', type: 'select', options: STATUSES },
  { name: 'notes', label: 'Notes', type: 'textarea' },
];

export default function GoalsPage() {
  const goals = useCrud('goals');
  const [editing, setEditing] = useState(null); // {} = nouveau

  const save = async (values) => {
    const body = { ...values, unit: values.unit || KINDS.find((k) => k.value === values.kind)?.unit };
    if (editing.id) await goals.update(editing.id, body);
    else await goals.create(body);
    setEditing(null);
  };

  return (
    <div className="page">
      <header className="page-header">
        <h1>Objectifs</h1>
        <button className="btn primary" onClick={() => setEditing({ kind: 'volume', status: 'en_cours' })}>+ Nouvel objectif</button>
      </header>

      {goals.loaded && goals.items.length === 0 && <p className="muted">Aucun objectif pour l’instant.</p>}
      <div className="goal-grid">
        {goals.items.map((g) => <GoalCard key={g.id} goal={g} onEdit={() => setEditing(g)} onUpdate={(v) => goals.update(g.id, v)} />)}
      </div>

      {editing && (
        <Modal title={editing.id ? 'Modifier l’objectif' : 'Nouvel objectif'} onClose={() => setEditing(null)}>
          <EntityForm fields={FIELDS} initial={editing} onSubmit={save} onCancel={() => setEditing(null)} />
          {editing.id && (
            <button className="link danger small" onClick={async () => { if (confirm('Supprimer cet objectif ?')) { await goals.remove(editing.id); setEditing(null); } }}>
              Supprimer l’objectif
            </button>
          )}
        </Modal>
      )}
    </div>
  );
}

function GoalCard({ goal, onEdit, onUpdate }) {
  const [current, setCurrent] = useState(goal.current ?? '');
  const ratio = goal.target ? Math.max(0, Math.min(1, (goal.current ?? 0) / goal.target)) : 0;
  const kind = KINDS.find((k) => k.value === goal.kind)?.label ?? goal.kind;
  const status = STATUSES.find((s) => s.value === goal.status);

  return (
    <article className={`card goal status-${goal.status}`}>
      <header className="goal-head">
        <span className="pill">{kind}</span>
        <span className={`pill status-${goal.status}`}>{status?.label}</span>
        <button className="link small" onClick={onEdit}>modifier</button>
      </header>
      <h3>{goal.title}</h3>
      {goal.target != null && (
        <>
          <div className="progress"><div style={{ width: `${ratio * 100}%` }} /></div>
          <p className="goal-values">
            <input
              type="number"
              className="inline-number"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              onBlur={() => String(current) !== String(goal.current ?? '') && onUpdate({ current })}
              aria-label="Valeur actuelle"
            />
            <span> / {goal.target} {goal.unit}</span>
            <span className="muted"> · {Math.round(ratio * 100)} %</span>
          </p>
        </>
      )}
      {(goal.start_date || goal.end_date) && (
        <p className="muted small">
          {goal.start_date && `Du ${formatNumeric(goal.start_date)} `}
          {goal.end_date && `au ${formatNumeric(goal.end_date)} (${relative(goal.end_date)})`}
        </p>
      )}
      {goal.notes && <p className="prewrap small">{goal.notes}</p>}
    </article>
  );
}
