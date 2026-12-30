/* Almacenamiento local (IndexedDB). Nada sale de esta computadora. */
(function () {
  'use strict';
  const T = ['boards', 'cases', 'sales', 'requests', 'reports', 'feedback', 'contribs', 'kv'];
  let db = null; const mem = {}; T.forEach(t => { mem[t] = new Map(); });
  const wrap = q => new Promise((ok, bad) => { q.onsuccess = () => ok(q.result); q.onerror = () => bad(q.error); });

  const Store = {
    persistent: false,
    async open() {
      try {
        const q = indexedDB.open('placalab', 3);
        q.onupgradeneeded = () => T.forEach(t => { if (!q.result.objectStoreNames.contains(t)) q.result.createObjectStore(t, { keyPath: 'id' }); });
        db = await wrap(q); this.persistent = true;
        for (const t of T) (await wrap(db.transaction(t).objectStore(t).getAll())).forEach(r => mem[t].set(r.id, r));
      } catch (e) { console.warn('Sin almacenamiento permanente', e); }
    },
    all: t => [...mem[t].values()],
    get: (t, id) => mem[t].get(id),
    async put(t, r) {
      if (db) { const tx = db.transaction(t, 'readwrite'); tx.objectStore(t).put(r); await new Promise((ok, bad) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => bad(tx.error || new Error('No se pudo guardar')); }); }
      mem[t].set(r.id, r); return r;
    },
    async del(t, id) {
      if (db) await wrap(db.transaction(t, 'readwrite').objectStore(t).delete(id));
      mem[t].delete(id);
    },
    uid: () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 16)
  };
  window.Store = Store;
})();
