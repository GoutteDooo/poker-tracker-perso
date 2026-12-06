import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useApi } from '../../api.js';
import Modal from '../../components/Modal.jsx';
import EntityForm from '../../components/EntityForm.jsx';
import AutoSaveText from '../../components/AutoSaveText.jsx';
import { HAND_FIELDS } from '../hands/HandsPage.jsx';
import { formatNumeric, todayDay } from '../../dates.js';
import NameDialog from './NameDialog.jsx';
import { STATUSES } from './shared.js';

const SECTIONS = [
  { field: 'exceptions', title: 'Exceptions / ajustements', placeholder: 'Les cas où la règle ne s’applique pas (textures, profils, profondeurs…)' },
  { field: 'reflections', title: 'Réflexions', placeholder: 'Ton raisonnement, ce que montre le solver, les textures de board…' },
  { field: 'conclusions', title: 'Conclusions', placeholder: 'Ce que tu en retiens' },
];

export default function NodeSheet({ id, tree, onTreeChange }) {
  const navigate = useNavigate();
  const { data: node, error, reload } = useApi(`/library/nodes/${id}`);
  const [dialog, setDialog] = useState(null); // 'child' | 'rename' | 'move'

  if (error) return <p className="error">{error.message}</p>;
  if (!node) return null;

  const patch = async (body) => {
    await api.patch(`/library/nodes/${node.id}`, body);
    if ('name' in body || 'status' in body || 'strategy' in body || 'parent_id' in body) onTreeChange();
  };

  const refresh = async (body) => { await patch(body); reload(); };

  const addChild = async (name) => {
    const child = await api.post('/library/nodes', { name, parent_id: node.id });
    setDialog(null);
    onTreeChange();
    navigate(`/bibliotheque/${child.id}`);
  };

  const remove = async () => {
    const extra = tree.byId.get(node.id)?.children.length ? ' et toutes ses sous-situations' : '';
    if (!confirm(`Supprimer « ${node.name} »${extra} ? Cette action est définitive.`)) return;
    await api.del(`/library/nodes/${node.id}`);
    onTreeChange();
    navigate(node.parent_id ? `/bibliotheque/${node.parent_id}` : '/bibliotheque');
  };

  return (
    <article className="node-sheet">
      <nav className="breadcrumb">
        <Link to="/bibliotheque">Bibliothèque</Link>
        {node.path.map((p) => (
          <span key={p.id}>
            <span className="sep">›</span>
            {p.id === node.id ? <strong>{p.name}</strong> : <Link to={`/bibliotheque/${p.id}`}>{p.name}</Link>}
          </span>
        ))}
      </nav>

      <header className="node-header">
        <h1>{node.name} <button className="link small" onClick={() => setDialog('rename')}>renommer</button></h1>
        <div className="toolbar">
          <div className="segmented status-picker">
            {STATUSES.map((s) => (
              <button key={s.value} className={node.status === s.value ? `active status-${s.value}` : ''} onClick={() => refresh({ status: s.value })}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <section className="card strategy-card">
        <h2>Stratégie simplifiée <span className="muted small">— ce que tu appliques en multitable</span></h2>
        <AutoSaveText
          className="strategy-input"
          value={node.strategy}
          minRows={2}
          placeholder="ex. Probe 33 % avec toute la range, sauf turn qui paire le board"
          onSave={(strategy) => patch({ strategy })}
        />
      </section>

      <section className="card">
        <div className="section-head">
          <h2>Sous-situations</h2>
          <button className="btn small" onClick={() => setDialog('child')}>+ Ajouter</button>
        </div>
        {node.children.length === 0 ? (
          <p className="muted small">Aucune. Ajoute la suite de la main (action flop, décision turn…).</p>
        ) : (
          <div className="children">
            {node.children.map((c) => (
              <Link key={c.id} to={`/bibliotheque/${c.id}`} className="node-chip big">
                <span className={`dot status-${c.status}`} />{c.name}
              </Link>
            ))}
          </div>
        )}
      </section>

      {SECTIONS.map((s) => (
        <section key={s.field} className="card">
          <h2>{s.title}</h2>
          <AutoSaveText value={node[s.field]} placeholder={s.placeholder} onSave={(v) => patch({ [s.field]: v })} />
        </section>
      ))}

      <Images node={node} reload={reload} />
      <LinkedHands node={node} reload={reload} />

      <footer className="danger-zone">
        <Link className="btn ghost" to={`/antiseche?racine=${node.id}`}>Antisèche de cette branche</Link>
        <button className="btn ghost" onClick={() => setDialog('move')}>Déplacer</button>
        <button className="btn ghost danger" onClick={remove}>Supprimer</button>
      </footer>

      {dialog === 'child' && (
        <NameDialog title={`Nouvelle sous-situation de « ${node.name} »`} depth={node.path.length} onClose={() => setDialog(null)} onSubmit={addChild} />
      )}
      {dialog === 'rename' && (
        <NameDialog title="Renommer" initial={node.name} submitLabel="Enregistrer" onClose={() => setDialog(null)}
          onSubmit={async (name) => { await refresh({ name }); setDialog(null); }} />
      )}
      {dialog === 'move' && (
        <MoveDialog node={node} tree={tree} onClose={() => setDialog(null)}
          onSubmit={async (parent_id) => { await refresh({ parent_id }); setDialog(null); }} />
      )}
    </article>
  );
}

function Images({ node, reload }) {
  const [viewing, setViewing] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(0);
  const inputRef = useRef(null);

  const upload = useCallback(async (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/'));
    if (!images.length) return;
    setUploading((n) => n + images.length);
    for (const file of images) {
      try {
        const res = await fetch(`/api/library/nodes/${node.id}/images`, { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
        if (!res.ok) throw new Error((await res.json()).error);
      } catch (e) {
        alert(`Image non enregistrée : ${e.message}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
    reload();
  }, [node.id, reload]);

  // Ctrl+V n'importe où sur la fiche : si le presse-papier contient une image, on l'ajoute.
  useEffect(() => {
    const onPaste = (e) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      upload(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [upload]);

  const remove = async (imageId) => {
    if (!confirm('Supprimer cette image ?')) return;
    await api.del(`/library/images/${imageId}`);
    setViewing(null);
    reload();
  };

  return (
    <section
      className={`card images ${dragging ? 'dragging' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); upload(e.dataTransfer.files); }}
    >
      <div className="section-head">
        <h2>Captures</h2>
        <button className="btn small" onClick={() => inputRef.current.click()}>+ Ajouter</button>
        <input ref={inputRef} type="file" accept="image/*" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ''; }} />
      </div>
      {node.images.length === 0 && !uploading && (
        <p className="muted small">Colle une capture avec <kbd>Ctrl</kbd>+<kbd>V</kbd>, glisse-dépose un fichier, ou clique sur « Ajouter ».</p>
      )}
      <div className="thumbs">
        {node.images.map((img) => (
          <button key={img.id} className="thumb" onClick={() => setViewing(img.id)}>
            <img src={`/api/library/images/${img.id}`} alt="Capture" loading="lazy" />
          </button>
        ))}
        {Array.from({ length: uploading }, (_, i) => <div key={`u${i}`} className="thumb loading">…</div>)}
      </div>
      {viewing && (
        <div className="lightbox" onClick={() => setViewing(null)}>
          <img src={`/api/library/images/${viewing}`} alt="Capture" />
          <div className="lightbox-actions" onClick={(e) => e.stopPropagation()}>
            <a className="btn" href={`/api/library/images/${viewing}`} target="_blank" rel="noreferrer">Ouvrir en grand</a>
            <button className="btn danger" onClick={() => remove(viewing)}>Supprimer</button>
            <button className="btn" onClick={() => setViewing(null)}>Fermer</button>
          </div>
        </div>
      )}
    </section>
  );
}

function LinkedHands({ node, reload }) {
  const { data: hands, reload: reloadHands } = useApi('/hands');
  const [selected, setSelected] = useState('');
  const [creating, setCreating] = useState(false);
  const linkedIds = new Set(node.hands.map((h) => h.id));
  const available = (hands ?? []).filter((h) => !linkedIds.has(h.id));

  const link = async (handId) => {
    await api.post(`/library/nodes/${node.id}/hands`, { hand_id: Number(handId) });
    setSelected('');
    reload();
  };

  const unlink = async (handId) => {
    await api.del(`/library/nodes/${node.id}/hands/${handId}`);
    reload();
  };

  const createAndLink = async (values) => {
    const hand = await api.post('/hands', values);
    setCreating(false);
    reloadHands();
    await link(hand.id);
  };

  return (
    <section className="card">
      <div className="section-head">
        <h2>Mains d’exemple</h2>
        <button className="btn small" onClick={() => setCreating(true)}>+ Nouvelle main</button>
      </div>
      {node.hands.length > 0 && (
        <ul className="linked-hands">
          {node.hands.map((h) => (
            <li key={h.id} className={h.analyzed ? 'analyzed' : ''}>
              <div className="linked-hand-head">
                <code>{h.hand_id}</code>
                <span className="muted small">{formatNumeric(h.date)}</span>
                {h.theme && <span className="pill">{h.theme}</span>}
                {h.analyzed ? <span className="pill r-good">analysée</span> : <span className="pill">à analyser</span>}
                <button className="link small danger" onClick={() => unlink(h.id)}>retirer</button>
              </div>
              {(h.conclusion || h.comment_ingame) && <p className="prewrap small">{h.conclusion || h.comment_ingame}</p>}
            </li>
          ))}
        </ul>
      )}
      <div className="link-hand">
        <select value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Lier une main existante…</option>
          {available.map((h) => (
            <option key={h.id} value={h.id}>{h.hand_id}{h.theme ? ` · ${h.theme}` : ''}{h.date ? ` · ${formatNumeric(h.date)}` : ''}</option>
          ))}
        </select>
        <button className="btn" disabled={!selected} onClick={() => link(selected)}>Lier</button>
      </div>
      {creating && (
        <Modal title="Nouvelle main (liée à cette fiche)" onClose={() => setCreating(false)} width={680}>
          <EntityForm fields={HAND_FIELDS} initial={{ date: todayDay(), theme: node.name }} onSubmit={createAndLink} onCancel={() => setCreating(false)} />
        </Modal>
      )}
    </section>
  );
}

function MoveDialog({ node, tree, onClose, onSubmit }) {
  const [target, setTarget] = useState(node.parent_id ?? '');
  const options = [];
  const walk = (n, depth) => {
    if (n.id === node.id) return; // ni le nœud lui-même ni sa branche
    options.push({ id: n.id, label: `${'   '.repeat(depth)}${n.name}` });
    n.children.forEach((c) => walk(c, depth + 1));
  };
  tree.roots.forEach((r) => walk(r, 0));

  return (
    <Modal title={`Déplacer « ${node.name} »`} onClose={onClose} width={480}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); onSubmit(target === '' ? null : Number(target)); }}>
        <label className="field">
          <span>Nouveau parent</span>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">(Racine)</option>
            {options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
        </label>
        <div className="form-actions">
          <button type="button" className="btn ghost" onClick={onClose}>Annuler</button>
          <button className="btn primary">Déplacer</button>
        </div>
      </form>
    </Modal>
  );
}
