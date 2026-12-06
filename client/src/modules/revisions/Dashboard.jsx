import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../../api.js';
import { formatLong, formatNumeric, formatShort, relative } from '../../dates.js';
import ReviewDialog from './ReviewDialog.jsx';
import NewSpotDialog from './NewSpotDialog.jsx';
import { RatingPill } from './ratings.jsx';

export default function Dashboard() {
  const { data, error, reload } = useApi('/revisions/dashboard');
  const [reviewing, setReviewing] = useState(null);
  const [creating, setCreating] = useState(false);

  if (error) return <p className="error">{error.message}</p>;
  if (!data) return null;
  const [first, ...others] = data.due;

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Aujourd’hui</p>
          <h1 className="capitalize">{formatLong(data.today)}</h1>
        </div>
        <button className="btn" onClick={() => setCreating(true)}>+ Nouveau spot</button>
      </header>

      <section className="card">
        <h2>À réviser {data.due.length > 0 && <span className="count">{data.due.length}</span>}</h2>
        {!first ? (
          <p className="muted">Rien à réviser aujourd’hui.</p>
        ) : (
          <>
            <div className="priority">
              <div>
                <p className="eyebrow">{data.due.length > 1 ? 'Le plus en retard, à faire en priorité' : 'Spot du jour'}</p>
                <Link to={`/spots/${first.id}`} className="priority-name">{first.name}</Link>
                <p className="muted"><DueLabel spot={first} /> · dernière révision : {formatNumeric(first.last_review_date)}</p>
              </div>
              <button className="btn primary big" onClick={() => setReviewing(first)}>J’ai révisé ce spot</button>
            </div>
            {others.length > 0 && (
              <ul className="list">
                {others.map((s) => (
                  <li key={s.id}>
                    <Link to={`/spots/${s.id}`}>{s.name}</Link>
                    <span className="muted"><DueLabel spot={s} /></span>
                    <button className="btn small" onClick={() => setReviewing(s)}>Réviser</button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      <div className="columns">
        <section className="card">
          <h2>Révisé aujourd’hui</h2>
          {data.doneToday.length === 0 ? (
            <p className="muted">Aucune révision pour l’instant.</p>
          ) : (
            <ul className="list">
              {data.doneToday.map((r) => (
                <li key={r.id}>
                  <Link to={`/spots/${r.spot_id}`}>{r.name}</Link>
                  <RatingPill rating={r.rating} />
                  <span className="muted">{r.duration_min ? `${r.duration_min} min` : ''} → {formatShort(r.next_due_date)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card">
          <h2>7 prochains jours</h2>
          {data.upcoming.length === 0 ? (
            <p className="muted">Aucune révision prévue.</p>
          ) : (
            <ul className="list">
              {data.upcoming.map((s) => (
                <li key={s.id}>
                  <span className="date-col capitalize">{formatShort(s.due_date)}</span>
                  <Link to={`/spots/${s.id}`}>{s.name}</Link>
                  <button className="btn small ghost" onClick={() => setReviewing(s)}>Réviser en avance</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {reviewing && <ReviewDialog spot={reviewing} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); reload(); }} />}
      {creating && <NewSpotDialog onClose={() => setCreating(false)} onCreated={() => { setCreating(false); reload(); }} />}
    </div>
  );
}

function DueLabel({ spot }) {
  if (spot.days_late > 0) return <span className="late">en retard de {spot.days_late} j</span>;
  return <span>prévu {relative(spot.due_date)}</span>;
}
