const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers');

test('Hallenrouten werden geladen und haben eindeutige IDs', () => {
  const { run } = loadApp();
  const ids = run('HALL_ROUTE_ENTRIES.map(entry => entry.id)');
  assert.ok(ids.length >= 50);
  assert.equal(new Set(ids).size, ids.length);
});

test('Französische Grade nach gängiger Umrechnung', () => {
  const { w } = loadApp();
  const expected = { '5': '5a+', '6': '5c', '6+': '6a', '7': '6b', '7+/8-': '6c', '8': '7a', '8+/9-': '7b', '9': '7c' };
  for (const [uiaa, french] of Object.entries(expected)) assert.equal(w.toFrenchGrade(uiaa), french, uiaa);
});

test('Fallback-ID ohne Link ist stabil und unabhängig von der Position', () => {
  const { w } = loadApp();
  const row = { location: '12.1', name: 'Grüne Hölle', set_at: '2026-11-02 12:00:00 UTC' };
  assert.equal(w.buildHallRouteId(row), 'hall-12-1-grune-holle-2026-11-02');
  assert.equal(w.buildHallRouteId(row), w.buildHallRouteId({ ...row }));
});

test('Empore-Routen sind optional und zählen nicht für die Freischaltung', () => {
  const { run } = loadApp();
  run(`appState.routeEntries = appState.routeEntries.map(e =>
    e.grade === '5' && !isOptionalRoute(e) ? { ...e, status: 'done', ascentType: 'rotpunkt' } : e); renderApp()`);
  assert.equal(run('getComputedState().progressState.current.grade'), '6');
  run("appState.profile.includeEmpore = false");
  assert.equal(run('getTrackedEntries().filter(isEmporeRoute).length'), 0);
});

test('Zusammenführen: pro Route gewinnt der neuere Stand', () => {
  const { w, run } = loadApp();
  const now = Date.now();
  const [a, b, c] = run('appState.routeEntries.slice(0, 3)');
  const local = [{ ...a, status: 'done', ascentType: 'rotpunkt', updatedAt: now - 1000 }, b, { ...c, status: 'open', updatedAt: now }];
  const cloud = [{ ...b, status: 'done', ascentType: 'flash', updatedAt: now - 5000 }, { ...c, status: 'done', ascentType: 'toprope', updatedAt: now - 5000 }];
  const merged = w.mergeEntriesByUpdatedAt(cloud, local);
  const byId = id => merged.find(entry => entry.id === id);
  assert.equal(byId(a.id).ascentType, 'rotpunkt');
  assert.equal(byId(b.id).ascentType, 'flash');
  assert.equal(byId(c.id).status, 'open');
});

test('Abgebaute Routen: nur mit Aktivität archiviert, Archiv wird angezeigt', () => {
  const make = (id, extra) => ({ id, name: 'Alt ' + id, grade: '6', rawDifficulty: '6+', source: 'hall', status: 'open',
    location: 'Sportklettern Empore · Empore · Linie 40.1', link: 'https://www.8a.nu/x#route-' + id, updatedAt: 1, ...extra });
  const routes = [make('r1', { status: 'done', ascentType: 'flash', date: '2026-10-02' }),
    make('r2', { attemptLog: [{ date: '2026-10-05', count: 3 }] }), make('r3', {})];
  const profile = { startGrade: '5', redpointMaxGrade: '7', currentCycle: 1, ascentArchive: [], tablePrefs: {},
    routeArchive: [{ id: 'leer', archivedAt: '2026-09-01T00:00:00Z', route: make('leer', {}) }] };
  const { run, w } = loadApp({ storage: {
    'jdavRotpunkt.routes': JSON.stringify(routes),
    'jdavRotpunkt.profile': JSON.stringify(profile),
    'jdavRotpunkt.meta': JSON.stringify({ version: 7 })
  } });
  assert.deepEqual([...run('appState.profile.routeArchive.map(r => r.id).sort()')], ['r1', 'r2']);
  assert.equal(run('appState.routeEntries.some(e => e.id === "r1")'), false);
  const rows = [...w.document.querySelectorAll('#status-stats-panel .archive-section tbody tr')].map(row => row.textContent);
  assert.equal(rows.length, 2);
  assert.ok(rows.some(text => text.includes('Flash')));
  assert.ok(rows.some(text => text.includes('Versucht (3×)')));
});
