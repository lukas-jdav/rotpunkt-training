# Rotpunkt-Trainings-App

Statische Web-App fuer ein Rotpunkt-Trainingskonzept. Privates Projekt von Lukas, kein Angebot eines Vereins oder einer Sektion.

## Lokal oeffnen

Die App kann direkt im Browser ueber `index.html` geoeffnet werden.

## Projektstruktur

- `index.html` startet die App fuer GitHub Pages und lokal.
- `legacy-redirect.html` ist ein Alt-Link und leitet auf die aktuelle App in `index.html` weiter.
- `tivoli-routes-data.js` enthaelt die Routendaten.
- `data/latest-route-sync.json` und `data/latest-route-sync.js` enthalten das Ergebnis des letzten Abgleichs (Zeitpunkt, Anzahl Routen, Aenderungen). Die App zeigt daraus den letzten Abgleich in der Karte „Routen-Sync“.
- `route-sync.js` startet den Sync-Workflow aus der App heraus.
- `data/snapshots/` enthaelt die datierten CSV-Snapshots der letzten Tivoli-Imports.
- `scripts/sync-tivoli-routes.mjs` synchronisiert die Tivoli-Routen aus der oeffentlichen 8a.nu-Topo-Seite.

## Routen-Sync

Die Routendaten koennen mit Node aktualisiert werden (Jina-Key als Umgebungsvariable `JINA_API_KEY`):

`node --import ./scripts/sync-tivoli-globals.mjs scripts/sync-tivoli-routes.mjs`

Der Sync liest die oeffentliche 8a.nu-Topo-Seite fuer Tivoli aus, aktualisiert `tivoli-routes-data.js` und schreibt bei Aenderungen einen aktuellen CSV-Snapshot nach `data/snapshots/tivoli-routes-YYYY-MM-DD.csv`.
Zusaetzlich schreibt der Sync eine Zusammenfassung (neue, geaenderte und abgebaute Routen) nach `data/latest-route-sync.json` und `data/latest-route-sync.js`.

Fuer GitHub gibt es ausserdem den Workflow `.github/workflows/sync-tivoli-routes.yml`, der den Sync jeden Montag um 8 Uhr (Winterzeit) ausfuehrt und Aenderungen automatisch nach `main` committed.

8a.nu schuetzt die Seite inzwischen mit einer Cloudflare-Pruefung, direkte Abrufe aus GitHub Actions werden abgelehnt. Der automatische Abruf laeuft deshalb ueber Jina Reader und braucht das Repository-Secret `JINA_API_KEY`. Schlaegt der Sync fehl, legt der Workflow ein Issue „Tivoli-Routen-Sync fehlgeschlagen“ an.

### Manueller Import (ohne API-Key)

1. Die Seite https://www.8a.nu/gyms/badminton-kletterhalle-tivoli/topos/sportclimbing im eigenen Browser oeffnen und warten, bis die Routenliste geladen ist.
2. Mit Strg+S als „Webseite, nur HTML“ speichern.
3. Die Datei auf GitHub nach `data/import/` hochladen („Add file“ → „Upload files“, im Pfad `data/import/` angeben) und direkt nach `main` committen.

Der Workflow verarbeitet die Datei automatisch, aktualisiert die Routendaten und loescht die Import-Datei wieder. Lokal geht das auch mit:

`node --import ./scripts/sync-tivoli-globals.mjs scripts/sync-tivoli-routes.mjs --from-file pfad/zur/seite.html`

## Neue Routen und manueller Start

Das Dashboard zeigt alle Routen, die in den letzten 28 Tagen geschraubt wurden, im Bereich „Neue Routen“. Abgebaute Routen verschwinden aus der Liste, der Fortschritt darauf bleibt im Archiv erhalten.

In der App kann der gleiche Workflow zusaetzlich manuell ueber die Karte „Routen-Sync“ im Einstellungsdialog ausgeloest werden. Dafuer wird ein Fine-grained GitHub-Token (nur fuer dieses Repository, Berechtigung „Actions: Read and write“) lokal im Browser gespeichert.

## Tests

```
npm install   # einmalig, installiert jsdom
npm test
```

Die Tests laden die App in jsdom (wie im Browser) und pruefen u. a. Freischaltlogik, Zusammenfuehren mit der Cloud, Archivierung, Gradumrechnung und den Routen-Sync.

## Firestore-Sicherheitsregeln

`firestore.rules` enthaelt die Regeln fuer die Cloud-Daten: Jedes Konto darf nur `users/{uid}/data/*` lesen und schreiben, alles andere ist gesperrt. Die Datei wird nicht automatisch angewendet. Inhalt in der Firebase Console unter Firestore Database → Regeln einfuegen und veroeffentlichen.

## GitHub

Dieses Projekt ist fuer ein einfaches Hosting ueber GitHub Pages vorbereitet.

Empfohlene Schritte:

1. Neues Repository auf GitHub anlegen.
2. Dieses Verzeichnis als Git-Repository committen.
3. Das GitHub-Repository als `origin` hinterlegen und pushen.
4. In GitHub Pages `Deploy from a branch` aktivieren und die Root des Default-Branches waehlen.

Danach ist die App ueber GitHub direkt im Browser erreichbar.
