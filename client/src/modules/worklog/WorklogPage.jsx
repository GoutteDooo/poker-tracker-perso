import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, useApi } from '../../api.js';
import { useCrud } from '../../useCrud.js';
import Modal from '../../components/Modal.jsx';
import { addDays, formatLong, formatMonth, formatNumeric, formatShort, parseDay, startOfWeek, toDay, todayDay } from '../../dates.js';
import SessionForm from './SessionForm.jsx';
import WeeklyChart from './WeeklyChart.jsx';
import { TimerControl } from './timer.jsx';
import { FEELINGS, formatHours, kindLabel } from './shared.js';

const TABS = [
  { value: 'apercu', label: 'Aperçu' },
  { value: 'calendrier', label: 'Calendrier' },
  { value: 'sessions', label: 'Sessions' },
];

export default function WorklogPage() {
  const [params, setParams] = useSearchParams();
  const tab = params.get('onglet') ?? 'apercu';
  const setParam = (changes) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) (v == null ? next.delete(k) : next.set(k, v));
    setParams(next, { replace: true });
  };

  const sessions = useCrud('sessions');
  const { data: activities, reload: reloadActivities } = useApi('/worklog/activities');
  const summary = useApi('/worklog/summary');
  const [editing, setEditing] = useState(null);
  const [version, setVersion] = useState(0); // force le rechargement du calendrier

  const refresh = () => { sessions.reload(); summary.reload(); setVersion((v) => v + 1); };

  // Ouverture d'une session depuis l'URL (après l'arrêt du chrono).
  const sessionParam = params.get('session');
  useEffect(() => {
    if (!sessionParam || !sessions.loaded) return;
    const s = sessions.items.find((x) => String(x.id) === sessionParam);
    if (s) setEditing(s);
    else sessions.reload();
    summary.reload();
    setVersion((v) => v + 1);
  }, [sessionParam, sessions.loaded, sessions.items]);

  const closeEditor = () => { setEditing(null); if (sessionParam) setParam({ session: null }); };

  const save = async (body) => {
    if (editing.id) await api.patch(`/sessions/${editing.id}`, body);
    else await api.post('/sessions', body);
    closeEditor();
    refresh();
  };

  const remove = async () => {
    if (!confirm('Supprimer cette session ?')) return;
    await api.del(`/sessions/${editing.id}`);
    closeEditor();
    refresh();
  };

  const activityName = (id) => activities?.find((a) => a.id === id)?.name ?? '—';

  return (
    <div className="page">
      <header className="page-header">
        <div>
          <p className="eyebrow">Suivi</p>
          <h1>Journal de travail</h1>
        </div>
        <div className="toolbar">
          <TimerControl />
          <button className="btn primary" onClick={() => setEditing({ kind: 'jeu', date: todayDay() })}>+ Session de jeu</button>
          <button className="btn primary alt" onClick={() => setEditing({ kind: 'hors_table', date: todayDay() })}>+ Session hors table</button>
        </div>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.value} className={tab === t.value ? 'active' : ''} onClick={() => setParam({ onglet: t.value })}>{t.label}</button>
        ))}
      </nav>

      {tab === 'apercu' && summary.data && <Overview data={summary.data} onTargetsSaved={summary.reload} />}
      {tab === 'calendrier' && (
        <WorkCalendar
          key={version}
          cursor={params.get('date') ?? todayDay()}
          onCursor={(date) => setParam({ date })}
          targets={summary.data?.targets ?? {}}
          sessions={sessions.items}
          activityName={activityName}
          onOpen={setEditing}
        />
      )}
      {tab === 'sessions' && <SessionsTable sessions={sessions.items} loaded={sessions.loaded} activityName={activityName} onOpen={setEditing} />}

      {editing && (
        <Modal
          title={editing.id ? `Session ${editing.kind === 'jeu' ? 'de jeu' : 'hors table'} n°${editing.session_no} du ${formatNumeric(editing.date)}` : 'Nouvelle session'}
          onClose={closeEditor}
          width={620}
        >
          <SessionForm
            key={editing.id ?? 'new'}
            initial={editing}
            activities={activities ?? []}
            onActivityCreated={reloadActivities}
            onSubmit={save}
            onCancel={closeEditor}
            onDelete={editing.id ? remove : null}
          />
        </Modal>
      )}
    </div>
  );
}

/* ---------- Aperçu : objectifs, historique, répartition ---------- */

function Overview({ data, onTargetsSaved }) {
  const [editingTargets, setEditingTargets] = useState(false);
  const { targets, week, month, history, activities } = data;
  const maxActivity = Math.max(1, ...activities.map((a) => a.minutes));

  return (
    <>
      <div className="columns">
        <PeriodCard
          title="Cette semaine"
          subtitle={`du ${formatShort(week.from)} au ${formatShort(week.to)}`}
          totals={week}
          targetPlay={targets.week_jeu}
          targetOff={targets.week_hors_table}
        />
        <PeriodCard
          title={capitalize(formatMonth(month.from))}
          subtitle="mois en cours"
          totals={month}
          targetPlay={targets.month_jeu}
          targetOff={targets.month_hors_table}
        />
      </div>
      <p className="targets-link">
        <button className="link small" onClick={() => setEditingTargets(true)}>Modifier mes objectifs d’heures</button>
      </p>

      <div className="columns">
        <section className="card"><WeeklyChart title="Jeu" kind="jeu" history={history} field="jeu" target={targets.week_jeu} /></section>
        <section className="card"><WeeklyChart title="Hors table" kind="hors_table" history={history} field="hors_table" target={targets.week_hors_table} /></section>
      </div>

      <section className="card">
        <h2>Temps hors table ce mois-ci, par activité</h2>
        {activities.length === 0 ? (
          <p className="muted">Aucun travail hors table ce mois-ci.</p>
        ) : (
          <ul className="hbars">
            {activities.map((a) => (
              <li key={a.name}>
                <span className="hbar-label">{a.name}</span>
                <span className="hbar-track"><span className="hbar kind-hors_table" style={{ width: `${(a.minutes / maxActivity) * 100}%` }} /></span>
                <span className="hbar-value">{formatHours(a.minutes)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editingTargets && (
        <TargetsDialog targets={targets} onClose={() => setEditingTargets(false)} onSaved={() => { setEditingTargets(false); onTargetsSaved(); }} />
      )}
    </>
  );
}

function PeriodCard({ title, subtitle, totals, targetPlay, targetOff }) {
  return (
    <section className="card period">
      <h2>{title} <span className="muted small">{subtitle}</span></h2>
      <Progress label="Jeu" kind="jeu" minutes={totals.jeu} target={targetPlay} />
      <Progress
        label="Hors table"
        kind="hors_table"
        minutes={totals.hors_table}
        target={targetOff}
        note={totals.revisions ? `dont ${formatHours(totals.revisions)} de révisions de spots` : null}
      />
      <p className="period-total">Total : <strong>{formatHours(totals.jeu + totals.hors_table)}</strong></p>
    </section>
  );
}

function Progress({ label, kind, minutes, target, note }) {
  const targetMin = target ? target * 60 : null;
  const ratio = targetMin ? Math.min(1, minutes / targetMin) : 0;
  const reached = targetMin && minutes >= targetMin;
  return (
    <div className="progress-row">
      <div className="progress-head">
        <span className="legend-dot-label"><span className={`legend-dot kind-${kind}`} />{label}</span>
        <span>
          <strong>{formatHours(minutes)}</strong>
          {targetMin ? <span className="muted"> / {formatHours(targetMin)}</span> : null}
        </span>
      </div>
      {targetMin ? <div className="progress"><div className={`kind-${kind}`} style={{ width: `${ratio * 100}%` }} /></div> : null}
      <p className="muted small progress-note">
        {targetMin ? (reached ? '✓ Objectif atteint' : `Reste ${formatHours(targetMin - minutes)}`) : 'Pas d’objectif défini'}
        {note && ` · ${note}`}
      </p>
    </div>
  );
}

function TargetsDialog({ targets, onClose, onSaved }) {
  const [v, setV] = useState(() => Object.fromEntries(Object.entries(targets).map(([k, x]) => [k, x ?? ''])));
  const set = (k) => (e) => setV((s) => ({ ...s, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    await api.put('/worklog/targets', v);
    onSaved();
  };
  const input = (k) => <input type="number" min="0" step="0.5" value={v[k]} onChange={set(k)} placeholder="—" />;
  return (
    <Modal title="Objectifs d’heures" onClose={onClose} width={480}>
      <form className="form" onSubmit={submit}>
        <table className="targets-table">
          <thead><tr><th /><th>Par semaine</th><th>Par mois</th></tr></thead>
          <tbody>
            <tr><th><span className="legend-dot kind-jeu" />Jeu (h)</th><td>{input('week_jeu')}</td><td>{input('month_jeu')}</td></tr>
            <tr><th><span className="legend-dot kind-hors_table" />Hors table (h)</th><td>{input('week_hors_table')}</td><td>{input('month_hors_table')}</td></tr>
          </tbody>
        </table>
        <p className="muted small">Laisse vide pour ne pas fixer d’objectif. Le temps de révision des spots compte dans le hors table.</p>
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}

/* ---------- Calendrier : heures faites ---------- */

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function WorkCalendar({ cursor, onCursor, targets, sessions, activityName, onOpen }) {
  const d = parseDay(cursor);
  const first = toDay(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = toDay(new Date(d.getFullYear(), d.getMonth() + 1, 0));
  const from = startOfWeek(first);
  const to = addDays(startOfWeek(last), 6);
  const { data } = useApi(`/worklog/calendar?from=${from}&to=${to}`);
  const [selected, setSelected] = useState(null);
  const today = data?.today ?? todayDay();
  const days = data?.days ?? {};
  const get = (day) => {
    const x = days[day] ?? { jeu: 0, hors_table: 0, revisions: 0 };
    return { jeu: x.jeu, off: x.hors_table + x.revisions };
  };

  const weeks = [];
  for (let w = from; w <= to; w = addDays(w, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(w, i)));
  const inMonth = (day) => day >= first && day <= last;
  const monthTotal = Object.entries(days).filter(([day]) => inMonth(day)).reduce((t, [day]) => {
    const x = get(day);
    return { jeu: t.jeu + x.jeu, off: t.off + x.off };
  }, { jeu: 0, off: 0 });

  const step = (dir) => onCursor(toDay(new Date(d.getFullYear(), d.getMonth() + dir, 1)));

  return (
    <>
      <div className="calendar-head">
        <h2 className="capitalize">{formatMonth(cursor)}</h2>
        <div className="month-totals">
          <span><span className="legend-dot kind-jeu" />Jeu <strong>{formatHours(monthTotal.jeu)}</strong>{targets.month_jeu ? <span className="muted"> / {targets.month_jeu} h</span> : null}</span>
          <span><span className="legend-dot kind-hors_table" />Hors table <strong>{formatHours(monthTotal.off)}</strong>{targets.month_hors_table ? <span className="muted"> / {targets.month_hors_table} h</span> : null}</span>
        </div>
        <div className="toolbar">
          <button className="btn" onClick={() => step(-1)} aria-label="Mois précédent">‹</button>
          <button className="btn" onClick={() => onCursor(todayDay())}>Aujourd’hui</button>
          <button className="btn" onClick={() => step(1)} aria-label="Mois suivant">›</button>
        </div>
      </div>

      <div className="month work-month">
        {WEEKDAYS.map((w) => <div key={w} className="month-head">{w}</div>)}
        <div className="month-head">Semaine</div>
        {weeks.map((week) => {
          const wt = week.reduce((t, day) => ({ jeu: t.jeu + get(day).jeu, off: t.off + get(day).off }), { jeu: 0, off: 0 });
          return [
            ...week.map((day) => {
              const x = get(day);
              const classes = ['month-cell', 'work-cell', !inMonth(day) && 'other', day === today && 'today', selected === day && 'selected'].filter(Boolean).join(' ');
              return (
                <button key={day} className={classes} onClick={() => setSelected(selected === day ? null : day)}>
                  <span className="month-day">{parseDay(day).getDate()}</span>
                  {x.jeu + x.off > 0 && (
                    <span className="work-hours">
                      <strong>{formatHours(x.jeu + x.off)}</strong>
                      {x.jeu > 0 && <span className="work-line"><span className="legend-dot kind-jeu" />{formatHours(x.jeu)}</span>}
                      {x.off > 0 && <span className="work-line"><span className="legend-dot kind-hors_table" />{formatHours(x.off)}</span>}
                    </span>
                  )}
                </button>
              );
            }),
            <div key={`w${week[0]}`} className="month-cell week-total">
              <WeekTotal label="Jeu" kind="jeu" minutes={wt.jeu} target={targets.week_jeu} />
              <WeekTotal label="HT" kind="hors_table" minutes={wt.off} target={targets.week_hors_table} />
            </div>,
          ];
        })}
      </div>
      <p className="legend">
        <span><span className="legend-dot kind-jeu" />Jeu</span>
        <span><span className="legend-dot kind-hors_table" />Hors table (révisions de spots comprises)</span>
        <span>Clique sur un jour pour voir ses sessions.</span>
      </p>

      {selected && <DayDetail day={selected} sessions={sessions} revisions={days[selected]?.revisions ?? 0} activityName={activityName} onOpen={onOpen} />}
    </>
  );
}

function WeekTotal({ label, kind, minutes, target }) {
  const reached = target && minutes >= target * 60;
  return (
    <span className={`week-total-line ${reached ? 'reached' : ''}`}>
      <span className={`legend-dot kind-${kind}`} />
      <span>{label}</span>
      <strong>{formatHours(minutes)}</strong>
      {target ? <span className="muted">/{target} h{reached ? ' ✓' : ''}</span> : null}
    </span>
  );
}

function DayDetail({ day, sessions, revisions, activityName, onOpen }) {
  const list = sessions.filter((s) => s.date === day).sort((a, b) => (a.start_time ?? '').localeCompare(b.start_time ?? ''));
  return (
    <section className="card">
      <h2 className="capitalize">{formatLong(day)}</h2>
      {list.length === 0 && !revisions && <p className="muted">Rien d’enregistré ce jour-là.</p>}
      <ul className="list">
        {list.map((s) => (
          <li key={s.id} className="clickable-row" onClick={() => onOpen(s)}>
            <span className={`pill kind-${s.kind}`}>{kindLabel(s.kind)} n°{s.session_no}</span>
            <span className="muted">{s.start_time && s.end_time ? `${s.start_time} → ${s.end_time}` : ''}</span>
            <strong>{formatHours(s.duration_min)}</strong>
            <span className="grow">{s.kind === 'jeu' ? [s.stake, s.tables_count && `${s.tables_count} tables`].filter(Boolean).join(' · ') : activityName(s.activity_id)}</span>
          </li>
        ))}
        {revisions > 0 && (
          <li>
            <span className="pill kind-hors_table">Révisions de spots</span>
            <strong>{formatHours(revisions)}</strong>
            <span className="muted grow">compté automatiquement</span>
          </li>
        )}
      </ul>
    </section>
  );
}

/* ---------- Liste des sessions ---------- */

const FILTERS = [
  { value: 'all', label: 'Toutes' },
  { value: 'jeu', label: 'Jeu' },
  { value: 'hors_table', label: 'Hors table' },
];

function SessionsTable({ sessions, loaded, activityName, onOpen }) {
  const [filter, setFilter] = useState('all');
  const visible = sessions.filter((s) => filter === 'all' || s.kind === filter);
  return (
    <>
      <div className="segmented self-start">
        {FILTERS.map((f) => <button key={f.value} className={filter === f.value ? 'active' : ''} onClick={() => setFilter(f.value)}>{f.label}</button>)}
      </div>
      <div className="card table-wrap">
        <table className="table clickable">
          <thead>
            <tr><th>Date</th><th>Type</th><th>Horaires</th><th className="num">Durée</th><th>Détail</th><th>Feeling</th><th>Commentaire</th></tr>
          </thead>
          <tbody>
            {visible.map((s) => (
              <tr key={s.id} onClick={() => onOpen(s)}>
                <td>{formatNumeric(s.date)}</td>
                <td><span className={`pill kind-${s.kind}`}>{kindLabel(s.kind)} n°{s.session_no}</span></td>
                <td className="nowrap">{s.start_time && s.end_time ? `${s.start_time} → ${s.end_time}` : '—'}</td>
                <td className="num">{formatHours(s.duration_min)}</td>
                <td>{s.kind === 'jeu' ? [s.stake, s.tables_count && `${s.tables_count} tables`].filter(Boolean).join(' · ') || '—' : activityName(s.activity_id)}</td>
                <td>{s.feeling ? <span className={`pill feeling-${s.feeling}`}>{FEELINGS[s.feeling - 1].label}</span> : '—'}</td>
                <td className="prewrap clamp">{s.comment}</td>
              </tr>
            ))}
            {loaded && visible.length === 0 && <tr><td colSpan={7} className="muted center">Aucune session.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}

const capitalize = (s) => s.charAt(0).toUpperCase() + s.slice(1);
