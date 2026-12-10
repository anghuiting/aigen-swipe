import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openStore } from '../js/store.js';

let n = 0;
const fresh = () => `test-db-${n++}`;
const card = (key) => ({ key, title: key });

test('kv get/set', async () => {
  const s = await openStore(indexedDB, fresh());
  assert.equal(await s.getKv('missing'), undefined);
  await s.setKv('tokens', { access: 'A' });
  assert.deepEqual(await s.getKv('tokens'), { access: 'A' });
});

test('replaceCards keeps decisions', async () => {
  const s = await openStore(indexedDB, fresh());
  await s.replaceCards([card('a'), card('b')]);
  await s.setDecision('a', 'keep');
  await s.replaceCards([card('b'), card('c')]);
  assert.deepEqual((await s.allCards()).map((c) => c.key).sort(), ['b', 'c']);
  assert.equal((await s.allDecisions()).get('a').verdict, 'keep');
});

test('decision survives reopen', async () => {
  const name = fresh();
  const s1 = await openStore(indexedDB, name);
  await s1.setDecision('a', 'reject');
  s1.close();
  const s2 = await openStore(indexedDB, name);
  const d = (await s2.allDecisions()).get('a');
  assert.equal(d.verdict, 'reject');
  assert.equal(typeof d.at, 'number');
});

test('setDecision null deletes', async () => {
  const s = await openStore(indexedDB, fresh());
  await s.setDecision('a', 'keep');
  await s.setDecision('a', null);
  assert.equal((await s.allDecisions()).has('a'), false);
});

test('export/import round-trip', async () => {
  const s1 = await openStore(indexedDB, fresh());
  await s1.setDecision('a', 'keep');
  await s1.setDecision('b', 'reject');
  const doc = await s1.exportProgress();
  assert.equal(doc.v, 1);
  assert.ok(!Number.isNaN(Date.parse(doc.exportedAt)));
  assert.deepEqual(Object.keys(doc.decisions).sort(), ['a', 'b']);

  const s2 = await openStore(indexedDB, fresh());
  assert.equal(await s2.importProgress(JSON.parse(JSON.stringify(doc))), 2);
  const got = await s2.allDecisions();
  assert.equal(got.get('a').verdict, 'keep');
  assert.equal(got.get('b').verdict, 'reject');
  assert.equal(got.get('a').at, doc.decisions.a.at);
});

test('import keeps newer local decision', async () => {
  const s = await openStore(indexedDB, fresh());
  await s.setDecision('a', 'keep');
  const localAt = (await s.allDecisions()).get('a').at;
  const applied = await s.importProgress({ v: 1, decisions: {
    a: { verdict: 'reject', at: localAt - 1000 },
    b: { verdict: 'reject', at: 1 },
  } });
  assert.equal(applied, 1);
  assert.equal((await s.allDecisions()).get('a').verdict, 'keep');

  await s.importProgress({ v: 1, decisions: { a: { verdict: 'reject', at: localAt + 1000 } } });
  assert.equal((await s.allDecisions()).get('a').verdict, 'reject');
});

test('import ignores entries with an unknown verdict', async () => {
  const s = await openStore(indexedDB, fresh());
  assert.equal(await s.importProgress({ v: 1, decisions: { a: { verdict: 'maybe', at: 5 } } }), 0);
  assert.equal((await s.allDecisions()).size, 0);
});
