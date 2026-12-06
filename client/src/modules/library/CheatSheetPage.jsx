import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../../api.js';
import { buildTree } from './shared.js';

// Antisèche : uniquement les stratégies simplifiées, pour un second écran pendant le jeu.
export default function CheatSheetPage() {
  const [params, setParams] = useSearchParams();
  const root = params.get('racine') ?? '';
  const { data: flat } = useApi('/library/tree');
  const { data: items } = useApi(`/library/cheatsheet${root ? `?root=${root}` : ''}`);
  const tree = useMemo(() => buildTree(flat ?? []), [flat]);

  const options = [];
  const walk = (n, depth) => {
    options.push({ id: n.id, label: `${'   '.repeat(depth)}${n.name}` });
    n.children.forEach((c) => walk(c, depth + 1));
  };
  tree.roots.forEach((r) => walk(r, 0));

  // Le début du chemin commun à toutes les fiches est affiché une seule fois en titre.
  const prefix = commonPrefix((items ?? []).map((i) => i.path.slice(0, -1)));

  return (
    <div className="page cheatsheet">
      <header className="page-header no-print">
        <div>
          <p className="eyebrow">Étude</p>
          <h1>Antisèche</h1>
        </div>
        <div className="toolbar">
          <select value={root} onChange={(e) => setParams(e.target.value ? { racine: e.target.value } : {})}>
            <option value="">Toute la bibliothèque</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          <button className="btn" onClick={() => window.print()}>Imprimer</button>
        </div>
      </header>

      {prefix.length > 0 && <p className="cheat-prefix">{prefix.join(' › ')}</p>}

      {items && items.length === 0 && (
        <p className="muted">Aucune stratégie simplifiée renseignée dans cette branche pour l’instant.</p>
      )}
      <div className="cheat-list">
        {(items ?? []).map((i) => (
          <Link key={i.id} to={`/bibliotheque/${i.id}`} className={`cheat-item status-${i.status}`}>
            <p className="cheat-path">{i.path.slice(prefix.length).join(' › ')}</p>
            <p className="cheat-strategy prewrap">{i.strategy}</p>
            {i.exceptions && <p className="cheat-exceptions prewrap">⚠ {i.exceptions}</p>}
          </Link>
        ))}
      </div>
    </div>
  );
}

function commonPrefix(paths) {
  if (!paths.length) return [];
  const out = [];
  for (let i = 0; paths.every((p) => i < p.length && p[i] === paths[0][i]); i++) out.push(paths[0][i]);
  return out;
}
