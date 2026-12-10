// Everything the app remembers lives here, on the phone (IndexedDB).
// Stores: kv (tokens, tags, settings), cards (by key), decisions (by key).

const VERDICTS = new Set(['keep', 'reject']);

const req = (r) => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result);
  r.onerror = () => reject(r.error);
});

const done = (tx) => new Promise((resolve, reject) => {
  tx.oncomplete = () => resolve();
  tx.onerror = tx.onabort = () => reject(tx.error);
});

export async function openStore(idb = indexedDB, name = 'aigen-swipe') {
  const opening = idb.open(name, 1);
  opening.onupgradeneeded = () => {
    const db = opening.result;
    db.createObjectStore('kv');
    db.createObjectStore('cards', { keyPath: 'key' });
    db.createObjectStore('decisions', { keyPath: 'key' });
  };
  const db = await req(opening);
  const tx = (store, mode = 'readonly') => db.transaction(store, mode);

  async function allDecisions() {
    const all = await req(tx('decisions').objectStore('decisions').getAll());
    return new Map(all.map((d) => [d.key, d]));
  }

  return {
    getKv: (k) => req(tx('kv').objectStore('kv').get(k)),

    async setKv(k, v) {
      const t = tx('kv', 'readwrite');
      t.objectStore('kv').put(v, k);
      await done(t);
    },

    async replaceCards(cards) {
      const t = tx('cards', 'readwrite');
      const s = t.objectStore('cards');
      s.clear();
      for (const c of cards) s.put(c);
      await done(t);
    },

    allCards: () => req(tx('cards').objectStore('cards').getAll()),

    // Resolves only once the decision is on disk.
    async setDecision(key, verdict) {
      const t = tx('decisions', 'readwrite');
      const s = t.objectStore('decisions');
      if (verdict) s.put({ key, verdict, at: Date.now() });
      else s.delete(key);
      await done(t);
    },

    allDecisions,

    async exportProgress() {
      const decisions = {};
      for (const [key, { verdict, at }] of await allDecisions()) decisions[key] = { verdict, at };
      return { v: 1, exportedAt: new Date().toISOString(), decisions };
    },

    // Per song, whichever decision is newer wins. Returns how many were applied.
    async importProgress(doc) {
      const local = await allDecisions();
      const t = tx('decisions', 'readwrite');
      const s = t.objectStore('decisions');
      let applied = 0;
      for (const [key, d] of Object.entries(doc.decisions ?? {})) {
        if (!VERDICTS.has(d?.verdict) || typeof d.at !== 'number') continue;
        const cur = local.get(key);
        if (cur && cur.at >= d.at) continue;
        s.put({ key, verdict: d.verdict, at: d.at });
        applied++;
      }
      await done(t);
      return applied;
    },

    close: () => db.close(),
  };
}
