import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../../api.js';
import { addDays, formatLong, formatMonth, parseDay, startOfWeek, toDay, todayDay } from '../../dates.js';
import { RATINGS, RatingPill } from './ratings.jsx';
import ReviewDialog from './ReviewDialog.jsx';

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

export default function Agenda() {
  const [params, setParams] = useSearchParams();
  const view = params.get('vue') === 'semaine' ? 'semaine' : 'mois';
  const cursor = params.get('date') ?? todayDay();
  const go = (next) => setParams({ vue: next.view ?? view, date: next.date ?? cursor }, { replace: true });

  const range = view === 'mois' ? monthRange(cursor) : { from: startOfWeek(cursor), to: addDays(startOfWeek(cursor), 6) };
  const { data, reload } = useApi(`/revisions/agenda?from=${range.from}&to=${range.to}`);
  const [reviewing, setReviewing] = useState(null);

  const step = (dir) => {
    if (view === 'semaine') return go({ date: addDays(cursor, 7 * dir) });
    const d = parseDay(cursor);
    go({ date: toDay(new Date(d.getFullYear(), d.getMonth() + dir, 1)) });
  };

  const byDay = groupByDay(data);

  return (
    <div className="page">
      <header className="page-header">
        <h1 className="capitalize">
          {view === 'mois' ? formatMonth(cursor) : `Semaine du ${formatLong(range.from)}`}
        </h1>
        <div className="toolbar">
          <div className="segmented">
            <button className={view === 'mois' ? 'active' : ''} onClick={() => go({ view: 'mois' })}>Mois</button>
            <button className={view === 'semaine' ? 'active' : ''} onClick={() => go({ view: 'semaine' })}>Semaine</button>
          </div>
          <button className="btn" onClick={() => step(-1)} aria-label="Précédent">‹</button>
          <button className="btn" onClick={() => go({ date: todayDay() })}>Aujourd’hui</button>
          <button className="btn" onClick={() => step(1)} aria-label="Suivant">›</button>
        </div>
      </header>

      {view === 'mois' ? (
        <MonthGrid range={range} cursor={cursor} byDay={byDay} today={data?.today ?? todayDay()} onPickWeek={(d) => go({ view: 'semaine', date: d })} />
      ) : (
        <WeekList from={range.from} byDay={byDay} today={data?.today ?? todayDay()} onReview={setReviewing} />
      )}

      <p className="legend">
        <span className="chip planned">prévu</span>
        <span className="chip late">en retard</span>
        <span className="chip done r-good">révisé (couleur = note)</span>
      </p>

      {reviewing && <ReviewDialog spot={reviewing} onClose={() => setReviewing(null)} onDone={() => { setReviewing(null); reload(); }} />}
    </div>
  );
}

function MonthGrid({ range, cursor, byDay, today, onPickWeek }) {
  const month = parseDay(cursor).getMonth();
  const days = [];
  for (let d = range.from; d <= range.to; d = addDays(d, 1)) days.push(d);

  return (
    <div className="month">
      {WEEKDAYS.map((w) => <div key={w} className="month-head">{w}</div>)}
      {days.map((d) => {
        const { planned = [], done = [] } = byDay[d] ?? {};
        const classes = ['month-cell', parseDay(d).getMonth() !== month && 'other', d === today && 'today'].filter(Boolean).join(' ');
        return (
          <div key={d} className={classes}>
            <button className="month-day" onClick={() => onPickWeek(d)} title="Voir la semaine">{parseDay(d).getDate()}</button>
            {done.map((r) => (
              <Link key={`r${r.id}`} to={`/spots/${r.spot_id}`} className={`chip done ${RATINGS[r.rating].className}`} title={`${r.name} · ${RATINGS[r.rating].label}`}>
                ✓ {r.name}
              </Link>
            ))}
            {planned.map((s) => (
              <Link key={`p${s.spot_id}`} to={`/spots/${s.spot_id}`} className={`chip ${d < today ? 'late' : 'planned'}`} title={s.name}>
                {s.name}
              </Link>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function WeekList({ from, byDay, today, onReview }) {
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  return (
    <div className="week">
      {days.map((d) => {
        const { planned = [], done = [] } = byDay[d] ?? {};
        return (
          <section key={d} className={`week-day card ${d === today ? 'today' : ''}`}>
            <h3 className="capitalize">{formatLong(d)}{d === today && <span className="pill">aujourd’hui</span>}</h3>
            {!planned.length && !done.length && <p className="muted">—</p>}
            <ul className="list">
              {done.map((r) => (
                <li key={`r${r.id}`} className="week-item">
                  <div className="week-line">
                    <Link to={`/spots/${r.spot_id}`}>{r.name}</Link>
                    <RatingPill rating={r.rating} />
                    {r.duration_min && <span className="muted">{r.duration_min} min</span>}
                  </div>
                  {r.comment && <p className="prewrap muted small">{r.comment}</p>}
                </li>
              ))}
              {planned.map((s) => (
                <li key={`p${s.spot_id}`} className="week-item">
                  <div className="week-line">
                    <Link to={`/spots/${s.spot_id}`}>{s.name}</Link>
                    <span className={`chip ${d < today ? 'late' : 'planned'}`}>{d < today ? 'en retard' : 'prévu'}</span>
                    {d <= today && (
                      <button className="btn small" onClick={() => onReview({ id: s.spot_id, name: s.name })}>Réviser</button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function monthRange(cursor) {
  const d = parseDay(cursor);
  const first = toDay(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  return { from: startOfWeek(first), to: addDays(startOfWeek(last), 6) };
}

function groupByDay(data) {
  const out = {};
  if (!data) return out;
  for (const p of data.planned) (out[p.date] ??= { planned: [], done: [] }).planned.push(p);
  for (const r of data.done) (out[r.date] ??= { planned: [], done: [] }).done.push(r);
  return out;
}
