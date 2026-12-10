import { test } from 'node:test';
import assert from 'node:assert/strict';
import { aigenName } from '../js/naming.js';
import { AIGEN_RE } from '../js/config.js';

test('aigenName uppercases and wraps', () => {
  assert.equal(aigenName('rnb'), 'AIGEN[RNB]');
  assert.equal(aigenName('  华语抒情 '), 'AIGEN[华语抒情]');
  assert.equal(aigenName('chill   vibes'), 'AIGEN[CHILL VIBES]');
  assert.ok(AIGEN_RE.test(aigenName('x')));
});

test('aigenName rejects empty names and brackets', () => {
  assert.throws(() => aigenName('  '), /empty/);
  assert.throws(() => aigenName('a[b]'), /brackets/);
  assert.throws(() => aigenName('x]'), /brackets/);
});
