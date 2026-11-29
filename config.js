const APP_CONFIG = {
  storageVersion: 7,
  storageKeys: {
    routes: 'jdavRotpunkt.routes',
    profile: 'jdavRotpunkt.profile',
    meta: 'jdavRotpunkt.meta',
    theme: 'jdavRotpunkt.theme',
    githubSync: 'jdavRotpunkt.githubSync',
    routeNotifications: 'jdavRotpunkt.routeNotifications',
    owner: 'jdavRotpunkt.owner'
  },
  legacyKeys: {
    routes: 'jdavRotpunktRouteLog.v3.flash.defaultOpen',
    profile: 'jdavRotpunktRouteLog.v3.flash.defaultOpen.profile'
  },
  defaultProfile: {
    startGrade: '5',
    redpointMaxGrade: '7',
    vorstiegOnly: false,
    includeEmpore: true,
    currentCycle: 1,
    ascentArchive: [],
    routeArchive: [],
    tablePrefs: {
      columnOrder: ['grad', 'aktionen', 'infos', 'route'],
      hiddenColumns: [],
      columnWidths: {},
      columnGap: 15,
      sortBy: null,
      sortDir: 'asc'
    }
  },
  tableColumns: [
    { key: 'grad',     label: 'Grad',         sortable: true,  hideable: false },
    { key: 'aktionen', label: 'Aktionen',      sortable: false, hideable: false },
    { key: 'infos',    label: 'Infos',        sortable: true,  hideable: true  },
    { key: 'route',    label: 'Route / Bereich', sortable: true, hideable: true  },
  ],
  routeSortOptions: [
    { value: 'setDate', label: 'Datum', defaultDir: 'desc' },
    { value: 'grad', label: 'Grad', defaultDir: 'asc' },
    { value: 'route', label: 'Route', defaultDir: 'asc' },
    { value: 'infos', label: 'Seil', defaultDir: 'asc' },
    { value: 'status', label: 'Status', defaultDir: 'asc' }
  ],
  allowedStartGrades: ['3', '4', '5', '6', '7'],
  allowedRedpointMaxGrades: ['5', '5+', '6-', '6', '6+', '7-', '7', '7+', '8-', '8', '8+', '9-', '9'],
  roadmapGrades: ['5', '6', '7', '8'],
  hiddenGrades: new Set(['3']),
  vorstiegMandatoryRanges: [[18, 34], [47, 56]],
  vorstiegOptionalRanges: [],
  firebaseConfig: {
    apiKey: 'AIzaSyCyXeMjZy81orV5S2_wbxVsArmhgeoFe8M',
    authDomain: 'jdav-rotpunkt-training.firebaseapp.com',
    projectId: 'jdav-rotpunkt-training',
    storageBucket: 'jdav-rotpunkt-training.firebasestorage.app',
    messagingSenderId: '447221192678',
    appId: '1:447221192678:web:05a71d1f72d199b0902827'
  },
  githubSync: {
    owner: 'lukas-jdav',
    repo: 'rotpunkt-training',
    workflowId: 'sync-tivoli-routes.yml',
    ref: 'main'
  },
  routeNotifications: {
    summaryJsonPath: 'data/latest-route-sync.json',
    pollIntervalMs: 15 * 60 * 1000
  }
};

const APP_VERSION = 'v2.10.0';
const APP_BUILD_DATE = '2026-11-29';

const SUN_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="4" fill="currentColor"/><path d="M12 2v2M12 20v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M2 12h2M20 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const MOON_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z" fill="currentColor"/></svg>';