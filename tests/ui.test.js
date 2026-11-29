const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers');

function firstRequiredRoute(run) {
  return run("getTrackedEntries().find(e => e.grade === '5' && isRequiredRoute(e))");
}

test('Statusänderung aktualisiert Kennzahlen und Toast sofort', () => {
  const { run, $, w } = loadApp();
  let toast = '';
  w.showToast = message => { toast = message; };
  const before = Number($('#metric-done-routes').textContent);
  run(`updateEntryStatus('${firstRequiredRoute(run).id}', 'rotpunkt')`);
  assert.equal(Number($('#metric-done-routes').textContent), before + 1);
  assert.equal(toast, 'Rotpunkt eingetragen ✓');
});

test('Versuche zählen erhält die Session-Notiz', () => {
  const { run } = loadApp();
  const id = firstRequiredRoute(run).id;
  run(`changeAttempts('${id}', 1); saveAttemptNote('${id}', 'Crux links'); changeAttempts('${id}', 1)`);
  const session = run(`appState.routeEntries.find(e => e.id === '${id}').attemptLog[0]`);
  assert.equal(session.count, 2);
  assert.equal(session.notes, 'Crux links');
});

test('Zusatzrouten bieten Rotpunkt und Flash an', () => {
  const { run, w } = loadApp();
  run("appState.routeEntries.push(normalizeEntry({ name: 'Testroute', grade: '5', location: 'Fels', source: 'custom', date: '2026-11-29' })); applyFilterPreset('all')");
  const id = run("appState.routeEntries.find(e => e.name === 'Testroute').id");
  const options = [...w.document.querySelectorAll(`.status-btn[data-action="set-status"][data-entry-id="${id}"]`)].map(b => b.dataset.status);
  assert.deepEqual(options, ['open', 'toprope', 'flash', 'rotpunkt']);
});

test('Zurücksetzen leert auch das Begehungsarchiv', async () => {
  const { run } = loadApp();
  run(`updateEntryStatus('${firstRequiredRoute(run).id}', 'rotpunkt'); startNewMesoCycle()`);
  assert.ok(run('appState.profile.ascentArchive.length') > 0);
  run('showConfirmDialog = () => Promise.resolve(true); resetProgressSafely()');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.equal(run('appState.profile.ascentArchive.length'), 0);
});

test('Standard-Sortierung: neueste Routen zuerst', () => {
  const { run } = loadApp();
  const dates = [...run("getFilteredEntries().map(e => e.setDate).filter(Boolean)")];
  assert.deepEqual(dates, [...dates].sort().reverse());
});

test('Version wird aus config.js angezeigt', () => {
  const { $, run } = loadApp();
  assert.ok($('#footer-version').textContent.startsWith(run('APP_VERSION')));
});

test('Umschalt-Buttons haben aria-pressed', async () => {
  const { w } = loadApp();
  await new Promise(resolve => setTimeout(resolve, 10));
  const buttons = [...w.document.querySelectorAll('.filter-preset-btn, .grade-filter-btn')];
  assert.ok(buttons.length > 0);
  assert.ok(buttons.every(button => button.hasAttribute('aria-pressed')));
});

test('Handy-Liste: aufgeklappte Route bleibt nach Statusänderung aufgeklappt', () => {
  const { run, w } = loadApp();
  run("applyFilterPreset('all')"); // sonst verschwindet die Route nach dem Abhaken aus dem Filter „Noch offen“
  const id = firstRequiredRoute(run).id;
  assert.equal(run(`toggleRouteExpanded('${id}')`), true);
  run(`updateEntryStatus('${id}', 'toprope')`);
  const row = w.document.querySelector(`tr[data-entry-id="${id}"]`);
  assert.ok(row && row.classList.contains('is-expanded'));
  assert.ok(row.classList.contains('route-row-toprope'));
  assert.equal(run(`toggleRouteExpanded('${id}')`), false);
});

test('Geänderte Route bleibt im Filter „Noch offen“ sichtbar, bis der Filter wechselt', () => {
  const { run, w, $ } = loadApp();
  run("applyFilterPreset('projects')"); // Status „Noch offen“
  const id = firstRequiredRoute(run).id;
  const visible = () => Boolean(w.document.querySelector(`tr[data-entry-id="${id}"]`));
  assert.ok(visible());
  run(`toggleRouteExpanded('${id}'); updateEntryStatus('${id}', 'rotpunkt')`);
  assert.ok(visible(), 'nach Rotpunkt noch sichtbar');
  run(`changeAttempts('${id}', 1)`);
  assert.ok(visible(), 'nach Versuch noch sichtbar');
  assert.ok(w.document.querySelector(`tr[data-entry-id="${id}"]`).classList.contains('is-expanded'));
  const select = $('#route-status-filter');
  select.value = 'open';
  select.dispatchEvent(new w.Event('change'));
  assert.equal(visible(), false, 'nach Filterwechsel ausgeblendet');
});
