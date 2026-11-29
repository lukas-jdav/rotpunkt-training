# Rotpunkt-Training — Projektregeln für Claude

## Projektcharakter

- Die App ist ein **privates Projekt von Lukas** und wird nicht im Namen der JDAV, des DAV oder der Sektion Aachen erstellt.
- In UI-Texten, Seitentiteln, Doku und Commit-Nachrichten keine Vereins- oder Sektionsbezeichnungen verwenden.
- Ausgenommen sind technische Bezeichner, die sich ohne Datenverlust nicht ändern lassen: GitHub-Account `lukas-jdav`, Firebase-Projekt `jdav-rotpunkt-training`, localStorage-Schlüssel `jdavRotpunkt.*`.

## Git-Workflow

- Für normale manuelle Entwicklungsarbeit gilt: Änderungen direkt auf `main` committen und pushen, sofern Lukas nichts anderes anweist.
- **Keine Pull Requests als Standardweg erstellen**, weil automatische Codex Reviews im Repository unerwünscht sind.
- **Keine Codex Reviews anfordern oder triggern**: nicht `@codex review` kommentieren, keine Codex-Reviewer anfragen und keine PRs nur zur Review-Erzeugung öffnen.
- Wenn ausnahmsweise ein PR nötig ist, vorher mit Lukas abstimmen und sicherstellen, dass kein Codex Review ausgelöst werden soll.
- **`main` bleibt der stabile Stand** für die App.
- Keine gemischten Sammel-Änderungen in einem Commit.

### Ausnahme: automatischer Tivoli-Sync

- Der tägliche Tivoli-Routenabgleich läuft über GitHub Actions.
- Dieser Workflow darf Änderungen an `tivoli-routes-data.js` und den CSV-Snapshots **direkt nach `main` committen**, wenn sich die öffentliche Quelle geändert hat.
- Die App darf diesen GitHub-Workflow zusätzlich manuell auslösen.
- Diese Ausnahme gilt nur für den automatisierten Routendaten-Sync, nicht für normale Feature-, UI- oder Refactor-Arbeit.

## Technischer Stack

- Vanilla JS, keine Build-Tools, keine Module — klassische `<script>`-Tags
- Globaler Scope: Reihenfolge der Script-Tags in `index.html` ist funktional relevant
- Firebase Auth + Firestore für Cloud-Sync (optional, funktioniert auch rein lokal)
- GitHub Pages deployed automatisch von `main`

## UI-Qualität

- Jede UI- oder CSS-Änderung muss in Light Mode und Dark Mode lesbar bleiben.
- Bei Dark-Mode-Styles keine hell klingenden Variablennamen blind als Textfarbe verwenden: `--gray-50` ist im Dark Theme ein dunkler Hintergrundwert, nicht heller Text.
- Für Text im Dark Mode bevorzugt `--gray-800`, `--gray-600` oder bewusst gesetzte helle Farben verwenden und neue Hinweis-/Kartenkomponenten explizit gegen dunkle Hintergründe prüfen.

## Dateistruktur

```
index.html          App-Einstiegspunkt
styles.css          Gesamtes CSS
config.js           APP_CONFIG, APP_VERSION, APP_BUILD_DATE, Icons
utils.js            Pure Hilfsfunktionen
routes.js           Routen-Parsing, Business-Logik, getComputedState()
state.js            appState, FIREBASE_STATE, ui DOM-Cache
storage.js          localStorage + Firestore-Sync
auth.js             Firebase Auth
stats.js            Statistik-Berechnung + Render
ui.js               Alle render*-Funktionen, appendEntryRow()
route-sync.js       Manueller Start des Routen-Sync-Workflows über die GitHub-API
app.js              init(), bindEvents(), Event-Handler
tivoli-routes-data.js   Rohdaten der Hallenkletterrouten (CSV als JS-Konstante)
fonts/              IBM Plex Sans als woff2 (lokal, keine Google Fonts)
vendor/firebase/    Firebase-Compat-SDK 10.12.2 (lokal, kein gstatic.com)
tests/              Tests mit node:test + jsdom (lädt die App wie im Browser)
package.json        Nur für die Tests (jsdom), kein Build-Schritt für die App
```

Beim Seitenaufruf sollen keine Verbindungen zu Drittanbietern entstehen. Neue Schriften,
Bibliotheken oder Bilder werden deshalb lokal ins Repo gelegt, nicht per CDN eingebunden.

## Tests

- Vor jedem Push `npm test` ausführen (einmalig `npm install` für jsdom).
- Neue Logik in `routes.js`, `storage.js` oder `auth.js` bekommt einen Test in `tests/`.
- `tests/helpers.js` lädt die App-Skripte in der Reihenfolge aus `index.html` und bietet einen Fake für Firebase.
- Es gibt bewusst keinen Test-Workflow in GitHub Actions (siehe CI / Deployment).

## CI / Deployment

- GitHub Pages deployed **automatisch von `main`** — kein separater `deploy.yml`-Workflow nötig oder erwünscht.
- **Kein PR-Preview-Workflow** hinzufügen: Die `rossjrw/pr-preview-action` und ähnliche Actions setzen einen `gh-pages`-Branch als Deployment-Quelle voraus, was mit dem aktuellen Setup (Deployment direkt von `main`) inkompatibel ist.
- Die einzige erlaubte Workflow-Datei in `.github/workflows/` ist `sync-tivoli-routes.yml`.

## Versionierung

- Version und Datum in `config.js` (`APP_VERSION`, `APP_BUILD_DATE`) pflegen
- In `index.html` das `?v=` an `styles.css` und den App-Skripten auf die neue Version setzen (Cache-Busting nach Deploy)
- Footer und „Aktuelle Version“ werden aus `APP_VERSION`/`APP_BUILD_DATE` gerendert (nicht manuell anpassen)
- Changelog-Eintrag in der "Version & Verlauf"-Karte im Settings-Modal (`index.html`)
