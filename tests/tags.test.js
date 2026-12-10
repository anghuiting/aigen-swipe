import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { decryptTags } from '../js/tags.js';

// Made by the private Python encrypter (synthetic data, password "fixture-password").
const fixture = JSON.parse(readFileSync(new URL('./fixtures/tags.enc.json', import.meta.url), 'utf8'));

test('decrypts python fixture', async () => {
  assert.deepEqual(await decryptTags(fixture, 'fixture-password'), {
    v: 1, generated: '2000-01-01', artists: { a1: { lang: '英文', styles: ['流行'], unsure: false } },
  });
});

test('wrong password rejects with WrongPassword', async () => {
  await assert.rejects(decryptTags(fixture, 'nope'), (e) => e.name === 'WrongPassword');
});

test('unknown format is rejected', async () => {
  await assert.rejects(decryptTags({ ...fixture, v: 2 }, 'fixture-password'), /格式/);
});
