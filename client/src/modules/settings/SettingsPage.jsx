import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useApi } from '../../api.js';
import { diffDays, formatNumeric, relative } from '../../dates.js';

export default function SettingsPage() {
  const { data: saved, reload } = useApi('/revisions/settings');
  const [form, setForm] = useState(null);
  const [sim, setSim] = useState(null);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (saved) setForm({ retention: Math.round(saved.request_retention * 100), max: saved.maximum_interval });
  }, [saved]);

  // Aperçu des intervalles avec les valeurs saisies.
  useEffect(() => {
    if (!form) return;
    const t = setTimeout(() => {
      api.get(`/revisions/settings/simulate?request_retention=${form.retention / 100}&maximum_interval=${form.max}`)
        .then((r) => { setSim(r); setError(null); }, (e) => { setSim(null); setError(e.message); });
    }, 250);
    return () => clearTimeout(t);
  }, [form]);

  if (!form || !saved) return null;
  const dirty = form.retention / 100 !== saved.request_retention || Number(form.max) !== saved.maximum_interval;

  const save = async (e) => {
    e.preventDefault();
    try {
      await api.put('/revisions/settings', { request_retention: form.retention / 100, maximum_interval: form.max });
      setMessage('Réglages enregistrés. Ils s’appliquent à partir de la prochaine révision de chaque spot.');
      reload();
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="page narrow">
      <header className="page-header">
        <div>
          <p className="eyebrow">Outils</p>
          <h1>Réglages</h1>
        </div>
      </header>

      <section className="card">
        <h2>Répétition espacée (FSRS)</h2>
        <form className="form" onSubmit={save}>
          <div className="form-grid">
            <label className="field">
              <span>Rétention visée (%)</span>
              <input type="number" min="70" max="99" step="1" value={form.retention} onChange={(e) => setForm({ ...form, retention: Number(e.target.value) })} />
              <small className="muted">Chance de bien te souvenir d’un spot le jour de sa révision. Plus c’est haut, plus les révisions sont rapprochées.</small>
            </label>
            <label className="field">
              <span>Intervalle maximum (jours)</span>
              <input type="number" min="1" max="365" step="1" value={form.max} onChange={(e) => setForm({ ...form, max: Number(e.target.value) })} />
              <small className="muted">Aucun spot ne restera plus longtemps sans être revu.</small>
            </label>
          </div>

          {sim && (
            <div className="sim">
              <p className="label">Intervalles obtenus (révisions faites à la date prévue)</p>
              <table className="table sim-table">
                <tbody>
                  <tr><th><span className="pill r-good">Bien</span> à chaque fois</th><td>{sim.good.join(' → ')} jours</td></tr>
                  <tr><th><span className="pill r-hard">Difficile</span> à chaque fois</th><td>{sim.hard.join(' → ')} jours</td></tr>
                  <tr><th><span className="pill r-easy">Facile</span> à chaque fois</th><td>{sim.easy.join(' → ')} jours</td></tr>
                  <tr><th><span className="pill r-again">À revoir</span></th><td>l’intervalle repart à {sim.again} jour{sim.again > 1 ? 's' : ''}</td></tr>
                </tbody>
              </table>
            </div>
          )}
          {error && <p className="error">{error}</p>}
          {message && !dirty && <p className="notice ok">{message}</p>}
          <div className="form-actions">
            <button className="btn primary" disabled={!dirty}>Enregistrer</button>
          </div>
        </form>
      </section>

      <Reschedule disabled={dirty} />
      <About />
    </div>
  );
}

function About() {
  const { data: info } = useApi('/app/info');
  if (!info) return null;
  return (
    <section className="card">
      <h2>À propos</h2>
      <dl className="about">
        <dt>Version</dt><dd>{info.version}</dd>
        <dt>Données</dt><dd><code>{info.dataFile}</code></dd>
        {info.backupsDir && <><dt>Sauvegardes</dt><dd><code>{info.backupsDir}</code> <span className="muted small">(copie automatique à chaque mise à jour et une fois par jour, 15 conservées)</span></dd></>}
      </dl>
      {info.mode === 'desktop' && (
        <p className="muted small">Les mises à jour s’installent automatiquement. Pour ouvrir le dossier des données : clic droit sur l’icône Poker Tracker dans la zone de notification.</p>
      )}
    </section>
  );
}

function Reschedule({ disabled }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (dryRun) => {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.post('/revisions/reschedule', { dryRun }));
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  };

  const changed = result?.changes.filter((c) => c.old_due !== c.new_due) ?? [];
  const late = result?.changes.filter((c) => c.new_due < result.today).length ?? 0;
  const perDay = {};
  for (const c of result?.changes ?? []) perDay[c.new_due] = (perDay[c.new_due] ?? 0) + 1;

  return (
    <section className="card">
      <h2>Recalculer les dates existantes</h2>
      <p className="muted">
        Rejoue l’historique de chaque spot déjà révisé avec les réglages enregistrés, pour lui donner une nouvelle
        prochaine date. Les spots jamais révisés gardent leur date de première étude. Les décalages manuels
        (prochain jour libre, « déplacer ») sont remplacés par la date calculée.
      </p>
      {disabled && <p className="notice warn">Enregistre d’abord tes nouveaux réglages.</p>}
      {!result && (
        <button className="btn" disabled={disabled || busy} onClick={() => run(true)}>Voir l’aperçu du recalcul</button>
      )}
      {error && <p className="error">{error}</p>}

      {result && (
        <>
          <p className={result.dryRun ? '' : 'notice ok'}>
            {result.dryRun ? 'Aperçu : ' : 'Recalcul appliqué : '}
            <strong>{changed.length}</strong> spot{changed.length > 1 ? 's' : ''} sur {result.changes.length} change{changed.length > 1 ? 'nt' : ''} de date
            {late > 0 && <> · <span className="late">{late} en retard</span> (à réviser en priorité depuis « Aujourd’hui »)</>}.
          </p>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Spot</th><th>Date actuelle</th><th>Nouvelle date</th><th className="num">Écart</th></tr></thead>
              <tbody>
                {result.changes.map((c) => {
                  const delta = diffDays(c.new_due, c.old_due);
                  return (
                    <tr key={c.id} className={c.old_due === c.new_due ? 'archived' : ''}>
                      <td><Link to={`/spots/${c.id}`}>{c.name}</Link></td>
                      <td>{formatNumeric(c.old_due)}</td>
                      <td className={c.new_due < result.today ? 'late' : ''}>
                        {formatNumeric(c.new_due)} <span className="muted">({relative(c.new_due, result.today)})</span>
                        {perDay[c.new_due] > 1 && <span className="pill" title="Plusieurs spots prévus ce jour-là">{perDay[c.new_due]} spots ce jour</span>}
                      </td>
                      <td className="num">{delta === 0 ? '—' : `${delta > 0 ? '+' : ''}${delta} j`}</td>
                    </tr>
                  );
                })}
                {result.changes.length === 0 && <tr><td colSpan={4} className="muted center">Aucun spot révisé pour l’instant.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="form-actions">
            {result.dryRun ? (
              <>
                <button className="btn ghost" onClick={() => setResult(null)}>Annuler</button>
                <button className="btn primary" disabled={busy || changed.length === 0} onClick={() => run(false)}>Appliquer les nouvelles dates</button>
              </>
            ) : (
              <Link className="btn primary" to="/agenda">Voir l’agenda</Link>
            )}
          </div>
        </>
      )}
    </section>
  );
}
