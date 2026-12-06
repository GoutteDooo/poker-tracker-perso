import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from './db.js';
import { createApp } from './app.js';
import { addDays, today } from './lib/dates.js';

let server, base;
before(async () => {
  server = createApp(openDb(':memory:')).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(() => server.close());

const call = async (method, path, body) => {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
};

test('révision : planification FSRS, conflit et annulation', async () => {
  const t = today();
  const a = (await call('POST', '/revisions/spots', { name: 'SB vs BTN', due_date: t })).body;
  const preview = (await call('GET', `/revisions/spots/${a.id}/preview`)).body;
  assert.equal(preview.length, 4);
  const good = preview.find((p) => p.rating === 3);
  assert.ok(good.interval >= 1);
  assert.deepEqual(good.taken, []);

  // Un 2e spot occupe la date prévue pour « Bien » : conflit détecté, jour libre suivant proposé.
  const b = (await call('POST', '/revisions/spots', { name: 'OS SB vs BB vs Fish', due_date: good.date })).body;
  const again = (await call('GET', `/revisions/spots/${a.id}/preview`)).body.find((p) => p.rating === 3);
  assert.deepEqual(again.taken.map((s) => s.name), ['OS SB vs BB vs Fish']);
  assert.equal(again.nextFree, addDays(good.date, 1));

  const review = (await call('POST', `/revisions/spots/${a.id}/reviews`, { rating: 3, duration_min: 45, comment: 'tight < 14bb', due_date: again.nextFree })).body;
  assert.equal(review.next_due_date, again.nextFree);
  assert.equal((await call('GET', `/revisions/spots/${a.id}`)).body.due_date, again.nextFree);

  assert.equal((await call('DELETE', `/revisions/reviews/${review.id}`)).status, 204);
  const restored = (await call('GET', `/revisions/spots/${a.id}`)).body;
  assert.equal(restored.due_date, t);
  assert.equal(restored.reviews_count, 0);

  const dash = (await call('GET', '/revisions/dashboard')).body;
  assert.deepEqual(dash.due.map((s) => s.name), ['SB vs BTN']);
  assert.equal(dash.upcoming[0].id, b.id);
});

test('import CSV du tableau Calc', async () => {
  const csv = [
    'Date;Spot étudié;Durée (min);Commentaire;Etudié ?',
    '03/10/26;SbvBTN vs F;45;"On est très tight\nsous 14 deep";Oui',
    '04/10/26;HU BB Call vs REG;20;A2o 11d;Oui',
    '05/10/26;HU BB Call vs FISH;;;Non',
    '06/10/26;SbvBTN vs F;;;Non',
    '08/10/26;;;;Non',
  ].join('\n');
  const dry = (await call('POST', '/revisions/import', { csv, dryRun: true })).body;
  assert.equal(dry.spots.length, 3);
  const sb = dry.spots.find((s) => s.name === 'SbvBTN vs F');
  assert.equal(sb.reviews, 1);
  assert.equal(sb.dueDay, '2026-10-06');

  await call('POST', '/revisions/import', { csv, dryRun: false });
  const spots = (await call('GET', '/revisions/spots')).body;
  const detail = (await call('GET', `/revisions/spots/${spots.find((s) => s.name === 'SbvBTN vs F').id}`)).body;
  assert.equal(detail.reviews[0].comment, 'On est très tight\nsous 14 deep');
  assert.equal(detail.total_minutes, 45);
});

test('modules CRUD : sessions numérotées, mains, objectifs', async () => {
  const s1 = (await call('POST', '/sessions', { date: '2026-10-29', tables_count: 4, stake: 'NL10', feeling: 4 })).body;
  const s2 = (await call('POST', '/sessions', { date: '2026-10-29' })).body;
  assert.equal(s1.session_no, 1);
  assert.equal(s2.session_no, 2);

  const h = (await call('POST', '/hands', { hand_id: 'RC123456' })).body;
  assert.equal((await call('PATCH', `/hands/${h.id}`, { analyzed: true, analyzer: 'Moi' })).body.analyzed, 1);
  assert.equal((await call('POST', '/goals', { title: '' })).status, 400);
});

test('bibliothèque : arbre, recherche, antisèche, images, mains liées', async () => {
  const hu = (await call('POST', '/library/nodes', { name: 'HU' })).body;
  const bb = (await call('POST', '/library/nodes', { name: 'BB', parent_id: hu.id })).body;
  const limp = (await call('POST', '/library/nodes', { name: 'Pot limpé vs Fish', parent_id: bb.id })).body;
  const xx = (await call('POST', '/library/nodes', { name: 'Flop : check-check', parent_id: limp.id })).body;
  const probe = (await call('POST', '/library/nodes', { name: 'Turn : probe', parent_id: xx.id })).body;
  await call('PATCH', `/library/nodes/${probe.id}`, { strategy: 'Probe 33% range entière', status: 'conclu' });
  await call('PATCH', `/library/nodes/${limp.id}`, { strategy: 'Iso large, value bet thin' });

  const detail = (await call('GET', `/library/nodes/${probe.id}`)).body;
  assert.deepEqual(detail.path.map((p) => p.name), ['HU', 'BB', 'Pot limpé vs Fish', 'Flop : check-check', 'Turn : probe']);
  assert.equal(detail.status, 'conclu');

  const found = (await call('GET', '/library/search?q=probe')).body;
  assert.equal(found[0].id, probe.id);
  assert.equal(found[0].field, 'name');

  const sheet = (await call('GET', `/library/cheatsheet?root=${limp.id}`)).body;
  assert.deepEqual(sheet.map((s) => s.path.at(-1)), ['Pot limpé vs Fish', 'Turn : probe']);
  assert.deepEqual(sheet[1].path, ['HU', 'BB', 'Pot limpé vs Fish', 'Flop : check-check', 'Turn : probe']);

  // Pas de cycle : on ne peut pas déplacer HU sous un de ses descendants.
  assert.equal((await call('PATCH', `/library/nodes/${hu.id}`, { parent_id: probe.id })).status, 400);

  const png = Buffer.from('89504e470d0a1a0a', 'hex');
  const up = await fetch(`${base}/library/nodes/${probe.id}/images`, { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: png });
  const { id: imageId } = await up.json();
  const img = await fetch(`${base}/library/images/${imageId}`);
  assert.equal(img.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await img.arrayBuffer()), png);

  const hand = (await call('POST', '/hands', { hand_id: 'SPN-1' })).body;
  await call('POST', `/library/nodes/${probe.id}/hands`, { hand_id: hand.id });
  assert.equal((await call('GET', `/library/nodes/${probe.id}`)).body.hands[0].hand_id, 'SPN-1');
  assert.equal((await call('GET', `/library/hands/${hand.id}/nodes`)).body[0].path.at(-1), 'Turn : probe');

  // Supprimer une branche supprime ses descendants.
  await call('DELETE', `/library/nodes/${limp.id}`);
  assert.equal((await call('GET', `/library/nodes/${probe.id}`)).status, 404);
});

test('journal de travail : types, horaires, numérotation, heures, chrono', async () => {
  const d = '2026-11-03';
  const play = (await call('POST', '/sessions', { kind: 'jeu', date: d, start_time: '14:00', end_time: '16:30', stake: 'Spin 5€' })).body;
  assert.equal(play.duration_min, 150);
  assert.equal(play.session_no, 1);

  const acts = (await call('GET', '/worklog/activities')).body;
  assert.ok(acts.some((a) => a.name === 'Étude postflop'));
  const created = (await call('POST', '/worklog/activities', { name: 'Lecture' })).body;
  assert.equal((await call('POST', '/worklog/activities', { name: 'lecture' })).body.id, created.id);

  // Numérotation séparée par type ; session qui passe minuit.
  const off = (await call('POST', '/sessions', { kind: 'hors_table', date: d, start_time: '23:30', end_time: '00:15', activity_id: created.id })).body;
  assert.equal(off.session_no, 1);
  assert.equal(off.duration_min, 45);
  assert.equal((await call('POST', '/sessions', { kind: 'jeu', date: d, duration_min: 60 })).body.session_no, 2);
  assert.equal((await call('POST', '/sessions', { kind: 'autre', date: d })).status, 400);
  assert.equal((await call('POST', '/sessions', { date: d, start_time: '25:00' })).status, 400);

  const cal = (await call('GET', `/worklog/calendar?from=${d}&to=${d}`)).body;
  assert.deepEqual(cal.days[d], { jeu: 210, hors_table: 45, revisions: 0 });

  await call('PUT', '/worklog/targets', { week_jeu: 25, week_hors_table: '', month_jeu: 100 });
  const sum = (await call('GET', '/worklog/summary')).body;
  assert.equal(sum.targets.week_jeu, 25);
  assert.equal(sum.targets.week_hors_table, null);
  assert.equal(sum.history.length, 12);

  const started = (await call('POST', '/worklog/timer/start', { kind: 'hors_table', activity_id: created.id })).body;
  assert.equal(started.activity_name, 'Lecture');
  assert.equal((await call('POST', '/worklog/timer/start', { kind: 'jeu' })).status, 400);
  const fromTimer = (await call('POST', '/worklog/timer/stop')).body;
  assert.equal(fromTimer.kind, 'hors_table');
  assert.equal(fromTimer.duration_min, 1);
  assert.equal((await call('GET', '/worklog/timer')).body, null);
});

test('arbre préflop : création, doublons par adversaire, rattachement', async () => {
  const seq = [{ pos: 'BTN', action: 'raise' }, { pos: 'SB', action: 'allin' }, { pos: 'BB', action: 'fold' }];
  const fish = (await call('POST', '/revisions/spots', { format: '3max', actions: seq, opponent: 'fish' })).body;
  assert.equal(fish.name, '3max · BTN vs SB all-in · Fish');
  assert.equal((await call('POST', '/revisions/spots', { format: '3max', actions: seq, opponent: 'reg' })).status, 201);

  const dup = await call('POST', '/revisions/spots', { format: '3max', actions: seq, opponent: 'fish' });
  assert.equal(dup.status, 400);
  // Fish, Reg et Mixte coexistent sur la même séquence ; seul le même adversaire est un doublon.
  const mixed = await call('POST', '/revisions/spots', { format: '3max', actions: seq, opponent: 'mixte' });
  assert.equal(mixed.status, 201);
  assert.equal(mixed.body.name, '3max · BTN vs SB all-in · Mixte');
  assert.equal((await call('POST', '/revisions/spots', { format: '3max', actions: seq, opponent: 'mixte' })).status, 400);

  // Séquences invalides : action impossible, mauvais joueur, préflop terminé.
  assert.equal((await call('POST', '/revisions/spots', { format: 'HU', actions: [{ pos: 'SB', action: 'check' }], opponent: 'reg' })).status, 400);
  assert.equal((await call('POST', '/revisions/spots', { format: '3max', actions: [{ pos: 'SB', action: 'raise' }], opponent: 'reg' })).status, 400);
  assert.equal((await call('POST', '/revisions/spots', { format: 'HU', actions: [{ pos: 'SB', action: 'raise' }, { pos: 'BB', action: 'call' }], opponent: 'reg' })).status, 400);

  // Rattachement d'un ancien spot : nouveau nom, historique conservé ; le renommage manuel est ensuite refusé.
  const old = (await call('POST', '/revisions/spots', { name: 'HU BB Call vs REG (ancien)' })).body;
  await call('POST', `/revisions/spots/${old.id}/reviews`, { rating: 3, duration_min: 20 });
  const attached = (await call('PATCH', `/revisions/spots/${old.id}`, { format: 'HU', actions: [{ pos: 'SB', action: 'limp' }], opponent: 'reg' })).body;
  assert.equal(attached.name, 'HU · BB vs SB limp · Reg');
  assert.equal((await call('GET', `/revisions/spots/${old.id}`)).body.reviews_count, 1);
  assert.equal((await call('PATCH', `/revisions/spots/${old.id}`, { name: 'autre' })).status, 400);
});

test('réglages FSRS et recalcul des dates existantes', async () => {
  // Valeurs par défaut : 95 % et 60 jours.
  assert.deepEqual((await call('GET', '/revisions/settings')).body, { request_retention: 0.95, maximum_interval: 60 });
  assert.equal((await call('PUT', '/revisions/settings', { request_retention: 1.2, maximum_interval: 60 })).status, 400);

  const sim95 = (await call('GET', '/revisions/settings/simulate?request_retention=0.95&maximum_interval=60')).body;
  const sim90 = (await call('GET', '/revisions/settings/simulate?request_retention=0.9&maximum_interval=365')).body;
  assert.ok(Math.max(...sim95.good) <= 60);
  assert.ok(sim90.good[3] > sim95.good[3]);

  // Un spot révisé avec les anciens réglages (90 %, 365 j) reçoit une date plus proche après recalcul.
  await call('PUT', '/revisions/settings', { request_retention: 0.9, maximum_interval: 365 });
  const spot = (await call('POST', '/revisions/spots', { name: 'Recalcul test' })).body;
  for (let i = 0; i < 3; i++) await call('POST', `/revisions/spots/${spot.id}/reviews`, { rating: 4 });
  const before = (await call('GET', `/revisions/spots/${spot.id}`)).body.due_date;

  await call('PUT', '/revisions/settings', { request_retention: 0.95, maximum_interval: 60 });
  const dry = (await call('POST', '/revisions/reschedule', { dryRun: true })).body;
  const change = dry.changes.find((c) => c.id === spot.id);
  assert.equal(change.old_due, before);
  assert.ok(change.new_due < before);
  assert.equal((await call('GET', `/revisions/spots/${spot.id}`)).body.due_date, before, 'l’aperçu ne modifie rien');

  await call('POST', '/revisions/reschedule', { dryRun: false });
  const after = (await call('GET', `/revisions/spots/${spot.id}`)).body;
  assert.equal(after.due_date, change.new_due);
  assert.equal(after.reviews[0].next_due_date, change.new_due);
  // La dernière révision reste annulable.
  assert.equal((await call('DELETE', `/revisions/reviews/${after.reviews[0].id}`)).status, 204);
});
