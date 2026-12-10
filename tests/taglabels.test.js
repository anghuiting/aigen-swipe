import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tagLabels } from '../js/ui/dom.js';

const card = { primaryArtistId: 'a1' };

test('no tags loaded yet → no chips', () => {
  assert.deepEqual(tagLabels(card, null), []);
});

test('tagged artist → language then styles', () => {
  assert.deepEqual(tagLabels(card, { artists: { a1: { lang: '英文', styles: ['R&B', '流行'], unsure: false } } }), ['英文', 'R&B', '流行']);
});

test('unsure artist gets 不确定', () => {
  assert.deepEqual(tagLabels(card, { artists: { a1: { lang: '其他', styles: [], unsure: true } } }), ['其他', '不确定']);
});

test('artist missing from loaded tags → 未标', () => {
  assert.deepEqual(tagLabels(card, { artists: {} }), ['未标']);
});
