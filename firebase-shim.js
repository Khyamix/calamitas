/* Calamitas — camada de banco para o site próprio.
   Imita a interface que o app usava (claude.use('db'|'user'|'room')) em cima do Firebase:
   Firestore para dados e tempo real, Authentication anônima para identificar cada navegador.
   Preencha firebase-config.js com os dados do seu projeto. */
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc as fdoc, collection as fcol, getDoc, setDoc, updateDoc, deleteDoc, onSnapshot, getDocs, runTransaction } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';
import { FIREBASE_CONFIG } from './firebase-config.js';

const app = initializeApp(FIREBASE_CONFIG);
const auth = getAuth(app);
const fs = getFirestore(app);
const ready = new Promise((res) => {
  onAuthStateChanged(auth, (u) => { if (u) res(u); });
  signInAnonymously(auth).catch((e) => { console.error('login anônimo falhou', e); res(null); });
});
const err = (e) => ({ code: e && e.code === 'permission-denied' ? 'invalid_argument' : (e && e.code) || 'unavailable', message: (e && e.message) || String(e) });
// O Firestore não aceita listas dentro de listas (o tabuleiro é uma). Cada documento é guardado como texto JSON.
const enc = (d) => ({ __j: JSON.stringify(d), at: Date.now() });
const dec = (v) => (v && typeof v.__j === 'string' ? JSON.parse(v.__j) : v);
const wrapSnap = (s) => ({ id: s.id, exists: s.exists(), data: () => (s.exists() ? dec(s.data()) : undefined), metadata: { fromCache: s.metadata.fromCache, hasPendingWrites: s.metadata.hasPendingWrites } });
// caminhos "data/users/<id>" do app viram "users/<id>/decks"
const mapPath = (p) => p.replace(/^data\/users\/([^/]+)/, 'users/$1/decks');
function docRef(path) {
  const r = fdoc(fs, mapPath(path));
  return {
    id: r.id, path,
    get: async () => { try { return wrapSnap(await getDoc(r)); } catch (e) { throw err(e); } },
    set: async (d) => { try { await setDoc(r, enc(d)); } catch (e) { throw err(e); } },
    update: async (d) => { try { const s = await getDoc(r); if (!s.exists()) throw { code: 'invalid_argument', message: 'documento não existe' }; await setDoc(r, enc(Object.assign(dec(s.data()), d))); } catch (e) { throw e && e.code === 'invalid_argument' ? e : err(e); } },
    delete: async () => { try { await deleteDoc(r); } catch (e) { throw err(e); } },
    acquire: async ({ holder, ttlMs = 30000 }) => {
      const lr = fdoc(fs, 'leases', r.path.replace(/\//g, '__'));
      try {
        return await runTransaction(fs, async (t) => {
          const s = await t.get(lr); const now = Date.now();
          if (s.exists() && s.data().holder !== holder && s.data().until > now) return { acquired: false };
          t.set(lr, { holder, until: now + ttlMs }); return { acquired: true, holder };
        });
      } catch (e) { throw err(e); }
    },
    onSnapshot: (next, error) => onSnapshot(r, { includeMetadataChanges: false }, (s) => next(wrapSnap(s)), (e) => error && error(err(e))),
    collection: (c) => colRef(path + '/' + c),
  };
}
function colRef(path) {
  const r = fcol(fs, mapPath(path));
  const wrapQ = (q) => ({ docs: q.docs.map(wrapSnap), size: q.size, empty: q.empty, metadata: { fromCache: q.metadata.fromCache }, docChanges: () => [] });
  return {
    path, doc: (id) => docRef(path + '/' + (id || Math.random().toString(36).slice(2))),
    get: async () => { try { return wrapQ(await getDocs(r)); } catch (e) { throw err(e); } },
    onSnapshot: (next, error) => onSnapshot(r, (q) => next(wrapQ(q)), (e) => error && error(err(e))),
    where() { return this; }, orderBy() { return this; }, limit() { return this; },
  };
}
const db = { doc: docRef, collection: colRef };
const user = {
  id: async () => { const u = await ready; return u ? u.uid : null; },
  isOwner: async () => false, canEdit: async () => false, can: async () => true,
};
window.claude = { __real: true, use: async (name) => { const u = await ready; if (!u) return null; return name === 'db' ? db : name === 'user' ? user : null; } };
window.dispatchEvent(new Event('calamitas-db-ready'));
