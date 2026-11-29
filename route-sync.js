// Manueller Start des Tivoli-Routen-Syncs (GitHub Actions) aus der App.
// Das GitHub-Token wird nur lokal in diesem Browser gespeichert und ausschließlich
// an api.github.com geschickt.

const ROUTE_SYNC_POLL_INTERVAL_MS = 10 * 1000;
const ROUTE_SYNC_MAX_WAIT_MS = 10 * 60 * 1000;

const routeSyncState = {
  status: 'idle', // idle | starting | running | success | error
  message: '',
  runUrl: ''
};

function loadGithubSyncToken() {
  try {
    const raw = localStorage.getItem(APP_CONFIG.storageKeys.githubSync);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed.token === 'string' ? parsed.token : '';
  } catch (error) {
    return '';
  }
}

function saveGithubSyncToken(token) {
  const trimmed = String(token || '').trim();
  if (!trimmed) {
    try {
      localStorage.removeItem(APP_CONFIG.storageKeys.githubSync);
    } catch (error) {
      console.warn('Token konnte nicht entfernt werden:', error);
    }
    return;
  }
  safeSetItem(APP_CONFIG.storageKeys.githubSync, JSON.stringify({ token: trimmed }));
}

function getGithubActionsUrl() {
  const { owner, repo, workflowId } = APP_CONFIG.githubSync;
  return `https://github.com/${owner}/${repo}/actions/workflows/${workflowId}`;
}

function githubApiRequest(path, token, options = {}) {
  const { owner, repo } = APP_CONFIG.githubSync;
  return fetch(`https://api.github.com/repos/${owner}/${repo}${path}`, {
    ...options,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {})
    }
  });
}

function getRouteSyncErrorMessage(status) {
  if (status === 401) return 'Das GitHub-Token ist ungültig oder abgelaufen.';
  if (status === 403 || status === 404) return 'Dem Token fehlt die Berechtigung „Actions: Read and write“ für rotpunkt-training.';
  if (status === 422) return 'GitHub hat den Start abgelehnt (Workflow oder Branch nicht gefunden).';
  return `GitHub-Fehler ${status}.`;
}

function setRouteSyncState(status, message, runUrl) {
  routeSyncState.status = status;
  routeSyncState.message = message || '';
  routeSyncState.runUrl = runUrl || routeSyncState.runUrl;
  renderRouteSyncCard();
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function findDispatchedRun(token, startedAt) {
  const { workflowId } = APP_CONFIG.githubSync;
  const response = await githubApiRequest(`/actions/workflows/${workflowId}/runs?event=workflow_dispatch&per_page=5`, token);
  if (!response.ok) throw new Error(getRouteSyncErrorMessage(response.status));
  const data = await response.json();
  // Etwas Spielraum für Uhrabweichungen zwischen Gerät und GitHub.
  return (data.workflow_runs || []).find(run => Date.parse(run.created_at) >= startedAt - 60 * 1000) || null;
}

async function triggerRouteSync() {
  if (routeSyncState.status === 'starting' || routeSyncState.status === 'running') return;
  const token = loadGithubSyncToken();
  if (!token) {
    setRouteSyncState('error', 'Bitte zuerst ein GitHub-Token hinterlegen.');
    return;
  }

  const { workflowId, ref } = APP_CONFIG.githubSync;
  const startedAt = Date.now();
  routeSyncState.runUrl = '';
  setRouteSyncState('starting', 'Sync wird gestartet …');

  try {
    const response = await githubApiRequest(`/actions/workflows/${workflowId}/dispatches`, token, {
      method: 'POST',
      body: JSON.stringify({ ref })
    });
    if (!response.ok) throw new Error(getRouteSyncErrorMessage(response.status));

    setRouteSyncState('running', 'Sync läuft auf GitHub … (dauert meist 1–2 Minuten)');

    while (Date.now() - startedAt < ROUTE_SYNC_MAX_WAIT_MS) {
      await wait(ROUTE_SYNC_POLL_INTERVAL_MS);
      const run = await findDispatchedRun(token, startedAt);
      if (!run) continue;
      routeSyncState.runUrl = run.html_url || '';
      if (run.status !== 'completed') {
        renderRouteSyncCard();
        continue;
      }
      if (run.conclusion === 'success') {
        setRouteSyncState('success', 'Sync abgeschlossen. Neue Routen sind nach einigen Minuten online – dann die Seite neu laden.');
        showToast('Routen-Sync abgeschlossen ✓');
      } else {
        setRouteSyncState('error', 'Der Sync ist fehlgeschlagen. Details im Log auf GitHub.');
      }
      return;
    }

    setRouteSyncState('error', 'Keine Rückmeldung von GitHub. Bitte den Status auf GitHub prüfen.');
  } catch (error) {
    console.error('Routen-Sync:', error);
    const message = error instanceof TypeError
      ? 'GitHub ist nicht erreichbar. Bitte Internetverbindung prüfen.'
      : error.message;
    setRouteSyncState('error', message);
  }
}

function formatSyncTimestamp(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return 'Unbekannt';
  return new Intl.DateTimeFormat('de-DE', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function renderRouteSyncCard() {
  if (!ui.routeSyncLast) return;
  const meta = window.TIVOLI_ROUTE_SYNC || {};
  ui.routeSyncLast.textContent = meta.generatedAt
    ? `${formatSyncTimestamp(meta.generatedAt)} · ${meta.totalRoutes || '?'} Routen`
    : 'Unbekannt';

  const hasToken = Boolean(loadGithubSyncToken());
  const busy = routeSyncState.status === 'starting' || routeSyncState.status === 'running';
  ui.routeSyncTokenState.textContent = hasToken ? 'Token auf diesem Gerät gespeichert' : 'Kein Token hinterlegt';
  ui.routeSyncTrigger.disabled = !hasToken || busy;
  ui.routeSyncTrigger.textContent = busy ? 'Sync läuft …' : 'Routen jetzt aktualisieren';
  ui.routeSyncTokenClear.hidden = !hasToken;
  ui.routeSyncGithubLink.href = getGithubActionsUrl();

  const status = ui.routeSyncStatus;
  status.textContent = routeSyncState.message;
  status.className = 'form-feedback' + (routeSyncState.message
    ? ' show ' + (routeSyncState.status === 'error' ? 'feedback-error' : 'feedback-success')
    : '');
  if (routeSyncState.runUrl) {
    const link = document.createElement('a');
    link.href = routeSyncState.runUrl;
    link.target = '_blank';
    link.rel = 'noreferrer noopener';
    link.textContent = 'Lauf auf GitHub ansehen ↗';
    status.appendChild(document.createTextNode(' '));
    status.appendChild(link);
  }
  ui.routeSyncReload.hidden = routeSyncState.status !== 'success';
}

function bindRouteSyncEvents() {
  if (!ui.routeSyncTrigger) return;
  ui.routeSyncTokenInput.addEventListener('change', event => {
    const value = event.target.value.trim();
    if (!value) return;
    saveGithubSyncToken(value);
    event.target.value = '';
    routeSyncState.status = 'idle';
    routeSyncState.message = '';
    renderRouteSyncCard();
    showToast('GitHub-Token gespeichert ✓');
  });
  ui.routeSyncTokenClear.addEventListener('click', () => {
    saveGithubSyncToken('');
    renderRouteSyncCard();
    showToast('GitHub-Token entfernt');
  });
  ui.routeSyncTrigger.addEventListener('click', triggerRouteSync);
  ui.routeSyncReload.addEventListener('click', () => window.location.reload());
}
