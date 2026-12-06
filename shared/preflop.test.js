import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allSpots, endsHand, options, replay, spotName } from './preflop.js';

test('chaque spot de l’arbre a un nom unique', () => {
  for (const format of ['HU', '3max']) {
    const names = allSpots(format).map((s) => s.name);
    assert.equal(new Set(names).size, names.length, format);
  }
});

test('noms et actions possibles', () => {
  assert.equal(spotName('3max', []), '3max · BTN open');
  assert.equal(spotName('3max', [{ pos: 'BTN', action: 'raise' }, { pos: 'SB', action: 'allin' }, { pos: 'BB', action: 'fold' }]), '3max · BTN vs SB all-in');
  assert.equal(spotName('3max', [{ pos: 'BTN', action: 'raise' }, { pos: 'SB', action: 'call' }, { pos: 'BB', action: 'allin' }]), '3max · BTN vs BB all-in (SB call)');
  assert.equal(spotName('3max', [{ pos: 'BTN', action: 'fold' }, { pos: 'SB', action: 'limp' }]), '3max · BB vs SB limp');
  // BB face à un limp : check, iso ou all-in (pas de fold).
  assert.deepEqual(options(replay('HU', [{ pos: 'SB', action: 'limp' }])).map((o) => o.label), ['Check', 'Iso', 'All-in']);
  // Face à un 3bet : plus de raise, seulement fold / call / all-in.
  assert.deepEqual(options(replay('HU', [{ pos: 'SB', action: 'raise' }, { pos: 'BB', action: 'raise' }])).map((o) => o.label), ['Fold', 'Call', 'All-in']);
  assert.equal(endsHand('HU', [{ pos: 'SB', action: 'raise' }], { pos: 'BB', action: 'call' }), true);
});
