import { test } from 'node:test';
import assert from 'node:assert/strict';
import { redirectUri, AIGEN_RE, LANGS, STYLES } from '../js/config.js';

test('redirectUri strips index.html and keeps the folder', () => {
  assert.equal(redirectUri({ origin: 'https://anghuiting.github.io', pathname: '/aigen-swipe/index.html' }), 'https://anghuiting.github.io/aigen-swipe/');
  assert.equal(redirectUri({ origin: 'http://127.0.0.1:8000', pathname: '/' }), 'http://127.0.0.1:8000/');
});

test('AIGEN_RE matches only AIGEN[...] with a non-empty name', () => {
  assert.ok(AIGEN_RE.test('AIGEN[RNB]'));
  assert.ok(!AIGEN_RE.test('AIGEN[]'));
  assert.ok(!AIGEN_RE.test('rnb'));
});

test('tag vocabulary matches the spec exactly', () => {
  assert.deepEqual(LANGS, ['华语', '粤语', '英文', '韩文', '日文', '泰语', '其他']);
  assert.deepEqual(STYLES, ['流行', 'R&B', '嘻哈', '摇滚·独立', '民谣·唱作', '电子·舞曲', '古风', '原声带', '爵士·灵魂', '纯音乐']);
});
