// Lädt die App wie im Browser (klassische Script-Tags, gemeinsamer globaler Scope)
// in jsdom. Externe Ressourcen werden nicht geladen; Firebase kann per Fake ersetzt werden.
const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const ROOT = path.resolve(__dirname, '..');
const APP_SCRIPTS = [
  'tivoli-routes-data.js', 'data/latest-route-sync.js', 'config.js', 'utils.js', 'routes.js', 'state.js',
  'storage.js', 'auth.js', 'stats.js', 'ui.js', 'route-sync.js', 'app.js'
];

function loadApp({ storage = {}, firebase = null } = {}) {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8')
    .replace(/<script[^>]*src=[^>]*><\/script>/g, '')
    .replace(/<link[^>]+stylesheet[^>]*>/g, '');
  const dom = new JSDOM(html, { runScripts: 'dangerously', url: 'https://example.test/' });
  const w = dom.window;
  Object.entries(storage).forEach(([key, value]) => w.localStorage.setItem(key, value));
  w.matchMedia = () => ({ matches: false });
  w.requestAnimationFrame = () => 0;
  w.CSS = { escape: value => value };
  w.errors = [];
  w.console.error = (...args) => w.errors.push(args.join(' '));
  w.console.info = () => {};
  w.console.warn = () => {};
  const fb = firebase ? installFakeFirebase(w) : null;
  for (const file of APP_SCRIPTS) {
    const script = w.document.createElement('script');
    script.textContent = fs.readFileSync(path.join(ROOT, file), 'utf8');
    w.document.body.appendChild(script);
  }
  return { w, fb, $: selector => w.document.querySelector(selector), run: code => w.eval(code) };
}

// Minimaler Ersatz für die Firebase-Compat-API (Auth + ein Firestore-Dokument).
function installFakeFirebase(w) {
  const state = { writes: [], readMode: 'fail', cloud: null, authCallback: null };
  const docRef = {
    async get() {
      if (state.readMode === 'fail') throw Object.assign(new Error('offline'), { code: 'unavailable' });
      return { exists: Boolean(state.cloud), data: () => JSON.parse(JSON.stringify(state.cloud)) };
    },
    async set(data) { state.writes.push(JSON.parse(JSON.stringify(data))); }
  };
  const db = { collection: () => ({ doc: () => ({ collection: () => ({ doc: () => docRef }) }) }) };
  const auth = {
    getRedirectResult: async () => null,
    onAuthStateChanged: callback => { state.authCallback = callback; },
    setPersistence: async () => {},
    signOut: async () => { await state.authCallback(null); }
  };
  w.firebase = {
    apps: [],
    initializeApp() { this.apps.push({}); },
    auth: Object.assign(() => auth, {
      GoogleAuthProvider: function GoogleAuthProvider() { this.setCustomParameters = () => {}; },
      Auth: { Persistence: { LOCAL: 1 } }
    }),
    firestore: Object.assign(() => db, { FieldValue: { serverTimestamp: () => 'TS' } })
  };
  state.login = async uid => { await state.authCallback({ uid, displayName: 'Test' }); await wait(30); };
  return state;
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Länger als die Entprellung des Cloud-Schreibens (1,5 s).
const waitForCloudWrite = () => wait(1700);

module.exports = { loadApp, wait, waitForCloudWrite, ROOT };
