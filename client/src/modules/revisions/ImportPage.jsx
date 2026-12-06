import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { formatNumeric } from '../../dates.js';

export default function ImportPage() {
  const [csv, setCsv] = useState('');
  const [fileName, setFileName] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const readFile = async (file) => {
    if (!file) return;
    const buffer = await file.arrayBuffer();
    let text = new TextDecoder('utf-8').decode(buffer);
    // Export Calc en « Europe occidentale » plutôt qu'UTF-8 : on retente en Windows-1252.
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buffer);
    setFileName(file.name);
    setCsv(text);
    run(text, true);
  };

  const run = async (text, dryRun) => {
    setError(null);
    try {
      setResult(await api.post('/revisions/import', { csv: text, dryRun }));
    } catch (e) {
      setError(e.message);
      setResult(null);
    }
  };

  return (
    <div className="page narrow">
      <header className="page-header"><h1>Importer mon tableau Calc</h1></header>

      <section className="card">
        <ol className="steps">
          <li>Dans LibreOffice Calc : <em>Fichier › Enregistrer sous…</em>, type <strong>Texte CSV (.csv)</strong>, jeu de caractères <strong>UTF-8</strong>, séparateur <strong>;</strong></li>
          <li>Colonnes attendues : <code>Date | Spot étudié | Durée (min) | Commentaire | Etudié ?</code></li>
          <li>Les lignes « Oui » deviennent des révisions passées (notées « Bien », faute de mieux). Pour chaque spot, la première date « Non » après sa dernière révision devient sa prochaine révision.</li>
        </ol>
        <label className="file-drop">
          <input type="file" accept=".csv,text/csv,text/plain" onChange={(e) => readFile(e.target.files[0])} />
          {fileName ? <>Fichier : <strong>{fileName}</strong> (cliquer pour changer)</> : 'Choisir le fichier CSV…'}
        </label>
      </section>

      {error && <p className="error">{error}</p>}

      {result && (
        <section className="card">
          <h2>{result.dryRun ? 'Aperçu' : 'Import terminé'}</h2>
          {result.warnings.length > 0 && (
            <ul className="notice warn">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          )}
          <table className="table">
            <thead><tr><th>Spot</th><th className="num">Révisions importées</th><th>Prochaine révision</th></tr></thead>
            <tbody>
              {result.spots.map((s) => (
                <tr key={s.name}>
                  <td>{s.name}</td>
                  <td className="num">{s.reviews}</td>
                  <td>{formatNumeric(s.dueDay)} <span className="muted">({s.dueFrom === 'tableau' ? 'date du tableau' : 'calculée par FSRS'})</span></td>
                </tr>
              ))}
              {result.spots.length === 0 && <tr><td colSpan={3} className="muted center">Aucun nouveau spot à importer.</td></tr>}
            </tbody>
          </table>
          <div className="form-actions">
            {result.dryRun ? (
              <button className="btn primary" disabled={!result.spots.length} onClick={() => run(csv, false)}>
                Importer {result.spots.length} spot{result.spots.length > 1 ? 's' : ''}
              </button>
            ) : (
              <Link className="btn primary" to="/agenda">Voir l’agenda</Link>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
