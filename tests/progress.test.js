import { test } from 'node:test';
import assert from 'node:assert/strict';
import { progressFile, readProgressFile } from '../js/progress.js';

const doc = { v: 1, exportedAt: '2026-12-10T12:00:00Z', decisions: { k1: { verdict: 'keep', at: 1 } } };

test('progressFile names by date', async () => {
  const f = progressFile(doc);
  assert.equal(f.name, 'aigen-swipe-progress-2026-12-10.json');
  assert.equal(f.type, 'application/json');
  assert.deepEqual(JSON.parse(await f.text()), doc);
});

test('readProgressFile reads back an exported file', async () => {
  assert.deepEqual(await readProgressFile(progressFile(doc)), doc);
});

test('readProgressFile rejects wrong version', async () => {
  const bad = new File([JSON.stringify({ v: 2, decisions: {} })], 'x.json');
  await assert.rejects(readProgressFile(bad), /不是这个 App 的进度文件/);
});

test('readProgressFile rejects non-JSON', async () => {
  await assert.rejects(readProgressFile(new File(['hello'], 'x.json')), /不是这个 App 的进度文件/);
});
