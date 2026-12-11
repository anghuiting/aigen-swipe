import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fill } from '../js/ui/dom.js';

test('fill skips null and false instead of printing "null"', () => {
  const got = [];
  const el = { replaceChildren: (...kids) => got.push(...kids) };
  assert.equal(fill(el, 'a', null, ['b', false], null), el);
  assert.deepEqual(got, ['a', 'b']);
});
