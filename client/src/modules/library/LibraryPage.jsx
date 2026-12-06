import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, useApi } from '../../api.js';
import TreePanel from './TreePanel.jsx';
import NodeSheet from './NodeSheet.jsx';
import NameDialog from './NameDialog.jsx';
import { buildTree, countDescendants, STATUSES } from './shared.js';

export default function LibraryPage() {
  const { id } = useParams();
  const currentId = id ? Number(id) : null;
  const navigate = useNavigate();
  const { data, reload } = useApi('/library/tree');
  const tree = useMemo(() => buildTree(data ?? []), [data]);
  const [addingRoot, setAddingRoot] = useState(false);

  const createRoot = async (name) => {
    const node = await api.post('/library/nodes', { name });
    setAddingRoot(false);
    reload();
    navigate(`/bibliotheque/${node.id}`);
  };

  return (
    <div className="page wide library">
      <TreePanel tree={tree} currentId={currentId} onAddRoot={() => setAddingRoot(true)} />
      <div className="library-main">
        {currentId ? (
          <NodeSheet key={currentId} id={currentId} tree={tree} onTreeChange={reload} />
        ) : (
          <Overview tree={tree} flat={data ?? []} onAddRoot={() => setAddingRoot(true)} />
        )}
      </div>
      {addingRoot && <NameDialog title="Nouvelle racine" depth={0} onClose={() => setAddingRoot(false)} onSubmit={createRoot} />}
    </div>
  );
}

function Overview({ tree, flat, onAddRoot }) {
  const counts = Object.fromEntries(STATUSES.map((s) => [s.value, flat.filter((n) => n.status === s.value).length]));
  return (
    <div className="library-overview">
      <header className="page-header">
        <div>
          <p className="eyebrow">Étude</p>
          <h1>Bibliothèque</h1>
        </div>
        <div className="toolbar">
          <Link className="btn" to="/antiseche">Antisèche</Link>
          <button className="btn primary" onClick={onAddRoot}>+ Nouvelle racine</button>
        </div>
      </header>

      <div className="stats">
        {STATUSES.map((s) => (
          <div key={s.value} className="stat">
            <span className="stat-label"><span className={`dot status-${s.value}`} /> {s.label}</span>
            <span className="stat-value">{counts[s.value]}</span>
          </div>
        ))}
      </div>

      {tree.roots.length === 0 ? (
        <section className="card empty-state">
          <h2>Construis ton arbre de situations</h2>
          <p className="muted">
            Crée une racine (par ex. « HU »), puis descends niveau par niveau : position, type de pot et adversaire,
            action flop, décision turn… Chaque nœud a sa fiche : stratégie simplifiée, exceptions, réflexions,
            conclusions, captures et mains d’exemple.
          </p>
          <button className="btn primary" onClick={onAddRoot}>Créer la première racine</button>
        </section>
      ) : (
        <div className="root-grid">
          {tree.roots.map((r) => (
            <Link key={r.id} to={`/bibliotheque/${r.id}`} className="card root-card">
              <h2>{r.name}</h2>
              <p className="muted">{countDescendants(r)} situation{countDescendants(r) > 1 ? 's' : ''}</p>
              <div className="root-children">
                {r.children.slice(0, 6).map((c) => <span key={c.id} className="node-chip"><span className={`dot status-${c.status}`} />{c.name}</span>)}
                {r.children.length > 6 && <span className="muted small">+{r.children.length - 6}</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
