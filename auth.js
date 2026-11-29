function showAuthError(message) {
  const text = message ? String(message) : 'Unbekannter Fehler beim Google-Login.';
  console.error('Auth-Fehler:', text);
  if (!ui || !ui.authUi) return;
  const existing = ui.authUi.querySelector('.auth-error');
  if (existing) existing.remove();
  const note = document.createElement('p');
  note.className = 'auth-error';
  note.setAttribute('role', 'alert');
  note.style.color = '#b91c1c';
  note.style.background = 'rgba(254, 226, 226, 0.95)';
  note.style.border = '1px solid #b91c1c';
  note.style.borderRadius = '6px';
  note.style.padding = '6px 10px';
  note.style.margin = '6px 0 0';
  note.style.fontSize = '0.85rem';
  note.style.maxWidth = '320px';
  note.style.whiteSpace = 'normal';
  note.textContent = text;
  ui.authUi.appendChild(note);
}

function clearAuthError() {
  if (!ui || !ui.authUi) return;
  const existing = ui.authUi.querySelector('.auth-error');
  if (existing) existing.remove();
}

const AUTH_REDIRECT_FLAG_KEY = 'jdavRotpunkt.authRedirectPending';

function setRedirectPendingFlag() {
  try { sessionStorage.setItem(AUTH_REDIRECT_FLAG_KEY, '1'); } catch (error) {}
}

function consumeRedirectPendingFlag() {
  try {
    const pending = sessionStorage.getItem(AUTH_REDIRECT_FLAG_KEY) === '1';
    sessionStorage.removeItem(AUTH_REDIRECT_FLAG_KEY);
    return pending;
  } catch (error) {
    return false;
  }
}

function initFirebase() {
  try {
    if (!window.firebase || APP_CONFIG.firebaseConfig.apiKey === 'DEINE_API_KEY') {
      appState.authReady = false;
      return;
    }
    if (!firebase.apps.length) firebase.initializeApp(APP_CONFIG.firebaseConfig);
    FIREBASE_STATE.auth = firebase.auth();
    FIREBASE_STATE.db = firebase.firestore();
    appState.authReady = true;

    // Nur nach einer Redirect-Anmeldung auswerten: getRedirectResult() lädt einen
    // Frame von firebaseapp.com und soll ohne Login keine Verbindung zu Google aufbauen.
    if (consumeRedirectPendingFlag()) FIREBASE_STATE.auth.getRedirectResult()
      .then(result => {
        if (result && result.user) {
          appState.currentUser = result.user;
          clearAuthError();
          renderAuthUI();
        }
      })
      .catch(error => {
        console.error('Redirect-Result-Fehler:', error);
        showAuthError(getReadableAuthError(error));
      });

    FIREBASE_STATE.auth.onAuthStateChanged(async user => {
      appState.currentUser = user;
      appState.cloudReady = false;
      if (user) clearAuthError();
      renderAuthUI();
      if (!user) {
        appState.syncStatus = 'local';
        appState.profile = loadProfile();
        appState.routeEntries = loadRouteEntries();
        if (syncProfileAscentArchiveFromEntries()) persistProfile(false);
        renderApp();
        return;
      }

      await loadCloudStateForUser(user);
    });

    // War das Lesen der Cloud fehlgeschlagen (z. B. kein Netz in der Halle),
    // wird es automatisch wiederholt, sobald das Gerät wieder online ist.
    window.addEventListener('online', () => {
      if (appState.currentUser && !appState.cloudReady) loadCloudStateForUser(appState.currentUser);
    });
  } catch (error) {
    console.warn('Firebase init error:', error);
    appState.authReady = false;
    showAuthError(getReadableAuthError(error));
  }
}

// Liest den Cloud-Stand, führt ihn mit dem lokalen Stand zusammen und gibt erst
// danach das Schreiben in die Cloud frei (appState.cloudReady). Bis dahin
// speichert writeCloudSnapshot nur lokal.
let _cloudLoadPromise = null;

function loadCloudStateForUser(user) {
  if (_cloudLoadPromise) return _cloudLoadPromise;
  _cloudLoadPromise = doLoadCloudStateForUser(user).finally(() => { _cloudLoadPromise = null; });
  return _cloudLoadPromise;
}

async function doLoadCloudStateForUser(user) {
  appState.syncStatus = 'syncing';
  renderSettingsModal();
  try {
    const doc = await FIREBASE_STATE.db
      .collection('users').doc(user.uid)
      .collection('data').doc('routes')
      .get();

    // Inzwischen abgemeldet oder anderes Konto: Ergebnis verwerfen.
    if (!appState.currentUser || appState.currentUser.uid !== user.uid) return;

    if (doc.exists) {
      const data = doc.data() || {};
      const cloudEntries = Array.isArray(data.entries) ? data.entries.map(normalizeEntry).filter(Boolean) : [];
      const includeLocal = isLocalDataOwnedBy(user.uid);
      const localEntries = includeLocal ? appState.routeEntries : [];
      const localProfile = appState.profile;
      if (data.profile && typeof data.profile === 'object') {
        const cloudProfile = sanitizeProfile({ ...APP_CONFIG.defaultProfile, ...data.profile });
        appState.profile = includeLocal
          ? {
              ...cloudProfile,
              ascentArchive: mergeAscentArchiveRecords(cloudProfile.ascentArchive, localProfile.ascentArchive),
              routeArchive: mergeRouteArchiveRecords(cloudProfile.routeArchive, localProfile.routeArchive)
            }
          : cloudProfile;
        persistProfile(false);
      }
      // Lokal eingetragener Fortschritt (z. B. abgemeldet oder offline) geht nicht
      // mehr verloren: pro Route gewinnt der neuere Stand.
      appState.routeEntries = buildActiveRouteEntries(mergeEntriesByUpdatedAt(cloudEntries, localEntries));
      if (syncProfileAscentArchiveFromEntries()) persistProfile(false);
    }

    setLocalDataOwner(user.uid);
    appState.cloudReady = true;
  } catch (error) {
    // Ohne erfolgreich gelesene Cloud-Version darf nichts zurückgeschrieben werden,
    // sonst würde der lokale Stand die Cloud-Daten überschreiben. Änderungen
    // bleiben lokal und werden beim nächsten erfolgreichen Lesen zusammengeführt.
    console.error('Cloud sync failed:', error);
    appState.syncStatus = 'error';
    renderApp();
    return;
  }

  // Zusammengeführten Stand (inkl. lokaler Änderungen) in die Cloud schreiben.
  // Dadurch bleiben entfernte Hallenrouten nur noch im routeArchive und tauchen nicht
  // beim nächsten Login wieder als alte aktive/custom Routen auf.
  persistRoutes(true);
  renderApp();
}

async function signInWithGoogle() {
  clearAuthError();

  if (!FIREBASE_STATE.auth) {
    showAuthError('Google-Login ist momentan nicht verfügbar. Bitte Seite neu laden.');
    return;
  }

  const provider = new firebase.auth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  try {
    await FIREBASE_STATE.auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
  } catch (error) {
    console.warn('Persistence konnte nicht gesetzt werden:', error);
  }

  try {
    await FIREBASE_STATE.auth.signInWithPopup(provider);
  } catch (error) {
    console.error('Popup-Login:', error);
    const code = error && error.code ? String(error.code) : '';
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      // Popups werden v. a. auf iOS oft blockiert – dann auf Redirect ausweichen.
      // Das Ergebnis wertet getRedirectResult() in initFirebase() aus.
      try {
        setRedirectPendingFlag();
        await FIREBASE_STATE.auth.signInWithRedirect(provider);
        return;
      } catch (redirectError) {
        console.error('Redirect-Login:', redirectError);
        showAuthError(getReadableAuthError(redirectError));
        return;
      }
    }
    showAuthError(getReadableAuthError(error));
  }
}

async function signOut() {
  if (!FIREBASE_STATE.auth) return;
  clearAuthError();
  // Ausstehende Änderungen erst in die Cloud schreiben, bevor abgemeldet wird.
  await flushCloudWrite();

  // Auf geteilten Geräten (Hallen-Tablet, Handy der Eltern) soll der Fortschritt
  // nicht für die nächste Person sichtbar bleiben. Angeboten wird das Löschen nur,
  // wenn der Stand sicher in der Cloud liegt. Escape/Abbrechen behält die Daten.
  let clearLocal = false;
  if (appState.cloudReady) {
    clearLocal = await showConfirmDialog(
      'Abmelden',
      'Sollen deine Trainingsdaten auf diesem Gerät bleiben? Auf einem geteilten Gerät besser entfernen – in deinem Konto bleiben sie erhalten.',
      'Vom Gerät entfernen',
      'Auf Gerät behalten'
    );
  }
  if (clearLocal) clearLocalTrainingData();
  await FIREBASE_STATE.auth.signOut();
  if (clearLocal) showToast('Abgemeldet, Daten vom Gerät entfernt');
}

function getReadableAuthError(error) {
  const code = error && error.code ? String(error.code) : '';
  if (code === 'auth/popup-blocked') return 'Der Popup-Login wurde blockiert. Es wird automatisch auf Redirect umgestellt.';
  if (code === 'auth/popup-closed-by-user') return 'Das Login-Fenster wurde geschlossen, bevor die Anmeldung abgeschlossen war.';
  if (code === 'auth/cancelled-popup-request') return 'Es läuft bereits ein anderer Login-Versuch. Bitte versuche es erneut.';
  if (code === 'auth/unauthorized-domain') return 'Domain nicht autorisiert. In der Firebase Console unter Authentication → Settings → Authorized domains muss "lukas-jdav.github.io" eingetragen sein.';
  if (code === 'auth/web-storage-unsupported') return 'Der Browser unterstützt den nötigen Web-Speicher für den Login nicht vollständig.';
  if (code === 'auth/network-request-failed') return 'Die Anmeldung ist an einem Netzwerkproblem gescheitert.';
  if (code === 'auth/operation-not-allowed') return 'Google-Login ist in Firebase nicht aktiviert. Authentication → Sign-in method → Google aktivieren.';
  const msg = error && (error.message || error.code) ? String(error.message || error.code) : '';
  return (code ? `[${code}] ` : '') + (msg || 'Unbekannter Fehler beim Google-Login.');
}