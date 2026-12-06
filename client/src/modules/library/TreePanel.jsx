import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../../api.js';
import { ancestorsOf } from './shared.js';

const STORAGE_KEY = 'library.expanded';

function loadExpanded() {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]'));
  } catch {
    return new Set();
  }
}

export default function TreePanel({ tree, currentId, onAddRoot }) {
  const [expanded, setExpanded] = useState(loadExpanded);
  const [query, setQuery] = useState('');
  const q = query.trim();
  const { data: results } = useApi(q ? `/library/search?q=${encodeURIComponent(q)}` : null);

  // Déplie automatiquement la branche du nœud ouvert.
  useEffect(() => {
    if (!currentId) return;
    setExpanded((prev) => {
      const next = new Set(prev);
      for (const id of ancestorsOf(tree.byId, currentId)) next.add(id);
      return next;
    });
  }, [currentId, tree]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...expanded])); } catch { /* stockage indisponible */ }
  }, [expanded]);

  const toggle = (id) => setExpanded((prev) => {
    const next = new Set(prev);
    next.has(id) ? next.delete(id) : next.add(id);
    return next;
  });

  return (
    <aside className="tree-panel card">
      <input
        type="search"
        className="tree-search"
        placeholder="Rechercher (probe, limp, fish…)"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {q ? (
        <ul className="search-results">
          {(results ?? []).map((r) => (
            <li key={r.id}>
              <Link to={`/bibliotheque/${r.id}`} onClick={() => setQuery('')}>
                <span className={`dot status-${r.status}`} />
                <span>
                  <strong>{r.path.at(-1)}</strong>
                  {r.path.length > 1 && <small className="muted block">{r.path.slice(0, -1).join(' › ')}</small>}
                  {r.snippet && <small className="block snippet">{r.snippet}</small>}
                </span>
              </Link>
            </li>
          ))}
          {results && results.length === 0 && <li className="muted small">Aucun résultat.</li>}
        </ul>
      ) : (
        <>
          <ul className="tree">
            {tree.roots.map((n) => <TreeNode key={n.id} node={n} expanded={expanded} toggle={toggle} currentId={currentId} />)}
          </ul>
          {tree.roots.length === 0 && <p className="muted small">L’arbre est vide.</p>}
          <button className="btn small ghost add-root" onClick={onAddRoot}>+ Nouvelle racine</button>
        </>
      )}
    </aside>
  );
}

function TreeNode({ node, expanded, toggle, currentId }) {
  const open = expanded.has(node.id);
  return (
    <li>
      <div className={`tree-row ${node.id === currentId ? 'active' : ''}`}>
        {node.children.length ? (
          <button className={`caret ${open ? 'open' : ''}`} onClick={() => toggle(node.id)} aria-label={open ? 'Replier' : 'Déplier'}>▸</button>
        ) : (
          <span className="caret-spacer" />
        )}
        <Link to={`/bibliotheque/${node.id}`} className="tree-link">
          <span className={`dot status-${node.status}`} />
          {node.name}
        </Link>
      </div>
      {open && node.children.length > 0 && (
        <ul>
          {node.children.map((c) => <TreeNode key={c.id} node={c} expanded={expanded} toggle={toggle} currentId={currentId} />)}
        </ul>
      )}
    </li>
  );
}
