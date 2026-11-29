const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { ROOT } = require('./helpers');

// Baut aus den aktuellen Routendaten eine Seite im 8a.nu-Format (__NUXT_DATA__) nach.
function buildPage(extraRoutes = []) {
  const window = {};
  new Function('window', fs.readFileSync(path.join(ROOT, 'tivoli-routes-data.js'), 'utf8'))(window);
  const lines = window.TIVOLI_ROUTE_CSV.trim().split('\n').slice(2);
  const headers = 'location,difficulty,color_1,color_2,name,notes,set_at,link,web_link,mobile_link,routesetter,area,sector'.split(',');
  const parse = line => { const values = []; let current = ''; let quoted = false;
    for (let i = 0; i < line.length; i += 1) { const ch = line[i];
      if (ch === '"') { if (quoted && line[i + 1] === '"') { current += '"'; i += 1; } else quoted = !quoted; continue; }
      if (ch === ',' && !quoted) { values.push(current); current = ''; continue; } current += ch; }
    values.push(current); return values; };
  const payload = [{ pinia: 1 }, { gymZlaggables: 2 }, { routes: 3 }, []];
  const add = row => {
    const id = (row.web_link.match(/\/(\d+)\/ascents/) || [])[1] || '';
    payload.push({ route_card_label: row.location, difficulty: row.difficulty, name: row.name, notes: row.notes,
      color_1: row.color_1, color_2: row.color_2, set_at: row.set_at.replace(' UTC', 'Z').replace(' ', 'T'), id: String(id),
      web_link: row.web_link, parent_name: row.area + ', ' + row.sector,
      route_setter: row.routesetter.trim() && row.routesetter.trim() !== 'N/A' ? { name: row.routesetter } : null });
    payload[3].push(payload.length - 1);
  };
  lines.forEach(line => add(Object.fromEntries(headers.map((h, i) => [h, parse(line)[i] || '']))));
  extraRoutes.forEach(add);
  return `<html><head><script type="application/json" id="__NUXT_DATA__">${JSON.stringify(payload)}</script></head></html>`;
}

function runSync(dir, page) {
  const file = path.join(dir, 'seite.html');
  fs.writeFileSync(file, page);
  return execFileSync(process.execPath, ['--import', './scripts/sync-tivoli-globals.mjs', 'scripts/sync-tivoli-routes.mjs', '--from-file', file],
    { cwd: dir, encoding: 'utf8' });
}

function copyRepo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rotpunkt-sync-'));
  for (const item of ['scripts', 'data', 'tivoli-routes-data.js']) fs.cpSync(path.join(ROOT, item), path.join(dir, item), { recursive: true });
  return dir;
}

test('Import der unveränderten Halle ändert keine Routendaten', () => {
  const dir = copyRepo();
  const output = runSync(dir, buildPage());
  assert.match(output, /Neu: 0 \| Geändert: 0 \| Entfernt: 0/);
  assert.doesNotMatch(output, /tivoli-routes-data\.js/);
});

test('Sonderzeichen im Routennamen kommen unverändert an', () => {
  const dir = copyRepo();
  const name = 'Back`tick ${x} C:\\Pfad "Zitat", Komma';
  runSync(dir, buildPage([{ location: '99.9', difficulty: '6', name, notes: '', color_1: '#ff0000', color_2: '',
    set_at: '2026-11-28 10:00:00 UTC', web_link: 'https://www.8a.nu/gyms/badminton-kletterhalle-tivoli/zlaggables/sportclimbing/999999/ascents',
    area: 'Sportklettern Erdgeschoß', sector: 'Main Wall', routesetter: 'Test' }]));
  const window = {};
  new Function('window', fs.readFileSync(path.join(dir, 'tivoli-routes-data.js'), 'utf8'))(window);
  const line = window.TIVOLI_ROUTE_CSV.split('\n').find(row => row.startsWith('99.9'));
  assert.ok(line.includes('"Back`tick ${x} C:\\Pfad ""Zitat"", Komma"'));
});

test('Eine Seite ohne Routen bricht den Import ab', () => {
  const dir = copyRepo();
  assert.throws(() => runSync(dir, '<html>Just a moment...</html>'));
});
