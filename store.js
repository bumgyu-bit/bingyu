// 저장소: 파이어베이스(같이 쓰기) 또는 이 기기(미리보기)
import { CONFIG } from './config.js?v=8';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';

export function hashId(s) {
  let h1 = 5381, h2 = 52711;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = (h1 * 33) ^ c; h2 = (h2 * 33) ^ c;
  }
  return 'x' + (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
}

// 이메일은 깃허브에 그대로 올리지 않고 해시로만 비교해요
export async function sha256(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const isDemo = !CONFIG.firebase.apiKey;

// ───────── 미리보기(이 기기) ─────────
function localStore() {
  const K = 'gagyebu-demo-v1';
  const load = () => { try { return JSON.parse(localStorage.getItem(K)) || {}; } catch { return {}; } };
  let db = load();
  db.tx ||= {}; db.settings ||= {}; db.inbox ||= {};
  const subs = { tx: [], settings: [], inbox: [] };
  const save = () => { try { localStorage.setItem(K, JSON.stringify(db)); } catch {} };
  const emit = () => {
    subs.tx.forEach((f) => f(Object.entries(db.tx).map(([id, v]) => ({ id, ...v }))));
    subs.settings.forEach((f) => f(db.settings));
    subs.inbox.forEach((f) => f([]));
  };
  return {
    async start(onUser) { onUser({ email: 'demo', name: CONFIG.members[0]?.name || '나' }); },
    async signIn() {}, async signOut() {},
    watchTx(f) { subs.tx.push(f); setTimeout(emit); },
    watchSettings(f) { subs.settings.push(f); setTimeout(emit); },
    watchInbox(f) { subs.inbox.push(f); },
    async putTx(id, data) { id ||= 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); db.tx[id] = { ...db.tx[id], ...data }; save(); emit(); return id; },
    async putMany(list) { list.forEach(({ id, data }) => { if (!db.tx[id]) db.tx[id] = data; }); save(); emit(); },
    async delTx(id) { delete db.tx[id]; save(); emit(); },
    async putSettings(p) { db.settings = { ...db.settings, ...p }; save(); emit(); },
    async getInboxKey() { return db.inboxKey || ''; },
    async setInboxKey(k) { db.inboxKey = k; save(); },
    async delInbox() {},
  };
}

// ───────── 파이어베이스 ─────────
function firebaseStore() {
  let fs, A, F, db, auth;
  const ready = (async () => {
    const [appM, authM, fsM] = await Promise.all([
      import(FB + 'firebase-app.js'), import(FB + 'firebase-auth.js'), import(FB + 'firebase-firestore.js'),
    ]);
    A = authM; F = fsM;
    const app = appM.initializeApp(CONFIG.firebase);
    auth = A.getAuth(app);
    try { db = F.initializeFirestore(app, { localCache: F.persistentLocalCache() }); }
    catch { db = F.getFirestore(app); }
  })();

  return {
    async start(onUser) {
      await ready;
      A.getRedirectResult(auth).catch(() => {});
      A.onAuthStateChanged(auth, async (u) => {
        if (!u) return onUser(null);
        const em = (u.email || '').toLowerCase();
        const h = await sha256(em);
        const m = CONFIG.members.find((x) => (x.emailHash && x.emailHash === h) || (x.email && x.email.toLowerCase() === em));
        onUser({ email: u.email, name: m ? m.name : null });
      });
    },
    async signIn() {
      await ready;
      const p = new A.GoogleAuthProvider();
      p.setCustomParameters({ prompt: 'select_account' });
      // Claude 앱 안의 브라우저 등 팝업이 안 뜨는 곳에서는 페이지 이동 방식으로 로그인
      if (/Claude\/|Electron|; wv\)/.test(navigator.userAgent) || matchMedia('(display-mode: standalone)').matches) {
        return A.signInWithRedirect(auth, p);
      }
      try { await A.signInWithPopup(auth, p); }
      catch (e) {
        if (/popup|cancelled|operation-not-supported/i.test(e.code || '')) await A.signInWithRedirect(auth, p);
        else throw e;
      }
    },
    async signOut() { await ready; await A.signOut(auth); },
    watchTx(f) { F.onSnapshot(F.collection(db, 'tx'), (s) => f(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => console.error(e)); },
    watchSettings(f) { F.onSnapshot(F.doc(db, 'settings', 'main'), (s) => f(s.data() || {}), (e) => console.error(e)); },
    watchInbox(f) { F.onSnapshot(F.collection(db, 'inbox'), (s) => f(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => console.error(e)); },
    async putTx(id, data) {
      if (id) { await F.setDoc(F.doc(db, 'tx', id), data, { merge: true }); return id; }
      const r = await F.addDoc(F.collection(db, 'tx'), data); return r.id;
    },
    async putMany(list) {
      for (let i = 0; i < list.length; i += 400) {
        const b = F.writeBatch(db);
        list.slice(i, i + 400).forEach(({ id, data }) => b.set(F.doc(db, 'tx', id), data, { merge: true }));
        await b.commit();
      }
    },
    async delTx(id) { await F.deleteDoc(F.doc(db, 'tx', id)); },
    async putSettings(p) { await F.setDoc(F.doc(db, 'settings', 'main'), p, { merge: true }); },
    async getInboxKey() { const s = await F.getDoc(F.doc(db, 'config', 'inbox')); return s.exists() ? s.data().key : ''; },
    async setInboxKey(k) { await F.setDoc(F.doc(db, 'config', 'inbox'), { key: k }); },
    async delInbox(id) { await F.deleteDoc(F.doc(db, 'inbox', id)); },
  };
}

export const store = isDemo ? localStore() : firebaseStore();
