# JDAV Aachen Rotpunkt-Trainings-App

Statische Web-App fuer das Rotpunkt-Trainingskonzept der JDAV Aachen.

## Lokal oeffnen

Die App kann direkt im Browser ueber `index.html` geoeffnet werden.

## Projektstruktur

- `index.html` startet die App fuer GitHub Pages und lokal.
- `legacy-redirect.html` ist ein Alt-Link und leitet auf die aktuelle App in `index.html` weiter.
- `tivoli-routes-data.js` enthaelt die Routendaten.
- `data/latest-route-sync.json` und `data/latest-route-sync.js` enthalten die letzte Route-Aenderung als Feed fuer App-Benachrichtigungen.
- `data/snapshots/` enthaelt die datierten CSV-Snapshots der letzten Tivoli-Imports.
- `scripts/sync-tivoli-routes.mjs` synchronisiert die Tivoli-Routen aus der oeffentlichen 8a.nu-Topo-Seite.

## Routen-Sync

Die Routendaten koennen mit Node aktualisiert werden:

`node scripts/sync-tivoli-routes.mjs`

Der Sync liest die oeffentliche 8a.nu-Topo-Seite fuer Tivoli aus, aktualisiert `tivoli-routes-data.js` und schreibt bei Aenderungen einen aktuellen CSV-Snapshot nach `data/snapshots/tivoli-routes-YYYY-MM-DD.csv`.
Zusatzlich erzeugt der Sync einen kleinen Aenderungs-Feed in `data/latest-route-sync.json` und `data/latest-route-sync.js`, damit die App neue, aktualisierte und archivierte Routen als Hinweis anzeigen kann.

Fuer GitHub gibt es ausserdem den Workflow `.github/workflows/sync-tivoli-routes.yml`, der den Sync jeden Montag um 8 Uhr (Winterzeit) ausfuehrt und Aenderungen automatisch nach `main` committed.

8a.nu schuetzt die Seite inzwischen mit einer Cloudflare-Pruefung, direkte Abrufe aus GitHub Actions werden abgelehnt. Der automatische Abruf laeuft deshalb ueber Jina Reader und braucht das Repository-Secret `JINA_API_KEY`. Schlaegt der Sync fehl, legt der Workflow ein Issue „Tivoli-Routen-Sync fehlgeschlagen“ an.

### Manueller Import (ohne API-Key)

1. Die Seite https://www.8a.nu/gyms/badminton-kletterhalle-tivoli/topos/sportclimbing im eigenen Browser oeffnen und warten, bis die Routenliste geladen ist.
2. Mit Strg+S als „Webseite, nur HTML“ speichern.
3. Die Datei auf GitHub nach `data/import/` hochladen („Add file“ → „Upload files“, im Pfad `data/import/` angeben) und direkt nach `main` committen.

Der Workflow verarbeitet die Datei automatisch, aktualisiert die Routendaten und loescht die Import-Datei wieder. Lokal geht das auch mit:

`node --import ./scripts/sync-tivoli-globals.mjs scripts/sync-tivoli-routes.mjs --from-file pfad/zur/seite.html`

## Benachrichtigungen

Die App zeigt die letzten Tivoli-Routen-Aenderungen direkt im Dashboard an.
Optional koennen im Einstellungsdialog Browser-Benachrichtigungen aktiviert werden. Diese melden neue Sync-Ergebnisse, solange die App in einem Browser-Tab geoeffnet ist.

In der App kann der gleiche Workflow zusaetzlich manuell ueber die Karte „Routen-Sync“ im Einstellungsdialog ausgeloest werden. Dafuer wird ein Fine-grained GitHub-Token (nur fuer dieses Repository, Berechtigung „Actions: Read and write“) lokal im Browser gespeichert.

## GitHub

Dieses Projekt ist fuer ein einfaches Hosting ueber GitHub Pages vorbereitet.

Empfohlene Schritte:

1. Neues Repository auf GitHub anlegen.
2. Dieses Verzeichnis als Git-Repository committen.
3. Das GitHub-Repository als `origin` hinterlegen und pushen.
4. In GitHub Pages `Deploy from a branch` aktivieren und die Root des Default-Branches waehlen.

Danach ist die App ueber GitHub direkt im Browser erreichbar.
