import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planAdditions } from '../js/save.js';

const card = (key, uri, trackIds) => ({ key, uri, trackIds });

test('skips tracks already in playlist and duplicate selections', () => {
  const cards = [
    card('k1', 'spotify:track:t1', ['t1']),
    card('k2', 'spotify:track:t2', ['t2', 't2b']), // another version already in the playlist
    card('k3', 'spotify:track:t3', ['t3']),
    card('k3', 'spotify:track:t3', ['t3']), // selected twice
  ];
  assert.deepEqual(planAdditions(cards, new Set(['t2b'])), ['spotify:track:t1', 'spotify:track:t3']);
});

test('nothing to add when everything is already there', () => {
  assert.deepEqual(planAdditions([card('k1', 'spotify:track:t1', ['t1'])], new Set(['t1'])), []);
});
