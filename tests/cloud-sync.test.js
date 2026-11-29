const test = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, wait, waitForCloudWrite } = require('./helpers');

test('Nach Lesefehler wird nicht in die Cloud geschrieben, nach „online“ zusammengeführt', async () => {
  const { w, fb, run } = loadApp({ firebase: true });
  await fb.login('u1');
  assert.equal(run('appState.cloudReady'), false);
  const [a, b] = run('HALL_ROUTE_ENTRIES.slice(0, 2).map(e => e.id)');
  run(`updateEntryStatus('${a}', 'rotpunkt')`);
  await waitForCloudWrite();
  assert.equal(fb.writes.length, 0, 'kein Cloud-Write ohne gelesenen Cloud-Stand');

  const base = run(`appState.routeEntries.find(e => e.id === '${b}')`);
  fb.cloud = { entries: [{ ...base, status: 'done', ascentType: 'flash', updatedAt: Date.now() - 60000 }], profile: { startGrade: '5', currentCycle: 2 } };
  fb.readMode = 'ok';
  w.dispatchEvent(new w.Event('online'));
  await waitForCloudWrite();
  const last = fb.writes.at(-1);
  assert.equal(last.entries.find(e => e.id === a).ascentType, 'rotpunkt');
  assert.equal(last.entries.find(e => e.id === b).ascentType, 'flash');
  assert.equal(last.profile.currentCycle, 2);
});

test('Schnelle Änderungen ergeben einen Cloud-Write', async () => {
  const { fb, run } = loadApp({ firebase: true });
  fb.readMode = 'ok';
  await fb.login('u1');
  await waitForCloudWrite();
  const before = fb.writes.length;
  const id = run('HALL_ROUTE_ENTRIES[0].id');
  run(`changeAttempts('${id}', 1); changeAttempts('${id}', 1); changeAttempts('${id}', 1)`);
  await wait(50);
  assert.equal(fb.writes.length, before);
  await waitForCloudWrite();
  assert.equal(fb.writes.length, before + 1);
});

test('Abmelden: ausstehende Änderung wird geschrieben, Daten optional vom Gerät entfernt', async () => {
  const { w, fb, run, $ } = loadApp({ firebase: true });
  fb.readMode = 'ok';
  await fb.login('u1');
  await waitForCloudWrite();
  const id = run('HALL_ROUTE_ENTRIES[0].id');
  run(`updateEntryStatus('${id}', 'toprope')`);
  const signOut = w.signOut();
  await wait(30);
  assert.ok(fb.writes.at(-1).entries.some(e => e.id === id && e.status === 'done'));
  assert.equal($('#confirm-cancel').textContent, 'Auf Gerät behalten');
  $('#confirm-ok').click();
  await signOut;
  await wait(30);
  assert.equal(run(`appState.routeEntries.some(e => e.id === '${id}' && e.status === 'done')`), false);
});
