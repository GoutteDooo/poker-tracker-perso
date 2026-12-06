import express, { Router } from 'express';
import { badRequest, notFound } from '../../lib/http.js';

const STATUSES = ['a_etudier', 'en_cours', 'conclu'];
const TEXT_FIELDS = ['name', 'strategy', 'exceptions', 'reflections', 'conclusions'];

export function libraryRouter(db) {
  const router = Router();

  const getNode = (id) => {
    const node = db.prepare('SELECT * FROM library_nodes WHERE id = ?').get(id);
    if (!node) throw notFound('Nœud introuvable');
    return node;
  };

  // Liste à plat de tout l'arbre, triée ; le client reconstruit la hiérarchie.
  const allNodes = () =>
    db.prepare(`SELECT id, parent_id, name, position, status, strategy, exceptions, reflections, conclusions
                FROM library_nodes ORDER BY position, id`).all();

  // Chemin depuis la racine (inclus) jusqu'au nœud (inclus).
  const pathOf = (id) => {
    const path = [];
    for (let n = getNode(id); n; n = n.parent_id ? getNode(n.parent_id) : null) path.unshift({ id: n.id, name: n.name });
    return path;
  };

  router.get('/tree', (req, res) => {
    res.json(allNodes().map(({ id, parent_id, name, status, strategy }) => ({ id, parent_id, name, status, has_strategy: strategy.trim() !== '' })));
  });

  router.get('/nodes/:id', (req, res) => {
    const node = getNode(req.params.id);
    res.json({
      ...node,
      path: pathOf(node.id),
      children: db.prepare('SELECT id, name, status FROM library_nodes WHERE parent_id = ? ORDER BY position, id').all(node.id),
      images: db.prepare('SELECT id FROM library_images WHERE node_id = ? ORDER BY id').all(node.id),
      hands: db
        .prepare(`SELECT h.id, h.hand_id, h.date, h.theme, h.analyzed, h.conclusion, h.comment_ingame
                  FROM library_node_hands l JOIN hands h ON h.id = l.hand_id WHERE l.node_id = ? ORDER BY h.date DESC, h.id DESC`)
        .all(node.id),
    });
  });

  router.post('/nodes', (req, res) => {
    const name = String(req.body?.name ?? '').trim();
    const parentId = req.body?.parent_id ?? null;
    if (!name) throw badRequest('Le nom est obligatoire');
    if (parentId !== null) getNode(parentId);
    const { next } = db
      .prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM library_nodes WHERE parent_id IS ?')
      .get(parentId);
    const now = new Date().toISOString();
    const { lastInsertRowid } = db
      .prepare('INSERT INTO library_nodes (parent_id, name, position, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
      .run(parentId, name, next, now, now);
    res.status(201).json(getNode(lastInsertRowid));
  });

  router.patch('/nodes/:id', (req, res) => {
    const node = getNode(req.params.id);
    const body = req.body ?? {};
    const sets = [];
    const values = [];
    for (const field of TEXT_FIELDS) {
      if (!(field in body)) continue;
      const value = String(body[field] ?? '');
      if (field === 'name' && !value.trim()) throw badRequest('Le nom est obligatoire');
      sets.push(`${field} = ?`);
      values.push(field === 'name' ? value.trim() : value);
    }
    if ('status' in body) {
      if (!STATUSES.includes(body.status)) throw badRequest('Statut invalide');
      sets.push('status = ?');
      values.push(body.status);
    }
    if ('parent_id' in body) {
      const parentId = body.parent_id ?? null;
      if (parentId !== null) {
        // Interdit de déplacer un nœud sous lui-même ou sous un de ses descendants.
        if (pathOf(parentId).some((p) => p.id === node.id)) throw badRequest('Impossible de déplacer un nœud dans sa propre branche');
      }
      const { next } = db.prepare('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM library_nodes WHERE parent_id IS ?').get(parentId);
      sets.push('parent_id = ?', 'position = ?');
      values.push(parentId, next);
    }
    if (sets.length) {
      db.prepare(`UPDATE library_nodes SET ${sets.join(', ')}, updated_at = ? WHERE id = ?`).run(...values, new Date().toISOString(), node.id);
    }
    res.json(getNode(node.id));
  });

  router.delete('/nodes/:id', (req, res) => {
    getNode(req.params.id);
    db.prepare('DELETE FROM library_nodes WHERE id = ?').run(req.params.id);
    res.status(204).end();
  });

  // Recherche dans les noms et le contenu des fiches, avec le chemin complet de chaque résultat.
  router.get('/search', (req, res) => {
    const q = String(req.query.q ?? '').trim().toLowerCase();
    if (!q) return res.json([]);
    const nodes = allNodes();
    const byId = new Map(nodes.map((n) => [n.id, n]));
    const pathNames = (n) => {
      const names = [];
      for (let c = n; c; c = byId.get(c.parent_id)) names.unshift(c.name);
      return names;
    };
    const results = [];
    for (const n of nodes) {
      const fields = TEXT_FIELDS.map((f) => [f, n[f]]);
      const hit = fields.find(([, text]) => text.toLowerCase().includes(q));
      if (!hit) continue;
      results.push({ id: n.id, status: n.status, path: pathNames(n), field: hit[0], snippet: hit[0] === 'name' ? '' : snippet(hit[1], q) });
    }
    // Les correspondances sur le nom d'abord.
    results.sort((a, b) => (a.field === 'name' ? 0 : 1) - (b.field === 'name' ? 0 : 1));
    res.json(results.slice(0, 50));
  });

  // Antisèche : toutes les stratégies simplifiées d'une branche (ou de tout l'arbre), dans l'ordre de l'arbre.
  router.get('/cheatsheet', (req, res) => {
    const rootId = req.query.root ? Number(req.query.root) : null;
    if (rootId) getNode(rootId);
    const nodes = allNodes();
    const children = new Map();
    for (const n of nodes) {
      if (!children.has(n.parent_id)) children.set(n.parent_id, []);
      children.get(n.parent_id).push(n);
    }
    const out = [];
    const walk = (n, path) => {
      const p = [...path, n.name];
      if (n.strategy.trim()) out.push({ id: n.id, path: p, status: n.status, strategy: n.strategy, exceptions: n.exceptions });
      for (const c of children.get(n.id) ?? []) walk(c, p);
    };
    if (rootId) {
      const root = nodes.find((n) => n.id === rootId);
      walk(root, pathOf(rootId).slice(0, -1).map((p) => p.name));
    } else {
      for (const n of children.get(null) ?? []) walk(n, []);
    }
    res.json(out);
  });

  router.post('/nodes/:id/images', express.raw({ type: 'image/*', limit: '20mb' }), (req, res) => {
    const node = getNode(req.params.id);
    const mime = req.headers['content-type'];
    if (!Buffer.isBuffer(req.body) || !req.body.length || !mime?.startsWith('image/')) throw badRequest('Image invalide');
    const { lastInsertRowid } = db
      .prepare('INSERT INTO library_images (node_id, mime, data, created_at) VALUES (?, ?, ?, ?)')
      .run(node.id, mime, req.body, new Date().toISOString());
    res.status(201).json({ id: Number(lastInsertRowid) });
  });

  router.get('/images/:id', (req, res) => {
    const image = db.prepare('SELECT mime, data FROM library_images WHERE id = ?').get(req.params.id);
    if (!image) throw notFound('Image introuvable');
    res.set('Content-Type', image.mime).set('Cache-Control', 'private, max-age=31536000, immutable').send(Buffer.from(image.data));
  });

  router.delete('/images/:id', (req, res) => {
    const { changes } = db.prepare('DELETE FROM library_images WHERE id = ?').run(req.params.id);
    if (!changes) throw notFound('Image introuvable');
    res.status(204).end();
  });

  router.post('/nodes/:id/hands', (req, res) => {
    const node = getNode(req.params.id);
    const hand = db.prepare('SELECT id FROM hands WHERE id = ?').get(req.body?.hand_id);
    if (!hand) throw notFound('Main introuvable');
    db.prepare('INSERT OR IGNORE INTO library_node_hands (node_id, hand_id) VALUES (?, ?)').run(node.id, hand.id);
    res.status(201).json({ ok: true });
  });

  router.delete('/nodes/:id/hands/:handId', (req, res) => {
    db.prepare('DELETE FROM library_node_hands WHERE node_id = ? AND hand_id = ?').run(req.params.id, req.params.handId);
    res.status(204).end();
  });

  // Fiches liées à une main (affiché dans le module Hand histories).
  router.get('/hands/:handId/nodes', (req, res) => {
    const rows = db.prepare('SELECT node_id FROM library_node_hands WHERE hand_id = ?').all(req.params.handId);
    res.json(rows.map((r) => ({ id: r.node_id, path: pathOf(r.node_id).map((p) => p.name) })));
  });

  return router;
}

function snippet(text, q) {
  const i = text.toLowerCase().indexOf(q);
  const start = Math.max(0, i - 40);
  const end = Math.min(text.length, i + q.length + 60);
  return (start > 0 ? '…' : '') + text.slice(start, end).replace(/\s+/g, ' ') + (end < text.length ? '…' : '');
}
