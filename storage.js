function migrateLegacyStorage() {
  try {
    const metaRaw = localStorage.getItem(APP_CONFIG.storageKeys.meta);
    const meta = metaRaw ? JSON.parse(metaRaw) : null;
    if (meta && meta.version === APP_CONFIG.storageVersion) return;

    const legacyRoutesRaw = localStorage.getItem(APP_CONFIG.legacyKeys.routes);
    const legacyProfileRaw = localStorage.getItem(APP_CONFIG.legacyKeys.profile);

    if (legacyRoutesRaw && !localStorage.getItem(APP_CONFIG.storageKeys.routes)) {
      localStorage.setItem(APP_CONFIG.storageKeys.routes, legacyRoutesRaw);
    }
    if (legacyProfileRaw && !localStorage.getItem(APP_CONFIG.storageKeys.profile)) {
      localStorage.setItem(APP_CONFIG.storageKeys.profile, legacyProfileRaw);
    }

    localStorage.setItem(APP_CONFIG.storageKeys.meta, JSON.stringify({
      version: APP_CONFIG.storageVersion,
      migratedAt: new Date().toISOString()
    }));
  } catch (error) {
    console.warn('Storage migration failed:', error);
  }
}

function sanitizeTablePrefs(raw) {
  const def = APP_CONFIG.defaultProfile.tablePrefs;
  const validKeys = APP_CONFIG.tableColumns.map(c => c.key);
  const validSortKeys = [
    ...APP_CONFIG.tableColumns.filter(c => c.sortable).map(c => c.key),
    ...(APP_CONFIG.routeSortOptions || []).map(option => option.value)
  ];

  const columnOrder = Array.isArray(raw && raw.columnOrder)
    ? raw.columnOrder.filter(k => validKeys.includes(k))
    : def.columnOrder;
  const merged = [...columnOrder, ...def.columnOrder.filter(k => !columnOrder.includes(k))];

  const hiddenColumns = Array.isArray(raw && raw.hiddenColumns)
    ? raw.hiddenColumns.filter(k => validKeys.includes(k))
    : def.hiddenColumns;

  const sortBy = validSortKeys.includes(raw && raw.sortBy) ? raw.sortBy : def.sortBy;
  const sortDir = raw && raw.sortDir === 'desc' ? 'desc' : 'asc';

  const rawWidths = raw && typeof raw.columnWidths === 'object' && !Array.isArray(raw.columnWidths)
    ? raw.columnWidths
    : {};
  const columnWidths = Object.fromEntries(
    Object.entries(rawWidths).filter(([k, v]) => validKeys.includes(k) && typeof v === 'number' && v >= 40 && v <= 800)
  );
  const rawColumnGap = Number(raw && raw.columnGap);
  const columnGap = rawColumnGap >= 0 && rawColumnGap <= 40 ? rawColumnGap : def.columnGap;

  return { columnOrder: merged, hiddenColumns, sortBy, sortDir, columnWidths, columnGap };
}

function normalizeRouteArchiveRecord(record) {
  if (!record || typeof record !== 'object') return null;
  const route = record.route && typeof record.route === 'object' ? record.route : record;
  const id = String(record.id || route.id || '').trim();
  const name = String(route.name || '').trim();
  if (!id || !name) return null;

  return {
    id,
    archivedAt: String(record.archivedAt || '').trim(),
    route: {
      id,
      createdAt: Number(route.createdAt) || 0,
      updatedAt: Number(route.updatedAt) || 0,
      setDate: String(route.setDate || '').trim(),
      grade: String(route.grade || '').trim(),
      rawDifficulty: String(route.rawDifficulty || '').trim(),
      routeCode: String(route.routeCode || '').trim(),
      name,
      location: String(route.location || '').trim(),
      notes: String(route.notes || '').trim(),
      routesetter: String(route.routesetter || '').trim(),
      link: String(route.link || '').trim(),
      webLink: String(route.webLink || '').trim(),
      mobileLink: String(route.mobileLink || '').trim(),
      primaryColor: String(route.primaryColor || '').trim(),
      secondaryColor: String(route.secondaryColor || '').trim(),
      source: route.source === 'hall' ? 'hall' : 'custom',
      status: route.status === 'done' ? 'done' : 'open',
      ascentType: String(route.ascentType || '').trim(),
      date: String(route.date || '').trim(),
      attemptLog: Array.isArray(route.attemptLog) ? route.attemptLog : [],
      cycleHistory: Array.isArray(route.cycleHistory) ? route.cycleHistory : []
    }
  };
}

function mergeRouteArchiveRecords(existing, additions) {
  const byId = new Map();
  [...(existing || []), ...(additions || [])].forEach(raw => {
    const record = normalizeRouteArchiveRecord(raw);
    if (!record) return;
    const previous = byId.get(record.id);
    byId.set(record.id, previous ? {
      ...record,
      archivedAt: previous.archivedAt || record.archivedAt,
      route: {
        ...previous.route,
        ...record.route,
        attemptLog: record.route.attemptLog.length ? record.route.attemptLog : previous.route.attemptLog,
        cycleHistory: record.route.cycleHistory.length ? record.route.cycleHistory : previous.route.cycleHistory
      }
    } : record);
  });
  return [...byId.values()];
}

// Abgebaute Routen werden nur archiviert, wenn es dazu etwas zu merken gibt
// (Begehung, Versuche oder Historie aus früheren Zyklen). Sonst wüchse das
// Cloud-Dokument mit jeder abgebauten Route, ohne dass es angezeigt wird.
function hasRouteActivity(route) {
  return Boolean(route) && (
    route.status === 'done'
    || (route.attemptLog || []).length > 0
    || (route.cycleHistory || []).length > 0
  );
}

function archiveRemovedHallRoutes(entries) {
  const currentHallIds = new Set((HALL_ROUTE_ENTRIES || []).map(entry => String(entry.id || '').trim()).filter(Boolean));
  const activeEntries = [];
  const removedEntries = [];
  const ascentArchiveAdditions = [];

  (entries || []).forEach(entry => {
    const externalHallLink = [entry && entry.link, entry && entry.webLink, entry && entry.mobileLink]
      .map(value => String(value || ''))
      .join(' ');
    const looksLikeImportedHallRoute = /8a\.nu|vertical-life\.info/i.test(externalHallLink);
    const isRemovedHallRoute = entry && entry.id && !currentHallIds.has(String(entry.id)) && (
      entry.source === 'hall' || (entry.source === 'custom' && looksLikeImportedHallRoute)
    );

    if (isRemovedHallRoute) {
      if (hasRouteActivity(entry)) {
        removedEntries.push({
          id: String(entry.id),
          archivedAt: new Date().toISOString(),
          route: { ...entry, source: 'hall', archived: true }
        });
      }

      if ((entry.status === 'done' || (entry.attemptLog || []).length > 0) && typeof createAscentArchiveRecord === 'function') {
        const ascentRecord = createAscentArchiveRecord(entry, appState.profile.currentCycle || 1);
        if (ascentRecord) ascentArchiveAdditions.push(ascentRecord);
      }
    } else {
      activeEntries.push(entry);
    }
  });

  if (!removedEntries.length && !ascentArchiveAdditions.length) return activeEntries;

  const previousRouteArchiveLength = (appState.profile.routeArchive || []).length;
  appState.profile.routeArchive = mergeRouteArchiveRecords(
    appState.profile.routeArchive,
    removedEntries
  );

  const previousAscentArchiveLength = (appState.profile.ascentArchive || []).length;
  if (ascentArchiveAdditions.length) {
    appState.profile.ascentArchive = mergeAscentArchiveRecords(
      appState.profile.ascentArchive,
      ascentArchiveAdditions
    );
  }

  if (
    appState.profile.routeArchive.length !== previousRouteArchiveLength ||
    appState.profile.ascentArchive.length !== previousAscentArchiveLength
  ) {
    // Nur lokal speichern: Zu diesem Zeitpunkt ist appState.routeEntries noch nicht
    // aktualisiert. Die Aufrufer schreiben danach Profil und Routen gemeinsam in die Cloud.
    persistProfile(false);
  }

  if (removedEntries.length) console.info(`[route-archive] ${removedEntries.length} abgebaute Hallenroute(n) mit Aktivität archiviert.`);
  return activeEntries;
}

// Einziger Einstieg, um gespeicherte Einträge (lokal oder aus der Cloud) mit der
// aktuellen Hallenliste zusammenzuführen: Abgebaute Hallenrouten wandern zuerst ins
// routeArchive, danach wird mit HALL_ROUTE_ENTRIES gemerged (mergeRouteEntries in routes.js).
function buildActiveRouteEntries(storedEntries) {
  return mergeRouteEntries(archiveRemovedHallRoutes(storedEntries || []));
}

function sanitizeProfile(profile) {
  const startGrade = APP_CONFIG.allowedStartGrades.includes(String(profile.startGrade))
    ? String(profile.startGrade)
    : APP_CONFIG.defaultProfile.startGrade;
  const redpointMaxGrade = APP_CONFIG.allowedRedpointMaxGrades.includes(String(profile.redpointMaxGrade))
    ? String(profile.redpointMaxGrade)
    : APP_CONFIG.defaultProfile.redpointMaxGrade;
  const currentCycle = Number.isInteger(profile.currentCycle) && profile.currentCycle >= 1
    ? profile.currentCycle
    : APP_CONFIG.defaultProfile.currentCycle;
  return {
    startGrade,
    redpointMaxGrade,
    vorstiegOnly: Boolean(profile.vorstiegOnly),
    includeEmpore: profile.includeEmpore !== false,
    currentCycle,
    ascentArchive: mergeAscentArchiveRecords(APP_CONFIG.defaultProfile.ascentArchive, profile.ascentArchive),
    routeArchive: mergeRouteArchiveRecords(APP_CONFIG.defaultProfile.routeArchive || [], profile.routeArchive)
      .filter(record => hasRouteActivity(record.route)),
    tablePrefs: sanitizeTablePrefs(profile.tablePrefs)
  };
}

function loadProfile() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.profile);
    if (!raw) return { ...APP_CONFIG.defaultProfile, routeArchive: [] };
    return sanitizeProfile(JSON.parse(raw));
  } catch (error) {
    return { ...APP_CONFIG.defaultProfile, routeArchive: [] };
  }
}

function loadRouteEntries() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.routes);
    const parsed = raw ? JSON.parse(raw) : [];
    const storedEntries = Array.isArray(parsed) ? parsed.map(normalizeEntry).filter(Boolean) : [];
    // Entfernte Hallenrouten bleiben ausschließlich im routeArchive erhalten.
    const mergedEntries = buildActiveRouteEntries(storedEntries);
    const persistedEntries = mergedEntries
      .filter(entry => entry.source === 'hall' || shouldPersistEntry(entry))
      .map(serializeEntry);
    safeSetItem(APP_CONFIG.storageKeys.routes, JSON.stringify(persistedEntries));

    return mergedEntries;
  } catch (error) {
    return buildActiveRouteEntries([]);
  }
}

// Führt lokale und Cloud-Einträge pro Route zusammen. Bei Konflikten gewinnt
// der zuletzt geänderte Stand (updatedAt), bei Gleichstand die Cloud.
function mergeEntriesByUpdatedAt(cloudEntries, localEntries) {
  const byId = new Map((cloudEntries || []).map(entry => [entry.id, entry]));
  (localEntries || []).forEach(entry => {
    const cloudEntry = byId.get(entry.id);
    if (!cloudEntry || (Number(entry.updatedAt) || 0) > (Number(cloudEntry.updatedAt) || 0)) {
      byId.set(entry.id, entry);
    }
  });
  return [...byId.values()];
}

// Lokale Daten dürfen nur in ein Konto übernommen werden, wenn sie noch keinem
// oder genau diesem Konto gehören (schützt geteilte Geräte).
function isLocalDataOwnedBy(uid) {
  try {
    const owner = localStorage.getItem(APP_CONFIG.storageKeys.owner);
    return !owner || owner === uid;
  } catch (error) {
    return false;
  }
}

function setLocalDataOwner(uid) {
  try {
    localStorage.setItem(APP_CONFIG.storageKeys.owner, uid);
  } catch (error) {
    console.warn('Owner konnte nicht gespeichert werden:', error);
  }
}

// Entfernt Fortschritt und Profil aus dem Browser (Theme und GitHub-Token bleiben).
function clearLocalTrainingData() {
  try {
    [APP_CONFIG.storageKeys.routes, APP_CONFIG.storageKeys.profile, APP_CONFIG.storageKeys.owner]
      .forEach(key => localStorage.removeItem(key));
  } catch (error) {
    console.warn('Lokale Daten konnten nicht entfernt werden:', error);
  }
}

function persistProfile(allowCloud = true) {
  safeSetItem(APP_CONFIG.storageKeys.profile, JSON.stringify(appState.profile));
  if (allowCloud) scheduleCloudWrite();
}

function persistRoutes(allowCloud = true) {
  // Alle Hallenrouten werden gespeichert, damit beim nächsten Start auch das
  // Entfernen einer bisher offenen Route erkannt und archiviert werden kann.
  const persistedEntries = appState.routeEntries
    .filter(entry => entry.source === 'hall' || shouldPersistEntry(entry))
    .map(serializeEntry);
  safeSetItem(APP_CONFIG.storageKeys.routes, JSON.stringify(persistedEntries));
  if (allowCloud) scheduleCloudWrite();
}

function persistAll() {
  persistProfile(false);
  persistRoutes(false);
  scheduleCloudWrite();
}

// Cloud-Schreiben wird entprellt: Mehrere Änderungen kurz hintereinander (z. B.
// mehrfach +/−) ergeben einen Schreibvorgang statt je ~100 KB pro Klick.
// Beim Verlassen der Seite wird ein ausstehender Schreibvorgang sofort gestartet.
const CLOUD_WRITE_DELAY_MS = 1500;
let _cloudWriteTimer = null;

function scheduleCloudWrite() {
  clearTimeout(_cloudWriteTimer);
  if (FIREBASE_STATE.db && appState.currentUser && appState.cloudReady) {
    appState.syncStatus = 'syncing';
  }
  _cloudWriteTimer = setTimeout(() => {
    _cloudWriteTimer = null;
    writeCloudSnapshot().catch(() => {});
  }, CLOUD_WRITE_DELAY_MS);
}

function flushCloudWrite() {
  if (!_cloudWriteTimer) return Promise.resolve();
  clearTimeout(_cloudWriteTimer);
  _cloudWriteTimer = null;
  return writeCloudSnapshot().catch(() => {});
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushCloudWrite();
});
window.addEventListener('pagehide', flushCloudWrite);

async function writeCloudSnapshot() {
  // Ein direkter Aufruf (z. B. „Jetzt in Konto speichern“) ersetzt einen ausstehenden.
  clearTimeout(_cloudWriteTimer);
  _cloudWriteTimer = null;
  if (!FIREBASE_STATE.db || !appState.currentUser) {
    appState.syncStatus = 'local';
    renderSettingsModal();
    return;
  }
  // Solange der Cloud-Stand nicht gelesen und zusammengeführt ist, nur lokal
  // speichern – sonst würde ein ungelesener lokaler Stand die Cloud ersetzen.
  if (!appState.cloudReady) {
    if (appState.syncStatus !== 'syncing') appState.syncStatus = 'error';
    renderSettingsModal();
    return;
  }

  const persistedEntries = appState.routeEntries
    .filter(entry => entry.source === 'hall' || shouldPersistEntry(entry))
    .map(serializeEntry);
  appState.syncStatus = 'syncing';
  renderSettingsModal();

  try {
    await FIREBASE_STATE.db
      .collection('users').doc(appState.currentUser.uid)
      .collection('data').doc('routes')
      .set({
        entries: persistedEntries,
        profile: appState.profile,
        storageVersion: APP_CONFIG.storageVersion,
        updatedAt: firebase.firestore.FieldValue.serverTimestamp()
      }, { merge: true });
  } catch (error) {
    console.error('Cloud-Speichern fehlgeschlagen:', error);
    appState.syncStatus = 'error';
    renderSettingsModal();
    renderAuthUI();
    throw error;
  }

  appState.syncStatus = 'synced';
  renderSettingsModal();
}