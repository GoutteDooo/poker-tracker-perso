import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, useApi } from '../../api.js';
import Modal from '../../components/Modal.jsx';
import ActivitySelect from './ActivitySelect.jsx';
import { kindLabel, KINDS } from './shared.js';

// Chrono partagé entre la barre latérale et le Journal de travail.
// Il est stocké côté serveur : il continue de tourner si on ferme l'onglet.
const TimerContext = createContext(null);

export function TimerProvider({ children }) {
  const [timer, setTimer] = useState(null);
  const navigate = useNavigate();

  useEffect(() => { api.get('/worklog/timer').then(setTimer, () => {}); }, []);

  const start = useCallback(async (kind, activity_id) => setTimer(await api.post('/worklog/timer/start', { kind, activity_id })), []);
  const cancel = useCallback(async () => { await api.del('/worklog/timer'); setTimer(null); }, []);
  // À l'arrêt, la session est créée puis ouverte pour être complétée (commentaire, tables…).
  const stop = useCallback(async () => {
    const session = await api.post('/worklog/timer/stop');
    setTimer(null);
    navigate(`/journal?onglet=sessions&session=${session.id}`);
  }, [navigate]);

  return <TimerContext.Provider value={{ timer, start, stop, cancel }}>{children}</TimerContext.Provider>;
}

export const useTimer = () => useContext(TimerContext);

function useElapsed(startedAt) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!startedAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [startedAt]);
  if (!startedAt) return '';
  const s = Math.max(0, Math.floor((now - new Date(startedAt)) / 1000));
  const pad = (n) => String(n).padStart(2, '0');
  return `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

const timerTitle = (t) => (t.kind === 'hors_table' && t.activity_name ? t.activity_name : kindLabel(t.kind));

// Bouton « Démarrer le chrono » ou chrono en cours, dans l'en-tête du Journal.
export function TimerControl() {
  const { timer, start, stop, cancel } = useTimer();
  const elapsed = useElapsed(timer?.started_at);
  const [choosing, setChoosing] = useState(false);

  if (timer) {
    return (
      <div className={`timer-running kind-${timer.kind}`}>
        <span className="rec" aria-hidden />
        <span className="timer-label">{timerTitle(timer)}</span>
        <span className="timer-clock">{elapsed}</span>
        <button className="btn small primary" onClick={stop}>Arrêter</button>
        <button className="btn small ghost" onClick={() => confirm('Annuler ce chrono sans enregistrer de session ?') && cancel()}>Annuler</button>
      </div>
    );
  }
  return (
    <>
      <button className="btn" onClick={() => setChoosing(true)}>▶ Démarrer le chrono</button>
      {choosing && <StartDialog onClose={() => setChoosing(false)} onStart={async (k, a) => { await start(k, a); setChoosing(false); }} />}
    </>
  );
}

function StartDialog({ onClose, onStart }) {
  const { data: activities, reload } = useApi('/worklog/activities');
  const [kind, setKind] = useState('jeu');
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    if (kind === 'hors_table' && !activity) return setError('Choisis une activité.');
    try { await onStart(kind, activity); } catch (err) { setError(err.message); }
  };

  return (
    <Modal title="Démarrer le chrono" onClose={onClose} width={460}>
      <form className="form" onSubmit={submit}>
        <div className="segmented kind-picker">
          {KINDS.map((k) => (
            <button type="button" key={k.value} className={kind === k.value ? `active kind-${k.value}` : ''} onClick={() => setKind(k.value)}>{k.label}</button>
          ))}
        </div>
        {kind === 'hors_table' && (
          <label className="field">
            <span>Activité</span>
            <ActivitySelect activities={activities ?? []} value={activity} onChange={setActivity} onCreated={reload} />
          </label>
        )}
        <p className="muted small">À l’arrêt, la session est enregistrée avec ses heures de début et de fin ; tu pourras ensuite la compléter.</p>
        {error && <p className="error">{error}</p>}
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary">Démarrer</button>
        </div>
      </form>
    </Modal>
  );
}

// Rappel du chrono en cours dans la barre latérale, visible depuis toutes les pages.
export function SidebarTimer() {
  const { timer, stop } = useTimer() ?? {};
  const elapsed = useElapsed(timer?.started_at);
  if (!timer) return null;
  return (
    <div className={`sidebar-timer kind-${timer.kind}`}>
      <span className="rec" aria-hidden />
      <div>
        <div className="sidebar-timer-label">{timerTitle(timer)}</div>
        <div className="timer-clock">{elapsed}</div>
      </div>
      <button className="btn small" onClick={stop}>Arrêter</button>
    </div>
  );
}
