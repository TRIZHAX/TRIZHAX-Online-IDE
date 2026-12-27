import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BottomTab,
  CloudHealthInfo,
  CloudSessionInfo,
  ConsolePreviewMessage,
  EditorSettings,
  GitFileStatus,
  GitRepoState,
  IconThemeId,
  InstalledExtensionState,
  LanguageId,
  MobileTab,
  OutputLogEntry,
  PreviewMode,
  ProblemDiagnostic,
  ProjectFile,
  ProjectRecord,
  RuntimeStatusState,
  SaveState,
  SidebarView,
  SqlQueryResult,
  StorageStats,
  ThemeId,
} from './types/ide';
import { DEFAULT_TEMPLATE_ID, PROJECT_TEMPLATES, ProjectTemplate } from './constants/templates';
import { getLanguageDef } from './constants/languages';
import {
  clearAppCaches,
  deleteProject,
  exportWorkspaceBackupJson,
  getLastActiveProjectId,
  getStorageStats,
  importWorkspaceBackupJson,
  listProjects,
  loadProjectFiles,
  loadSettings,
  resetAllStorage,
  saveProjectAndFiles,
  saveSettings,
  setLastActiveProjectId,
} from './storage/storageManager';
import {
  downloadProjectAsZip,
  downloadSingleFile,
  importProjectFromZip,
  triggerBlobDownload,
} from './storage/zipService';
import {
  commitStaged,
  computeGitStatus,
  createBranch,
  loadOrInitGitRepo,
  saveGitRepo,
  stageAllChanges,
  stageFile,
  switchBranch,
  unstageAll,
  unstageFile,
} from './services/gitService';
import { lintProject } from './services/linterService';
import { formatCode } from './services/formatterService';
import { parseShareUrlHash } from './services/shareService';
import {
  installCustomExtensionJson,
  installExtension,
  isExtensionActive,
  loadExtensionStates,
  toggleExtensionEnabled,
  uninstallExtension,
} from './extensions/extensionManager';
import { buildPreviewBundle } from './runtimes/webPreviewRuntime';
import { evalDebugExpression, runJsInWorker } from './runtimes/jsWorkerRuntime';
import { pyodideManager } from './runtimes/pyodideRuntime';
import { runSqliteScript } from './runtimes/sqlRuntime';
import { renderSafeMarkdown } from './runtimes/markdownRuntime';
import { executeShellCommand, executeShellScript } from './runtimes/bashRuntime';
import { executeInCloudRunner, probeCloudRunner } from './runtimes/cloudAdapter';
import { detectDesktopGuiFramework, detectLanguageId, guessMimeType, isBinaryFileName } from './utils/detectLanguage';
import { basename, collectParentFolders, dirname, extname, joinPath, normalizePath } from './utils/pathUtils';
import { useViewportMode } from './hooks/useMediaQuery';
import { useResizable } from './hooks/useResizable';
import { TopBar } from './components/TopBar';
import { ActivityBar } from './components/ActivityBar';
import { MobileHeader } from './components/Mobile/MobileHeader';
import { MobileBottomNav } from './components/Mobile/MobileBottomNav';
import { ExplorerPanel } from './components/Sidebar/ExplorerPanel';
import { SearchPanel } from './components/Sidebar/SearchPanel';
import { GitPanel } from './components/Sidebar/GitPanel';
import { ExtensionsPanel } from './components/Sidebar/ExtensionsPanel';
import { SettingsPanel } from './components/Sidebar/SettingsPanel';
import { EditorTabs } from './components/Editor/EditorTabs';
import { EditorHandle, MonacoEditorPane } from './components/Editor/MonacoEditorPane';
import { WelcomeTab } from './components/Editor/WelcomeTab';
import { LivePreviewPanel } from './components/Preview/LivePreviewPanel';
import { BottomPanel } from './components/BottomPanel/BottomPanel';
import { TerminalHandle } from './components/BottomPanel/TerminalPane';
import { DebugEntry } from './components/BottomPanel/DebugConsolePane';
import { NewProjectModal } from './components/Modals/NewProjectModal';
import { ShareModal } from './components/Modals/ShareModal';
import { ColorPickerModal } from './components/Modals/ColorPickerModal';
import { StorageModal } from './components/Modals/StorageModal';
import { ConfirmDialog, PromptDialogState } from './components/Modals/ConfirmDialog';
import { CloudDrivePanel } from './components/Sidebar/CloudDrivePanel';
import { GuestMigrationModal } from './components/Modals/GuestMigrationModal';
import { ConflictResolutionModal } from './components/Modals/ConflictResolutionModal';
import { GoogleSetupModal } from './components/Modals/GoogleSetupModal';
import {
  AuthConfigStatus,
  AuthSessionState,
  CloudProjectSummary,
  DriveQuotaInfo,
  FileSyncMetadata,
  FileSyncStatus,
  SyncConflictInfo,
  SyncQueueItem,
  UploadProgressState,
} from './types/sync';
import {
  idbListSyncMetaForProject,
  idbListSyncQueue,
  idbPutSyncQueueItem,
  idbSaveSyncMeta,
  syncMetaKey,
} from './storage/idb';
import {
  fetchAuthConfig,
  fetchAuthSession,
  fetchDriveQuota,
  logoutGoogleAccount,
  startGoogleOAuthRedirect,
  switchGoogleAccount,
} from './sync/driveApi';
import {
  backupProjectZipToDrive,
  discoverCloudProjects,
  enqueueSyncOp,
  migrateProjectsToDrive,
  processSyncQueue,
  pullProjectFromDrive,
  syncSingleFileUpload,
} from './sync/syncEngine';
import { sha256Hex } from './sync/hashUtils';
import { Loader2, X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

interface ToastMessage {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'warn' | 'error';
}

function makeProjectFromTemplate(tpl: ProjectTemplate, customName?: string): {
  record: ProjectRecord;
  files: ProjectFile[];
} {
  const id = `proj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const now = Date.now();
  const files: ProjectFile[] = Object.entries(tpl.files).map(([path, content]) => ({
    path: normalizePath(path),
    content,
    isBinary: false,
    mimeType: guessMimeType(path),
    updatedAt: now,
  }));
  const folderSet = new Set<string>(tpl.folders || []);
  for (const f of files) {
    for (const p of collectParentFolders(f.path)) folderSet.add(p);
  }
  const record: ProjectRecord = {
    id,
    name: customName || tpl.name.split(' (')[0],
    description: tpl.description,
    language: tpl.language,
    templateId: tpl.id,
    folders: Array.from(folderSet).sort(),
    createdAt: now,
    updatedAt: now,
    storageBackend: 'idb',
    openTabs: tpl.openTabs.filter((t) => files.some((f) => f.path === normalizePath(t))),
    activeTab: files.some((f) => f.path === normalizePath(tpl.activeTab))
      ? normalizePath(tpl.activeTab)
      : files[0]?.path || null,
  };
  return { record, files };
}

export default function App(): React.ReactElement {
  const viewport = useViewportMode();
  const isMobile = viewport === 'mobile';
  const isTablet = viewport === 'tablet';

  const [booted, setBooted] = useState(false);
  const [settings, setSettings] = useState<EditorSettings>(() => loadSettings());
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [files, setFiles] = useState<ProjectFile[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [dirtyTabs, setDirtyTabs] = useState<Set<string>>(() => new Set());
  const [language, setLanguage] = useState<LanguageId>('html');
  const [extensionStates, setExtensionStates] = useState<Map<string, InstalledExtensionState>>(() => new Map());
  const [gitRepo, setGitRepo] = useState<GitRepoState | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);

  const [sidebarView, setSidebarView] = useState<SidebarView>('explorer');
  const [showSidebar, setShowSidebar] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1024 : true));
  const [showPreview, setShowPreview] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 900 : true));
  const [showBottom, setShowBottom] = useState(true);
  const [bottomTab, setBottomTab] = useState<BottomTab>('terminal');
  const [mobileTab, setMobileTab] = useState<MobileTab>('editor');
  const [isFullscreen, setIsFullscreen] = useState(false);

  const sidebarResize = useResizable({ initial: 256, min: 190, max: 460, direction: 'horizontal' });
  const previewResize = useResizable({ initial: 440, min: 260, max: 820, direction: 'horizontal', reverse: true });
  const bottomResize = useResizable({ initial: 210, min: 110, max: 460, direction: 'vertical', reverse: true });

  const [saveState, setSaveState] = useState<SaveState>({ status: 'saved', lastSavedAt: null, backend: 'idb' });
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatusState>({
    state: 'idle',
    runtimeName: 'Ready',
    message: 'Ready — No sign-in required',
    exitCode: null,
  });
  const [logs, setLogs] = useState<OutputLogEntry[]>([]);
  const [debugEntries, setDebugEntries] = useState<DebugEntry[]>([]);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('web');
  const [previewHtml, setPreviewHtml] = useState('');
  const [previewNonce, setPreviewNonce] = useState(1);
  const [previewModeLabel, setPreviewModeLabel] = useState('Sandboxed HTML');
  const [markdownHtml, setMarkdownHtml] = useState('');
  const [sqlResults, setSqlResults] = useState<SqlQueryResult[]>([]);
  const [sqlTables, setSqlTables] = useState<{ name: string; columns: string[] }[]>([]);
  const [plotImageUrl, setPlotImageUrl] = useState<string | null>(null);
  const [consoleMessages, setConsoleMessages] = useState<ConsolePreviewMessage[]>([]);
  const [desktopGuiFramework, setDesktopGuiFramework] = useState<string | null>(null);
  const [cloudHealth, setCloudHealth] = useState<CloudHealthInfo | null>(null);
  const [cloudSession, setCloudSession] = useState<CloudSessionInfo | null>(null);
  const [shellCwd, setShellCwd] = useState('');

  const [showNewProject, setShowNewProject] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [showStorage, setShowStorage] = useState(false);
  const [promptDialog, setPromptDialog] = useState<PromptDialogState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [authSession, setAuthSession] = useState<AuthSessionState>({
    loaded: false,
    configured: false,
    authenticated: false,
    activeAccount: null,
    accounts: [],
    backendReachable: false,
  });
  const [authConfig, setAuthConfig] = useState<AuthConfigStatus | null>(null);
  const [driveQuota, setDriveQuota] = useState<DriveQuotaInfo | null>(null);
  const [cloudProjects, setCloudProjects] = useState<CloudProjectSummary[]>([]);
  const [projectSyncMeta, setProjectSyncMeta] = useState<FileSyncMetadata[]>([]);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [fileSyncStatuses, setFileSyncStatuses] = useState<Record<string, FileSyncStatus>>({});
  const [uploadProgress, setUploadProgress] = useState<UploadProgressState>({
    active: false,
    completed: 0,
    total: 0,
    currentPath: '',
    bytesTransferred: 0,
    totalBytes: 0,
  });
  const [lastSyncAt, setLastSyncAt] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [activeConflict, setActiveConflict] = useState<SyncConflictInfo | null>(null);
  const [showMigration, setShowMigration] = useState(false);
  const [showGoogleSetup, setShowGoogleSetup] = useState(false);

  const editorHandleRef = useRef<EditorHandle | null>(null);
  const terminalHandleRef = useRef<TerminalHandle | null>(null);
  const previewTokenRef = useRef<string>('');
  const activeProcRef = useRef<{ stop: () => void; evalRepl?: (code: string) => void } | null>(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const liveReloadTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncDebounceTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const syncRunningRef = useRef(false);
  const toastIdRef = useRef(1);
  const hiddenZipImportRef = useRef<HTMLInputElement>(null);

  const notify = useCallback((text: string, kind: ToastMessage['kind'] = 'info') => {
    const id = toastIdRef.current++;
    setToasts((prev) => [...prev.slice(-3), { id, text, kind }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  const appendLog = useCallback((stream: OutputLogEntry['stream'], text: string, source?: string) => {
    setLogs((prev) => [
      ...prev.slice(-400),
      { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, timestamp: Date.now(), stream, text, source },
    ]);
  }, []);

  const termWriteLine = useCallback((line: string) => {
    terminalHandleRef.current?.writeln(line);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (isTablet || isMobile) {
      setShowSidebar(false);
    }
  }, [isMobile, isTablet]);

  const refreshStorageStats = useCallback(async () => {
    try {
      const st = await getStorageStats();
      setStorageStats(st);
    } catch {
    }
  }, []);

  const rebuildWebPreview = useCallback(
    (sourceFiles: ProjectFile[], preferredEntry?: string | null) => {
      const bundle = buildPreviewBundle(sourceFiles, preferredEntry);
      previewTokenRef.current = bundle.token;
      setPreviewHtml(bundle.html);
      setPreviewModeLabel(bundle.mode === 'react' ? 'React TSX Sandbox' : 'HTML/JS Sandbox');
      setPreviewNonce((n) => n + 1);
      for (const err of bundle.errors) {
        appendLog('stderr', err, 'Preview');
      }
    },
    [appendLog]
  );

  const loadSyncMetaForActive = useCallback(async (accountSub: string | undefined, projectId: string | undefined) => {
    if (!accountSub || !projectId) {
      setProjectSyncMeta([]);
      setFileSyncStatuses({});
      return;
    }
    try {
      const [metas, queue] = await Promise.all([
        idbListSyncMetaForProject(accountSub, projectId),
        idbListSyncQueue(accountSub),
      ]);
      setProjectSyncMeta(metas);
      setSyncQueue(queue);
      const statusMap: Record<string, FileSyncStatus> = {};
      for (const m of metas) statusMap[m.path] = m.status;
      for (const q of queue) {
        if (q.projectId === projectId && q.op === 'upload-file') {
          statusMap[q.path] = q.status === 'failed' ? 'failed' : q.status === 'running' ? 'syncing' : isOnline ? 'local' : 'offline';
        }
      }
      setFileSyncStatuses(statusMap);
    } catch {
    }
  }, [isOnline]);

  const refreshCloudCatalog = useCallback(async (accountSub: string, email: string) => {
    if (!navigator.onLine) return;
    try {
      const [list, q] = await Promise.all([
        discoverCloudProjects(accountSub, email),
        fetchDriveQuota(accountSub).catch(() => null),
      ]);
      setCloudProjects(list);
      if (q) setDriveQuota(q);
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        setAuthSession((prev) =>
          prev.activeAccount
            ? {
                ...prev,
                activeAccount: { ...prev.activeAccount, status: 'revoked' },
              }
            : prev
        );
      }
    }
  }, []);

  const runSyncQueue = useCallback(
    async (opts: { ignoreBackoff?: boolean; sub?: string; email?: string; activeProjId?: string } = {}) => {
      const sub = opts.sub || authSession.activeAccount?.sub;
      const email = opts.email || authSession.activeAccount?.email;
      if (!sub || !email) return;
      if (syncRunningRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setFileSyncStatuses((prev) => {
          const next = { ...prev };
          for (const k of Object.keys(next)) {
            if (next[k] === 'local' || next[k] === 'syncing') next[k] = 'offline';
          }
          return next;
        });
        return;
      }

      syncRunningRef.current = true;
      setIsSyncing(true);
      try {
        const res = await processSyncQueue(
          sub,
          email,
          {
            onStatusChange: (projId, relPath, status) => {
              if (projId === (opts.activeProjId || project?.id)) {
                setFileSyncStatuses((prev) => ({ ...prev, [relPath]: status }));
              }
            },
            onProgress: (p) => setUploadProgress(p),
            onConflict: (c) => {
              setActiveConflict(c);
              notify(`Sync conflict detected in ${c.path}`, 'warn');
            },
            onAuthError: (err) => {
              notify(err.message || 'Google Drive access expired. Please reconnect.', 'error');
              setAuthSession((prev) =>
                prev.activeAccount
                  ? { ...prev, activeAccount: { ...prev.activeAccount, status: 'revoked' } }
                  : prev
              );
            },
          },
          { ignoreBackoff: opts.ignoreBackoff }
        );
        if (res.synced > 0) setLastSyncAt(Date.now());
        await loadSyncMetaForActive(sub, opts.activeProjId || project?.id);
      } finally {
        syncRunningRef.current = false;
        setIsSyncing(false);
      }
    },
    [authSession.activeAccount?.email, authSession.activeAccount?.sub, loadSyncMetaForActive, notify, project?.id]
  );

  const queueFileSync = useCallback(
    (proj: ProjectRecord, file: ProjectFile, immediate = false) => {
      const acct = authSession.activeAccount;
      if (!acct || acct.status === 'revoked' || !settings.googleAutoSync) return;
      const key = `${acct.sub}::${proj.id}::${file.path}`;
      setFileSyncStatuses((prev) => ({ ...prev, [file.path]: isOnline ? 'local' : 'offline' }));

      const prevTimer = syncDebounceTimersRef.current.get(key);
      if (prevTimer) clearTimeout(prevTimer);

      const enqueueAndRun = async () => {
        syncDebounceTimersRef.current.delete(key);
        await enqueueSyncOp({
          accountSub: acct.sub,
          projectId: proj.id,
          projectName: proj.name,
          op: 'upload-file',
          path: file.path,
          content: file.content,
          isBinary: file.isBinary,
          mimeType: file.mimeType,
        });
        const queue = await idbListSyncQueue(acct.sub);
        setSyncQueue(queue);
        if (navigator.onLine) {
          runSyncQueue({ sub: acct.sub, email: acct.email, activeProjId: proj.id });
        } else {
          setFileSyncStatuses((prev) => ({ ...prev, [file.path]: 'offline' }));
        }
      };

      if (immediate) {
        enqueueAndRun();
      } else {
        const timer = setTimeout(enqueueAndRun, Math.max(1000, Math.min(3000, settings.googleSyncDebounceMs)));
        syncDebounceTimersRef.current.set(key, timer);
      }
    },
    [authSession.activeAccount, isOnline, runSyncQueue, settings.googleAutoSync, settings.googleSyncDebounceMs]
  );

  const queueStructuralSync = useCallback(
    async (
      op: 'create-folder' | 'rename-file' | 'rename-folder' | 'delete-file' | 'delete-folder' | 'create-project',
      proj: ProjectRecord,
      relPath: string,
      oldPath?: string
    ) => {
      const acct = authSession.activeAccount;
      if (!acct || acct.status === 'revoked' || !settings.googleAutoSync) return;
      await enqueueSyncOp({
        accountSub: acct.sub,
        projectId: proj.id,
        projectName: proj.name,
        op,
        path: relPath,
        oldPath,
      });
      setSyncQueue(await idbListSyncQueue(acct.sub));
      if (navigator.onLine) {
        runSyncQueue({ sub: acct.sub, email: acct.email, activeProjId: proj.id });
      }
    },
    [authSession.activeAccount, runSyncQueue, settings.googleAutoSync]
  );

  const overallSyncStatus = useMemo<FileSyncStatus>(() => {
    if (!authSession.authenticated) return 'local';
    if (!isOnline) return 'offline';
    if (isSyncing || uploadProgress.active) return 'syncing';
    if (Object.values(fileSyncStatuses).includes('conflict')) return 'conflict';
    if (syncQueue.some((q) => q.status === 'failed') || Object.values(fileSyncStatuses).includes('failed')) {
      return 'failed';
    }
    if (syncQueue.length > 0 || Object.values(fileSyncStatuses).includes('local')) return 'local';
    return 'synced';
  }, [authSession.authenticated, fileSyncStatuses, isOnline, isSyncing, syncQueue, uploadProgress.active]);

  const cloudIssueCount = useMemo(() => {
    const conflicts = Object.values(fileSyncStatuses).filter((s) => s === 'conflict').length;
    const failed = syncQueue.filter((q) => q.status === 'failed').length;
    return conflicts + failed;
  }, [fileSyncStatuses, syncQueue]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      notify('Back online — syncing queued changes to Google Drive...', 'info');
      runSyncQueue({ ignoreBackoff: true });
    };
    const handleOffline = () => {
      setIsOnline(false);
      notify('Offline mode — edits saved locally and queued for Google Drive.', 'warn');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [notify, runSyncQueue]);

  useEffect(() => {
    let active = true;
    async function initAuth() {
      const params = new URLSearchParams(window.location.search);
      const authStatus = params.get('auth');
      const authReason = params.get('reason');
      if (authStatus) {
        window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      }

      const sess = await fetchAuthSession();
      if (!active) return;
      setAuthSession(sess);

      if (authStatus === 'error') {
        notify(`Google sign-in failed: ${authReason || 'cancelled'}`, 'error');
      } else if (authStatus === 'success' && sess.authenticated && sess.activeAccount) {
        notify(`Signed in as ${sess.activeAccount.email}`, 'success');
        const allProjs = await listProjects();
        if (active && allProjs.length > 0) {
          setShowMigration(true);
        }
      }

      if (sess.authenticated && sess.activeAccount) {
        await loadSyncMetaForActive(sess.activeAccount.sub, project?.id);
        refreshCloudCatalog(sess.activeAccount.sub, sess.activeAccount.email);
        if (navigator.onLine) {
          runSyncQueue({ sub: sess.activeAccount.sub, email: sess.activeAccount.email, activeProjId: project?.id });
        }
      }
    }
    if (booted) initAuth();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booted]);

  useEffect(() => {
    loadSyncMetaForActive(authSession.activeAccount?.sub, project?.id);
  }, [authSession.activeAccount?.sub, loadSyncMetaForActive, project?.id]);

  const handleGoogleSignIn = useCallback(
    async (prompt = 'select_account consent') => {
      const cfg = await fetchAuthConfig();
      setAuthConfig(cfg);
      if (!cfg.reachable || !cfg.configured) {
        setShowGoogleSetup(true);
        return;
      }
      startGoogleOAuthRedirect(prompt);
    },
    []
  );

  const handleGoogleSwitchAccount = useCallback(
    async (sub: string) => {
      try {
        const res = await switchGoogleAccount(sub);
        setAuthSession((prev) => ({ ...prev, activeAccount: res.activeAccount, accounts: res.accounts }));
        setCloudProjects([]);
        setDriveQuota(null);
        await loadSyncMetaForActive(res.activeAccount.sub, project?.id);
        await refreshCloudCatalog(res.activeAccount.sub, res.activeAccount.email);
        notify(`Switched to ${res.activeAccount.email}`, 'success');
      } catch (err) {
        notify(`Account switch failed: ${(err as Error).message}`, 'error');
      }
    },
    [loadSyncMetaForActive, notify, project?.id, refreshCloudCatalog]
  );

  const handleGoogleSignOut = useCallback(
    async (revoke = false) => {
      try {
        const res = await logoutGoogleAccount({ revoke });
        setAuthSession((prev) => ({
          ...prev,
          authenticated: res.authenticated,
          activeAccount: res.activeAccount || null,
          accounts: res.accounts || [],
        }));
        if (!res.authenticated) {
          setCloudProjects([]);
          setDriveQuota(null);
          setProjectSyncMeta([]);
          setSyncQueue([]);
          setFileSyncStatuses({});
          notify(revoke ? 'Disconnected and revoked Google Drive access. Local files preserved.' : 'Signed out — Guest Mode active. Local files preserved.', 'info');
        } else if (res.activeAccount) {
          notify(`Signed out. Active account is now ${res.activeAccount.email}`, 'info');
          loadSyncMetaForActive(res.activeAccount.sub, project?.id);
        }
      } catch (err) {
        notify(`Sign-out error: ${(err as Error).message}`, 'error');
      }
    },
    [loadSyncMetaForActive, notify, project?.id]
  );

  const handleMigrateProjects = useCallback(
    async (targetIds?: string[]) => {
      const acct = authSession.activeAccount;
      if (!acct) return;
      const list = targetIds
        ? projects.filter((p) => targetIds.includes(p.id))
        : projects;
      if (list.length === 0) return;

      setIsSyncing(true);
      try {
        const entries: { project: ProjectRecord; files: ProjectFile[] }[] = [];
        for (const p of list) {
          const pf = p.id === project?.id ? files : await loadProjectFiles(p);
          entries.push({ project: p, files: pf });
        }
        const res = await migrateProjectsToDrive(
          acct.sub,
          acct.email,
          entries,
          (prog) => setUploadProgress(prog),
          (conflict) => setActiveConflict(conflict)
        );
        setLastSyncAt(Date.now());
        await loadSyncMetaForActive(acct.sub, project?.id);
        await refreshCloudCatalog(acct.sub, acct.email);
        if (res.errors.length > 0) {
          notify(`Migrated ${res.uploadedFiles} file(s) with ${res.errors.length} error(s). Local files intact.`, 'warn');
        } else {
          notify(
            `Migrated ${res.uploadedFiles} file(s) to Google Drive (${res.skippedFiles} unchanged). Local files preserved.`,
            'success'
          );
        }
      } finally {
        setIsSyncing(false);
      }
    },
    [authSession.activeAccount, files, loadSyncMetaForActive, notify, project?.id, projects, refreshCloudCatalog]
  );

  const handlePullCloudProject = useCallback(
    async (summary: CloudProjectSummary) => {
      const acct = authSession.activeAccount;
      if (!acct) return;
      try {
        notify(`Downloading "${summary.name}" from Google Drive...`, 'info');
        const pulled = await pullProjectFromDrive(acct.sub, acct.email, summary);
        const backend = await saveProjectAndFiles(pulled.record, pulled.files);
        pulled.record.storageBackend = backend;
        setProjects(await listProjects());
        setProject(pulled.record);
        setFiles(pulled.files);
        setLanguage(pulled.record.language);
        setOpenTabs(pulled.record.openTabs);
        setActiveTab(pulled.record.activeTab);
        setLastActiveProjectId(pulled.record.id);
        setGitRepo(await loadOrInitGitRepo(pulled.record.id, pulled.files));
        rebuildWebPreview(pulled.files, pulled.record.activeTab);
        await loadSyncMetaForActive(acct.sub, pulled.record.id);
        notify(`Pulled "${summary.name}" (${pulled.files.length} files) from Google Drive`, 'success');
      } catch (err) {
        notify(`Pull failed: ${(err as Error).message}`, 'error');
      }
    },
    [authSession.activeAccount, loadSyncMetaForActive, notify, rebuildWebPreview]
  );

  const handleResolveConflict = useCallback(
    async (strategy: 'keep-local' | 'keep-cloud' | 'keep-both') => {
      const c = activeConflict;
      const acct = authSession.activeAccount;
      if (!c || !acct || !project) {
        setActiveConflict(null);
        return;
      }
      setActiveConflict(null);
      try {
        if (strategy === 'keep-local') {
          await syncSingleFileUpload(
            acct.sub,
            acct.email,
            c.projectId,
            project.name,
            {
              path: c.path,
              content: c.localContent,
              isBinary: c.isBinary,
              mimeType: c.mimeType,
              updatedAt: Date.now(),
            },
            { forceOverwrite: true }
          );
          setFileSyncStatuses((prev) => ({ ...prev, [c.path]: 'synced' }));
          notify(`Overwrote Google Drive copy with local ${c.path}`, 'success');
        } else if (strategy === 'keep-cloud') {
          const nextFiles = files.map((f) =>
            f.path === c.path ? { ...f, content: c.remoteContent, updatedAt: Date.parse(c.remoteModifiedTime) || Date.now() } : f
          );
          setFiles(nextFiles);
          await saveProjectAndFiles(project, nextFiles);
          await idbSaveSyncMeta({
            key: syncMetaKey(acct.sub, c.projectId, c.path),
            accountSub: acct.sub,
            projectId: c.projectId,
            path: c.path,
            kind: 'file',
            driveFileId: c.driveFileId,
            contentHash: await sha256Hex(c.remoteContent),
            localUpdatedAt: Date.parse(c.remoteModifiedTime) || Date.now(),
            remoteModifiedTime: c.remoteModifiedTime,
            lastSyncedAt: Date.now(),
            status: 'synced',
            retryCount: 0,
          });
          setFileSyncStatuses((prev) => ({ ...prev, [c.path]: 'synced' }));
          notify(`Updated local ${c.path} from Google Drive`, 'success');
        } else {
          const ext = extname(c.path);
          const dir = dirname(c.path);
          const base = basename(c.path).slice(0, ext ? -ext.length : undefined);
          const copyPath = joinPath(dir, `${base}.cloud-copy${ext}`);
          const copyFile: ProjectFile = {
            path: copyPath,
            content: c.remoteContent,
            isBinary: c.isBinary,
            mimeType: c.mimeType || guessMimeType(copyPath),
            updatedAt: Date.now(),
          };
          const nextFiles = [...files, copyFile];
          setFiles(nextFiles);
          await saveProjectAndFiles(project, nextFiles);
          await syncSingleFileUpload(
            acct.sub,
            acct.email,
            c.projectId,
            project.name,
            { path: c.path, content: c.localContent, isBinary: c.isBinary, mimeType: c.mimeType, updatedAt: Date.now() },
            { forceOverwrite: true }
          );
          await syncSingleFileUpload(acct.sub, acct.email, c.projectId, project.name, copyFile);
          await loadSyncMetaForActive(acct.sub, c.projectId);
          notify(`Saved both versions (${c.path} and ${copyPath})`, 'success');
        }
        setLastSyncAt(Date.now());
      } catch (err) {
        notify(`Conflict resolution failed: ${(err as Error).message}`, 'error');
      }
    },
    [activeConflict, authSession.activeAccount, files, loadSyncMetaForActive, notify, project]
  );

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      const data = ev.data as {
        __trizhaxPreview?: boolean;
        token?: string;
        level?: ConsolePreviewMessage['level'];
        args?: string[];
      };
      if (!data || !data.__trizhaxPreview) return;
      if (data.token !== previewTokenRef.current) return;
      if (data.level === 'clear') {
        setConsoleMessages([]);
        return;
      }
      const args = Array.isArray(data.args) ? data.args : [];
      setConsoleMessages((prev) => [
        ...prev.slice(-150),
        { id: `${Date.now()}-${Math.random()}`, level: data.level || 'log', args, timestamp: Date.now() },
      ]);
      if (data.level === 'error') {
        appendLog('stderr', args.join(' '), 'Preview');
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [appendLog]);

  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const extMap = await loadExtensionStates();
      if (cancelled) return;
      setExtensionStates(extMap);

      const shared = await parseShareUrlHash(window.location.hash);
      let loadedList = await listProjects();

      let targetProject: ProjectRecord | null = null;
      let targetFiles: ProjectFile[] = [];

      if (shared && shared.files.length > 0) {
        const now = Date.now();
        const id = `shared-${now.toString(36)}`;
        const normFiles: ProjectFile[] = shared.files.map((f) => ({
          path: normalizePath(f.path),
          content: f.content,
          mimeType: guessMimeType(f.path),
          updatedAt: now,
        }));
        const folders = Array.from(new Set(normFiles.flatMap((f) => collectParentFolders(f.path)))).sort();
        targetProject = {
          id,
          name: `${shared.name || 'Shared'}`,
          description: 'Imported from share link',
          language: shared.language || 'html',
          folders,
          createdAt: now,
          updatedAt: now,
          storageBackend: 'idb',
          openTabs: normFiles.slice(0, 4).map((f) => f.path),
          activeTab: shared.activeTab && normFiles.some((f) => f.path === shared.activeTab)
            ? shared.activeTab
            : normFiles[0]?.path || null,
        };
        targetFiles = normFiles;
        const backend = await saveProjectAndFiles(targetProject, targetFiles);
        targetProject.storageBackend = backend;
        loadedList = await listProjects();
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
        notify(`Loaded shared project "${targetProject.name}"`, 'success');
      } else if (loadedList.length > 0) {
        const lastId = getLastActiveProjectId();
        targetProject = loadedList.find((p) => p.id === lastId) || loadedList[0];
        targetFiles = await loadProjectFiles(targetProject);
        if (targetFiles.length === 0) {
          const fallback = makeProjectFromTemplate(PROJECT_TEMPLATES[0]);
          targetFiles = fallback.files;
        }
      } else {
        const defaultTpl =
          PROJECT_TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID) || PROJECT_TEMPLATES[0];
        const created = makeProjectFromTemplate(defaultTpl);
        const backend = await saveProjectAndFiles(created.record, created.files);
        targetProject = { ...created.record, storageBackend: backend };
        targetFiles = created.files;
        loadedList = [targetProject];
      }

      if (cancelled || !targetProject) return;

      setProjects(loadedList);
      setProject(targetProject);
      setFiles(targetFiles);
      setLanguage(targetProject.language);
      setOpenTabs(targetProject.openTabs.length > 0 ? targetProject.openTabs : targetFiles.slice(0, 1).map((f) => f.path));
      setActiveTab(targetProject.activeTab || targetFiles[0]?.path || null);
      setLastActiveProjectId(targetProject.id);
      setSaveState({ status: 'saved', lastSavedAt: targetProject.updatedAt, backend: targetProject.storageBackend });

      const repo = await loadOrInitGitRepo(targetProject.id, targetFiles);
      if (!cancelled) setGitRepo(repo);

      rebuildWebPreview(targetFiles, targetProject.activeTab);
      refreshStorageStats();
      setBooted(true);
    }

    boot();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const persistProjectNow = useCallback(
    async (proj: ProjectRecord, projFiles: ProjectFile[], tabs: string[], curTab: string | null, curLang: LanguageId) => {
      setSaveState((prev) => ({ ...prev, status: 'saving' }));
      try {
        const updated: ProjectRecord = {
          ...proj,
          language: curLang,
          openTabs: tabs,
          activeTab: curTab,
          updatedAt: Date.now(),
        };
        const backend = await saveProjectAndFiles(updated, projFiles);
        setProject({ ...updated, storageBackend: backend });
        setProjects((prev) =>
          [...prev.filter((p) => p.id !== updated.id), { ...updated, storageBackend: backend }].sort(
            (a, b) => b.updatedAt - a.updatedAt
          )
        );
        setDirtyTabs(new Set());
        setSaveState({ status: 'saved', lastSavedAt: Date.now(), backend });
        refreshStorageStats();
      } catch (err) {
        const msg = (err as Error).message || 'Storage quota exceeded';
        setSaveState((prev) => ({ ...prev, status: 'error', errorMessage: msg }));
        notify(`Auto-save failed: ${msg}. Export a ZIP backup.`, 'error');
      }
    },
    [notify, refreshStorageStats]
  );

  const scheduleAutoSave = useCallback(
    (nextFiles: ProjectFile[], nextTabs: string[], nextActive: string | null, nextLang: LanguageId, nextFolders?: string[]) => {
      if (!project) return;
      const projObj = nextFolders ? { ...project, folders: nextFolders } : project;
      if (nextFolders) setProject(projObj);
      setSaveState((prev) => ({ ...prev, status: 'unsaved' }));
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = setTimeout(() => {
        persistProjectNow(projObj, nextFiles, nextTabs, nextActive, nextLang);
      }, settings.autoSaveDelayMs);
    },
    [persistProjectNow, project, settings.autoSaveDelayMs]
  );

  useEffect(() => {
    if (!booted) return;
    const liveServerEnabled =
      settings.liveServerAutoReload && isExtensionActive(extensionStates, 'trizhax.live-server');
    if (!liveServerEnabled) return;

    if (liveReloadTimerRef.current) clearTimeout(liveReloadTimerRef.current);
    liveReloadTimerRef.current = setTimeout(() => {
      const curFile = files.find((f) => f.path === activeTab);
      if (curFile && curFile.path.endsWith('.md') && isExtensionActive(extensionStates, 'trizhax.markdown-preview')) {
        setMarkdownHtml(renderSafeMarkdown(curFile.content));
        setPreviewMode('markdown');
        setPreviewModeLabel('Markdown Preview');
      } else if (curFile && detectDesktopGuiFramework(curFile.path, curFile.content)) {
        setDesktopGuiFramework(detectDesktopGuiFramework(curFile.path, curFile.content));
        setPreviewMode('desktop-gui');
        setPreviewModeLabel('Desktop GUI (Cloud)');
      } else if (
        files.some((f) => /\.(html|htm|css|tsx|jsx)$/.test(f.path)) &&
        previewMode === 'web'
      ) {
        rebuildWebPreview(files, activeTab);
      }
    }, 450);
    return () => {
      if (liveReloadTimerRef.current) clearTimeout(liveReloadTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, activeTab, booted, settings.liveServerAutoReload]);

  const problems = useMemo<ProblemDiagnostic[]>(() => {
    const eslintOn = isExtensionActive(extensionStates, 'trizhax.eslint');
    const pyOn = isExtensionActive(extensionStates, 'trizhax.python-tools');
    if (!eslintOn && !pyOn) return [];
    return lintProject(files).filter((d) => {
      if (d.source === 'Python Tools') return pyOn;
      return eslintOn;
    });
  }, [extensionStates, files]);

  const gitChangesCount = useMemo(() => {
    if (!gitRepo) return 0;
    return computeGitStatus(gitRepo, files).length;
  }, [files, gitRepo]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activeTab) || null,
    [activeTab, files]
  );

  const handleStop = useCallback(() => {
    if (activeProcRef.current) {
      activeProcRef.current.stop();
      activeProcRef.current = null;
    }
    setRuntimeStatus({
      state: 'stopped',
      runtimeName: 'Stopped',
      message: 'Execution stopped',
      exitCode: 130,
    });
  }, []);

  const runTarget = useCallback(
    async (explicitPath?: string) => {
      if (!project) return;
      handleStop();

      const langDef = getLanguageDef(language);
      let entryFileObj =
        (explicitPath && files.find((f) => f.path === normalizePath(explicitPath))) ||
        (activeTab && files.find((f) => f.path === activeTab)) ||
        null;

      if (!entryFileObj) {
        for (const cand of langDef.entryCandidates) {
          const hit = files.find((f) => f.path === cand);
          if (hit) {
            entryFileObj = hit;
            break;
          }
        }
      }
      if (!entryFileObj) entryFileObj = files[0] || null;
      if (!entryFileObj) {
        notify('Create a file first before running.', 'warn');
        return;
      }

      const filePath = entryFileObj.path;
      const code = entryFileObj.content;
      const ext = extname(filePath);
      const detectedExtLang = detectLanguageId(filePath);
      const preserveNodeJs =
        !explicitPath && language === 'nodejs' && ['.js', '.mjs', '.cjs'].includes(ext);
      const effectiveLang: LanguageId = preserveNodeJs
        ? 'nodejs'
        : explicitPath
        ? detectedExtLang || language
        : detectedExtLang || language;

      await persistProjectNow(project, files, openTabs, activeTab, language);

      const guiFramework = detectDesktopGuiFramework(filePath, code);
      if (guiFramework) {
        setDesktopGuiFramework(guiFramework);
        setPreviewMode('desktop-gui');
        setPreviewModeLabel(`${guiFramework} (Cloud)`);
        if (isMobile) setMobileTab('preview');
        else setShowPreview(true);
        appendLog('system', `Detected ${guiFramework} in ${filePath}. Routing to isolated Linux noVNC runner...`, 'GUI');
        termWriteLine(`\x1b[1;35m[Desktop GUI]\x1b[0m ${guiFramework} detected in ${filePath}.`);

        if (!settings.cloudRunnerUrl) {
          setRuntimeStatus({
            state: 'error',
            runtimeName: guiFramework,
            message: 'Cloud Linux runner not configured',
            exitCode: null,
          });
          setShowBottom(true);
          setBottomTab('output');
          appendLog('warn', 'Desktop GUI apps require an isolated Linux X11 + noVNC session. Start cloud-runner/ and set its URL in Settings.', 'GUI');
          return;
        }

        setRuntimeStatus({ state: 'loading', runtimeName: guiFramework, message: 'Launching isolated noVNC session...' });
        const proc = await executeInCloudRunner(
          settings.cloudRunnerUrl,
          settings.cloudRunnerToken,
          effectiveLang,
          filePath,
          files,
          true,
          {
            onStdout: (txt) => {
              appendLog('stdout', txt, 'Cloud GUI');
              termWriteLine(txt);
            },
            onStderr: (txt) => {
              appendLog('stderr', txt, 'Cloud GUI');
              termWriteLine(`\x1b[31m${txt}\x1b[0m`);
            },
            onSession: (sess) => setCloudSession(sess),
            onExit: (exitCode) => {
              activeProcRef.current = null;
              setRuntimeStatus({
                state: exitCode === 0 ? 'idle' : 'error',
                runtimeName: guiFramework,
                message: exitCode === 0 ? 'noVNC session running' : `Exited with code ${exitCode}`,
                exitCode,
              });
            },
          }
        );
        activeProcRef.current = proc;
        return;
      }

      if (effectiveLang === 'html' || effectiveLang === 'css' || effectiveLang === 'react' || ext === '.html' || ext === '.tsx' || ext === '.jsx') {
        setConsoleMessages([]);
        rebuildWebPreview(files, filePath);
        setPreviewMode('web');
        if (isMobile) setMobileTab('preview');
        else setShowPreview(true);
        appendLog('success', `Live Preview updated (${filePath}) inside opaque-origin sandbox.`, 'Preview');
        termWriteLine(`\x1b[1;32m✔\x1b[0m Live Preview built from ${filePath}`);
        setRuntimeStatus({
          state: 'idle',
          runtimeName: 'Web Preview',
          message: 'Preview running (sandboxed)',
          exitCode: 0,
        });
        return;
      }

      if (effectiveLang === 'markdown' || ext === '.md') {
        setMarkdownHtml(renderSafeMarkdown(code));
        setPreviewMode('markdown');
        setPreviewModeLabel('Markdown Preview');
        if (isMobile) setMobileTab('preview');
        else setShowPreview(true);
        setRuntimeStatus({ state: 'idle', runtimeName: 'Markdown', message: 'Rendered sanitized Markdown', exitCode: 0 });
        return;
      }

      if (effectiveLang === 'sql' || ext === '.sql') {
        setRuntimeStatus({ state: 'running', runtimeName: 'sql.js SQLite', message: `Executing ${filePath}...` });
        appendLog('system', `Running SQLite script ${filePath}...`, 'SQL');
        try {
          const res = await runSqliteScript(code);
          setSqlResults(res.results);
          setSqlTables(res.tables);
          setPreviewMode('sql');
          setPreviewModeLabel('SQLite Results');
          if (isMobile) setMobileTab('preview');
          else setShowPreview(true);
          appendLog('success', `SQLite executed in ${res.totalDurationMs}ms (${res.results.length} result set(s)).`, 'SQL');
          termWriteLine(`\x1b[1;32m✔\x1b[0m SQLite executed ${filePath} in ${res.totalDurationMs}ms (${res.results.length} result set(s))`);
          setRuntimeStatus({ state: 'idle', runtimeName: 'SQLite WASM', message: `Done (${res.totalDurationMs}ms)`, exitCode: 0 });
        } catch (err) {
          const msg = (err as Error).message;
          appendLog('stderr', `SQLite Error: ${msg}`, 'SQL');
          termWriteLine(`\x1b[31mSQLite Error: ${msg}\x1b[0m`);
          setShowBottom(true);
          setBottomTab('output');
          setRuntimeStatus({ state: 'error', runtimeName: 'SQLite WASM', message: 'SQL Error', exitCode: 1 });
        }
        return;
      }

      if (effectiveLang === 'python' || ext === '.py' || ext === '.pyw') {
        if (!isMobile) setShowBottom(true);
        else setMobileTab('terminal');
        setBottomTab('terminal');
        setRuntimeStatus({ state: 'loading', runtimeName: 'Pyodide WASM', message: 'Starting Python WASM...' });
        appendLog('system', `Running ${filePath} via Pyodide WebAssembly...`, 'Python');
        termWriteLine(`\x1b[1;36m$ python3 ${filePath}\x1b[0m`);

        const proc = pyodideManager.run(code, files, settings.pyodideIndexUrl, {
          onStatus: (message, progress) => {
            setRuntimeStatus({ state: 'loading', runtimeName: 'Pyodide WASM', message, progress });
            appendLog('info', message, 'Pyodide');
          },
          onStdout: (line) => {
            appendLog('stdout', line, 'Python');
            termWriteLine(line);
          },
          onStderr: (line) => {
            appendLog('stderr', line, 'Python');
            termWriteLine(`\x1b[31m${line}\x1b[0m`);
          },
          onPlotImage: (dataUrl) => {
            setPlotImageUrl(dataUrl);
            setPreviewMode('plot');
            setPreviewModeLabel('Matplotlib Plot');
            if (isMobile) setMobileTab('preview');
            else setShowPreview(true);
          },
          onExit: (exitCode, durationMs) => {
            activeProcRef.current = null;
            if (exitCode === 0) {
              appendLog('success', `Process exited with code 0 (${durationMs}ms).`, 'Python');
              termWriteLine(`\x1b[1;32m✔ Exited with code 0 (${durationMs}ms)\x1b[0m`);
            } else {
              appendLog('stderr', `Process exited with code ${exitCode} (${durationMs}ms).`, 'Python');
            }
            terminalHandleRef.current?.prompt();
            setRuntimeStatus({
              state: exitCode === 0 ? 'idle' : 'error',
              runtimeName: 'Pyodide WASM',
              message: exitCode === 0 ? `Done (${durationMs}ms)` : `Exit ${exitCode}`,
              exitCode,
            });
          },
        });
        activeProcRef.current = proc;
        return;
      }

      if (
        effectiveLang !== 'nodejs' &&
        (effectiveLang === 'javascript' ||
          effectiveLang === 'typescript' ||
          ext === '.js' ||
          ext === '.ts' ||
          ext === '.mjs' ||
          ext === '.mts')
      ) {
        if (!isMobile) setShowBottom(true);
        else setMobileTab('terminal');
        setBottomTab('terminal');
        setRuntimeStatus({ state: 'running', runtimeName: 'JS/TS Worker', message: `Running ${filePath}...` });
        appendLog('system', `Running ${filePath} in isolated Web Worker...`, effectiveLang === 'typescript' ? 'TS' : 'JS');
        termWriteLine(`\x1b[1;36m$ node ${filePath}\x1b[0m`);

        const proc = runJsInWorker(filePath, code, {
          onStdout: (line) => {
            appendLog('stdout', line, 'Worker');
            termWriteLine(line);
          },
          onStderr: (line) => {
            appendLog('stderr', line, 'Worker');
            termWriteLine(`\x1b[31m${line}\x1b[0m`);
          },
          onSystem: (line) => {
            appendLog('system', line, 'Worker');
            termWriteLine(`\x1b[33m${line}\x1b[0m`);
          },
          onExit: (exitCode, durationMs) => {
            activeProcRef.current = null;
            if (exitCode === 0) {
              appendLog('success', `Exited with code 0 (${durationMs}ms).`, 'Worker');
              termWriteLine(`\x1b[1;32m✔ Exited with code 0 (${durationMs}ms)\x1b[0m`);
            }
            terminalHandleRef.current?.prompt();
            setRuntimeStatus({
              state: exitCode === 0 ? 'idle' : 'error',
              runtimeName: 'JS/TS Worker',
              message: exitCode === 0 ? `Done (${durationMs}ms)` : `Exit ${exitCode}`,
              exitCode,
            });
          },
        });
        activeProcRef.current = proc;
        return;
      }

      if (effectiveLang === 'json' || ext === '.json') {
        setShowBottom(true);
        setBottomTab('output');
        try {
          JSON.parse(code);
          appendLog('success', `${filePath} is valid JSON.`, 'JSON');
          setRuntimeStatus({ state: 'idle', runtimeName: 'JSON', message: 'Valid JSON', exitCode: 0 });
        } catch (err) {
          appendLog('stderr', `Invalid JSON: ${(err as Error).message}`, 'JSON');
          setRuntimeStatus({ state: 'error', runtimeName: 'JSON', message: 'Syntax error', exitCode: 1 });
        }
        return;
      }

      if (effectiveLang === 'bash' || ext === '.sh' || ext === '.bash') {
        if (!isMobile) setShowBottom(true);
        else setMobileTab('terminal');
        setBottomTab('terminal');
        termWriteLine(`\x1b[1;36m$ bash ${filePath}\x1b[0m`);
        const res = executeShellScript(code, makeShellContext());
        setShellCwd(res.nextCwd);
        res.stdout.forEach((s) => {
          termWriteLine(s);
          appendLog('stdout', s, 'Shell');
        });
        res.stderr.forEach((s) => {
          termWriteLine(`\x1b[31m${s}\x1b[0m`);
          appendLog('stderr', s, 'Shell');
        });
        terminalHandleRef.current?.prompt();
        setRuntimeStatus({ state: 'idle', runtimeName: 'Workspace Shell', message: 'Script complete', exitCode: 0 });
        return;
      }

      if (!settings.cloudRunnerUrl) {
        setShowBottom(true);
        setBottomTab('output');
        const msg = `${langDef.label} requires the isolated Cloud Linux Runner (${langDef.runtimeName}). Start cloud-runner/ via Docker Compose and configure its URL in Settings.`;
        appendLog('warn', msg, langDef.shortLabel);
        termWriteLine(`\x1b[33m[Cloud Runtime Required]\x1b[0m ${msg}`);
        terminalHandleRef.current?.prompt();
        setRuntimeStatus({
          state: 'error',
          runtimeName: langDef.label,
          message: 'Cloud Runner URL not set',
          exitCode: null,
        });
        notify(`${langDef.shortLabel} needs the Cloud Linux Runner (configure in Settings).`, 'warn');
        return;
      }

      setShowBottom(true);
      setBottomTab('output');
      setRuntimeStatus({ state: 'running', runtimeName: langDef.label, message: `Executing in Cloud Runner...` });
      appendLog('system', `Sending ${filePath} (${langDef.label}) to isolated Cloud Runner...`, langDef.shortLabel);
      const proc = await executeInCloudRunner(
        settings.cloudRunnerUrl,
        settings.cloudRunnerToken,
        effectiveLang,
        filePath,
        files,
        false,
        {
          onStdout: (txt) => {
            appendLog('stdout', txt, langDef.shortLabel);
            termWriteLine(txt);
          },
          onStderr: (txt) => {
            appendLog('stderr', txt, langDef.shortLabel);
            termWriteLine(`\x1b[31m${txt}\x1b[0m`);
          },
          onSession: (sess) => setCloudSession(sess),
          onExit: (exitCode, durationMs) => {
            activeProcRef.current = null;
            terminalHandleRef.current?.prompt();
            setRuntimeStatus({
              state: exitCode === 0 ? 'idle' : 'error',
              runtimeName: langDef.label,
              message: exitCode === 0 ? `Done (${durationMs}ms)` : `Exit ${exitCode}`,
              exitCode,
            });
          },
        }
      );
      activeProcRef.current = proc;
    },
    [activeTab, appendLog, files, handleStop, isMobile, language, notify, openTabs, persistProjectNow, project, rebuildWebPreview, settings, termWriteLine]
  );

  const handleFormat = useCallback(async () => {
    if (!activeFile || activeFile.isBinary) return;
    if (!isExtensionActive(extensionStates, 'trizhax.prettier')) {
      notify('Enable the Prettier Formatter extension first.', 'warn');
      return;
    }
    try {
      const { formatted, engine } = await formatCode(activeFile.path, activeFile.content, settings.tabSize);
      const nextFiles = files.map((f) =>
        f.path === activeFile.path ? { ...f, content: formatted, updatedAt: Date.now() } : f
      );
      setFiles(nextFiles);
      setDirtyTabs((prev) => new Set([...prev, activeFile.path]));
      scheduleAutoSave(nextFiles, openTabs, activeTab, language);
      notify(`Formatted with ${engine}`, 'success');
    } catch (err) {
      notify(`Format failed: ${(err as Error).message}`, 'error');
    }
  }, [activeFile, activeTab, extensionStates, files, language, notify, openTabs, scheduleAutoSave, settings.tabSize]);

  const handleSaveNow = useCallback(async () => {
    if (!project) return;
    let nextFiles = files;
    if (settings.formatOnSave && activeFile && !activeFile.isBinary && isExtensionActive(extensionStates, 'trizhax.prettier')) {
      try {
        const { formatted } = await formatCode(activeFile.path, activeFile.content, settings.tabSize);
        nextFiles = files.map((f) => (f.path === activeFile.path ? { ...f, content: formatted, updatedAt: Date.now() } : f));
        setFiles(nextFiles);
      } catch {
      }
    }
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    await persistProjectNow(project, nextFiles, openTabs, activeTab, language);
    if (activeFile && !activeFile.isBinary && authSession.authenticated) {
      const updatedFile = nextFiles.find((f) => f.path === activeFile.path);
      if (updatedFile) queueFileSync(project, updatedFile, true);
    }
    notify(authSession.authenticated ? 'Saved locally & queued for Google Drive' : 'Project saved locally', 'success');
  }, [activeFile, activeTab, authSession.authenticated, extensionStates, files, language, notify, openTabs, persistProjectNow, project, queueFileSync, settings.formatOnSave, settings.tabSize]);

  const handleOpenFile = useCallback(
    (path: string) => {
      const norm = normalizePath(path);
      if (!files.some((f) => f.path === norm)) return;
      setOpenTabs((prev) => (prev.includes(norm) ? prev : [...prev, norm]));
      setActiveTab(norm);
      const detected = detectLanguageId(norm);
      if (detected) setLanguage(detected);
      if (isMobile) setMobileTab('editor');
      scheduleAutoSave(files, openTabs.includes(norm) ? openTabs : [...openTabs, norm], norm, detected || language);
    },
    [files, isMobile, language, openTabs, scheduleAutoSave]
  );

  const handleCloseTab = useCallback(
    (path: string) => {
      setOpenTabs((prev) => {
        const idx = prev.indexOf(path);
        const next = prev.filter((p) => p !== path);
        const nextActive = activeTab === path ? next[Math.min(idx, next.length - 1)] || null : activeTab;
        setActiveTab(nextActive);
        scheduleAutoSave(files, next, nextActive, language);
        return next;
      });
    },
    [activeTab, files, language, scheduleAutoSave]
  );

  const handleEditorChange = useCallback(
    (val: string) => {
      if (!activeTab) return;
      const nextFiles = files.map((f) => (f.path === activeTab ? { ...f, content: val, updatedAt: Date.now() } : f));
      setFiles(nextFiles);
      setDirtyTabs((prev) => {
        if (prev.has(activeTab)) return prev;
        const n = new Set(prev);
        n.add(activeTab);
        return n;
      });
      scheduleAutoSave(nextFiles, openTabs, activeTab, language);
      if (project) {
        const edited = nextFiles.find((f) => f.path === activeTab);
        if (edited) queueFileSync(project, edited, false);
      }
    },
    [activeTab, files, language, openTabs, project, queueFileSync, scheduleAutoSave]
  );

  const handleCreateFile = useCallback(
    (rawPath: string, content = '') => {
      const norm = normalizePath(rawPath);
      if (!norm) return;
      const existing = files.find((f) => f.path === norm);
      if (existing) {
        handleOpenFile(norm);
        return;
      }
      const nextFile: ProjectFile = {
        path: norm,
        content,
        mimeType: guessMimeType(norm),
        updatedAt: Date.now(),
      };
      const nextFiles = [...files, nextFile];
      const nextFolders = Array.from(new Set([...(project?.folders || []), ...collectParentFolders(norm)])).sort();
      const nextTabs = openTabs.includes(norm) ? openTabs : [...openTabs, norm];
      setFiles(nextFiles);
      setOpenTabs(nextTabs);
      setActiveTab(norm);
      scheduleAutoSave(nextFiles, nextTabs, norm, language, nextFolders);
      if (project) queueFileSync(project, nextFile, true);
      notify(`Created ${norm}`, 'success');
    },
    [files, handleOpenFile, language, notify, openTabs, project, queueFileSync, scheduleAutoSave]
  );

  const handleCreateFolder = useCallback(
    (rawPath: string) => {
      const norm = normalizePath(rawPath);
      if (!norm || !project) return;
      const nextFolders = Array.from(new Set([...project.folders, ...collectParentFolders(norm), norm])).sort();
      scheduleAutoSave(files, openTabs, activeTab, language, nextFolders);
      queueStructuralSync('create-folder', project, norm);
      notify(`Created folder ${norm}/`, 'success');
    },
    [activeTab, files, language, notify, openTabs, project, queueStructuralSync, scheduleAutoSave]
  );

  const handleRenamePath = useCallback(
    (oldPath: string, newPath: string, isFolder: boolean) => {
      const from = normalizePath(oldPath);
      const to = normalizePath(newPath);
      if (!from || !to || from === to || !project) return;

      let nextFiles: ProjectFile[];
      let nextFolders: string[];
      let nextTabs: string[];
      let nextActive = activeTab;

      if (isFolder) {
        const prefix = `${from}/`;
        nextFiles = files.map((f) =>
          f.path.startsWith(prefix) ? { ...f, path: `${to}/${f.path.slice(prefix.length)}`, updatedAt: Date.now() } : f
        );
        nextFolders = project.folders.map((d) =>
          d === from ? to : d.startsWith(prefix) ? `${to}/${d.slice(prefix.length)}` : d
        );
        nextTabs = openTabs.map((t) => (t.startsWith(prefix) ? `${to}/${t.slice(prefix.length)}` : t));
        if (nextActive && nextActive.startsWith(prefix)) {
          nextActive = `${to}/${nextActive.slice(prefix.length)}`;
        }
      } else {
        if (files.some((f) => f.path === to)) {
          notify(`A file already exists at "${to}".`, 'warn');
          return;
        }
        nextFiles = files.map((f) => (f.path === from ? { ...f, path: to, updatedAt: Date.now() } : f));
        nextFolders = Array.from(new Set([...project.folders, ...collectParentFolders(to)])).sort();
        nextTabs = openTabs.map((t) => (t === from ? to : t));
        if (nextActive === from) nextActive = to;
      }

      setFiles(nextFiles);
      setOpenTabs(nextTabs);
      setActiveTab(nextActive);
      scheduleAutoSave(nextFiles, nextTabs, nextActive, language, nextFolders);
      queueStructuralSync(isFolder ? 'rename-folder' : 'rename-file', project, to, from);
      notify(`Moved to ${to}`, 'info');
    },
    [activeTab, files, language, notify, openTabs, project, queueStructuralSync, scheduleAutoSave]
  );

  const handleDeletePath = useCallback(
    (path: string, isFolder: boolean) => {
      const target = normalizePath(path);
      if (!target || !project) return;
      const prefix = `${target}/`;
      const nextFiles = isFolder ? files.filter((f) => !f.path.startsWith(prefix)) : files.filter((f) => f.path !== target);
      const nextFolders = isFolder ? project.folders.filter((d) => d !== target && !d.startsWith(prefix)) : project.folders;
      const nextTabs = isFolder ? openTabs.filter((t) => !t.startsWith(prefix)) : openTabs.filter((t) => t !== target);
      const nextActive = nextTabs.includes(activeTab || '') ? activeTab : nextTabs[0] || null;
      setFiles(nextFiles);
      setOpenTabs(nextTabs);
      setActiveTab(nextActive);
      scheduleAutoSave(nextFiles, nextTabs, nextActive, language, nextFolders);
      queueStructuralSync(isFolder ? 'delete-folder' : 'delete-file', project, target);
      notify(`Deleted ${target}`, 'info');
    },
    [activeTab, files, language, notify, openTabs, project, queueStructuralSync, scheduleAutoSave]
  );

  const handleDuplicateFile = useCallback(
    (path: string) => {
      const src = files.find((f) => f.path === path);
      if (!src) return;
      const ext = extname(path);
      const dir = dirname(path);
      const base = basename(path).slice(0, ext ? -ext.length : undefined);
      let candidate = joinPath(dir, `${base}.copy${ext}`);
      let n = 2;
      while (files.some((f) => f.path === candidate)) {
        candidate = joinPath(dir, `${base}.copy${n}${ext}`);
        n += 1;
      }
      handleCreateFile(candidate, src.content);
    },
    [files, handleCreateFile]
  );

  const handleMoveItem = useCallback(
    (srcPath: string, targetFolder: string, isFolder: boolean) => {
      const srcName = basename(srcPath);
      const dst = joinPath(targetFolder, srcName);
      if (isFolder && dst.startsWith(`${srcPath}/`)) return;
      handleRenamePath(srcPath, dst, isFolder);
    },
    [handleRenamePath]
  );

  const handleUploadFiles = useCallback(
    async (fileList: FileList, targetFolder = '') => {
      if (!project) return;
      const added: ProjectFile[] = [];
      for (const f of Array.from(fileList)) {
        const dest = normalizePath(joinPath(targetFolder, f.name));
        if (!dest) continue;
        const binary = isBinaryFileName(f.name);
        const content = binary
          ? await new Promise<string>((resolve) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ''));
              reader.readAsDataURL(f);
            })
          : await f.text();
        added.push({
          path: dest,
          content,
          isBinary: binary,
          mimeType: f.type || guessMimeType(dest),
          updatedAt: Date.now(),
        });
      }
      if (added.length === 0) return;
      const map = new Map(files.map((f) => [f.path, f]));
      for (const a of added) map.set(a.path, a);
      const nextFiles = Array.from(map.values());
      const nextFolders = Array.from(
        new Set([...project.folders, ...added.flatMap((a) => collectParentFolders(a.path))])
      ).sort();
      setFiles(nextFiles);
      scheduleAutoSave(nextFiles, openTabs, activeTab, language, nextFolders);
      for (const a of added) {
        queueFileSync(project, a, true);
      }
      notify(`Uploaded ${added.length} file${added.length === 1 ? '' : 's'}`, 'success');
    },
    [activeTab, files, language, notify, openTabs, project, queueFileSync, scheduleAutoSave]
  );

  const handleImportZip = useCallback(
    async (zipFile: File) => {
      try {
        const imported = await importProjectFromZip(zipFile);
        if (imported.files.length === 0) {
          notify('ZIP archive contained no usable files.', 'warn');
          return;
        }
        const now = Date.now();
        const projName = zipFile.name.replace(/\.zip$/i, '') || 'Imported Project';
        const firstEntry =
          imported.files.find((f) => f.path.endsWith('index.html'))?.path ||
          imported.files.find((f) => f.path.endsWith('.py'))?.path ||
          imported.files[0].path;
        const detectedLang = detectLanguageId(firstEntry) || 'html';
        const rec: ProjectRecord = {
          id: `zip-${now.toString(36)}`,
          name: projName,
          description: `Imported from ${zipFile.name}`,
          language: detectedLang,
          folders: imported.folders,
          createdAt: now,
          updatedAt: now,
          storageBackend: 'idb',
          openTabs: imported.files.slice(0, 4).map((f) => f.path),
          activeTab: firstEntry,
        };
        const backend = await saveProjectAndFiles(rec, imported.files);
        rec.storageBackend = backend;
        setProjects(await listProjects());
        setProject(rec);
        setFiles(imported.files);
        setLanguage(detectedLang);
        setOpenTabs(rec.openTabs);
        setActiveTab(rec.activeTab);
        setLastActiveProjectId(rec.id);
        setGitRepo(await loadOrInitGitRepo(rec.id, imported.files));
        rebuildWebPreview(imported.files, rec.activeTab);
        refreshStorageStats();
        if (authSession.authenticated && authSession.activeAccount) {
          queueStructuralSync('create-project', rec, rec.name);
          for (const impFile of imported.files) {
            queueFileSync(rec, impFile, true);
          }
        }
        notify(
          `Imported "${projName}" (${imported.files.length} files${imported.skippedCount ? `, ${imported.skippedCount} unsafe/metadata skipped` : ''})`,
          'success'
        );
      } catch (err) {
        notify(`ZIP import failed: ${(err as Error).message}`, 'error');
      }
    },
    [authSession.activeAccount, authSession.authenticated, notify, queueFileSync, queueStructuralSync, rebuildWebPreview, refreshStorageStats]
  );

  const handleDownloadZip = useCallback(async () => {
    if (!project) return;
    try {
      await downloadProjectAsZip(project.name, files, project.folders);
      notify(`Downloaded ${project.name}.zip`, 'success');
    } catch (err) {
      notify(`ZIP export failed: ${(err as Error).message}`, 'error');
    }
  }, [files, notify, project]);

  const handleSwitchProject = useCallback(
    async (projectId: string) => {
      const target = projects.find((p) => p.id === projectId);
      if (!target) return;
      handleStop();
      const targetFiles = await loadProjectFiles(target);
      setProject(target);
      setFiles(targetFiles);
      setLanguage(target.language);
      setOpenTabs(target.openTabs.length > 0 ? target.openTabs : targetFiles.slice(0, 1).map((f) => f.path));
      setActiveTab(target.activeTab || targetFiles[0]?.path || null);
      setDirtyTabs(new Set());
      setShellCwd('');
      setLastActiveProjectId(target.id);
      setGitRepo(await loadOrInitGitRepo(target.id, targetFiles));
      rebuildWebPreview(targetFiles, target.activeTab);
      notify(`Opened project "${target.name}"`, 'info');
    },
    [handleStop, notify, projects, rebuildWebPreview]
  );

  const handleCreateFromTemplate = useCallback(
    async (tpl: ProjectTemplate, customName: string) => {
      handleStop();
      const created = makeProjectFromTemplate(tpl, customName);
      const backend = await saveProjectAndFiles(created.record, created.files);
      created.record.storageBackend = backend;
      setProjects(await listProjects());
      setProject(created.record);
      setFiles(created.files);
      setLanguage(created.record.language);
      setOpenTabs(created.record.openTabs);
      setActiveTab(created.record.activeTab);
      setDirtyTabs(new Set());
      setShellCwd('');
      setLastActiveProjectId(created.record.id);
      setGitRepo(await loadOrInitGitRepo(created.record.id, created.files));
      rebuildWebPreview(created.files, created.record.activeTab);
      refreshStorageStats();
      if (authSession.authenticated && authSession.activeAccount) {
        queueStructuralSync('create-project', created.record, created.record.name);
        for (const f of created.files) {
          queueFileSync(created.record, f, true);
        }
      }
      notify(`Created "${created.record.name}"`, 'success');
    },
    [authSession.activeAccount, authSession.authenticated, handleStop, notify, queueFileSync, queueStructuralSync, rebuildWebPreview, refreshStorageStats]
  );

  const makeShellContext = () => ({
    cwd: shellCwd,
    projectName: project?.name || 'MyProject',
    files,
    folders: project?.folders || [],
    createFile: (p: string, c: string) => {
      const norm = normalizePath(p);
      setFiles((prev) => {
        const exists = prev.some((f) => f.path === norm);
        const next = exists
          ? prev.map((f) => (f.path === norm ? { ...f, content: c, updatedAt: Date.now() } : f))
          : [...prev, { path: norm, content: c, mimeType: guessMimeType(norm), updatedAt: Date.now() }];
        scheduleAutoSave(next, openTabs, activeTab, language);
        if (project) {
          const target = next.find((f) => f.path === norm);
          if (target) queueFileSync(project, target, false);
        }
        return next;
      });
    },
    deletePath: (p: string) => handleDeletePath(p, false),
    createFolder: (p: string) => handleCreateFolder(p),
    renamePath: (a: string, b: string) => handleRenamePath(a, b, false),
    runFile: (p: string) => {
      runTarget(p);
    },
    downloadZip: () => {
      handleDownloadZip();
    },
    clearTerminal: () => terminalHandleRef.current?.clear(),
    gitStatusText: () => {
      if (!gitRepo) return 'Git repo not initialized.';
      const st = computeGitStatus(gitRepo, files);
      if (st.length === 0) return `On branch ${gitRepo.branch}\nnothing to commit, working tree clean`;
      return `On branch ${gitRepo.branch}\n` + st.map((s) => `  [${s.staged ? 'staged' : 'unstaged'}] ${s.status}: ${s.path}`).join('\n');
    },
  });

  const handleTerminalCommand = useCallback(
    (cmd: string) => {
      const res = executeShellCommand(cmd, makeShellContext());
      setShellCwd(res.nextCwd);
      for (const line of res.stdout) termWriteLine(line);
      for (const line of res.stderr) termWriteLine(`\x1b[31m${line}\x1b[0m`);
      if (!/^(python|python3|node|run)\s+/.test(cmd.trim())) {
        terminalHandleRef.current?.prompt();
      }
    },
    [activeTab, files, gitRepo, language, openTabs, project, shellCwd, termWriteLine]
  );

  const handleEvalDebug = useCallback(
    (expr: string) => {
      setDebugEntries((prev) => [...prev.slice(-100), { id: `in-${Date.now()}`, kind: 'input', text: expr }]);
      if (activeProcRef.current?.evalRepl) {
        activeProcRef.current.evalRepl(expr);
        setDebugEntries((prev) => [...prev, { id: `inf-${Date.now()}`, kind: 'info', text: '(sent to active runtime — see Terminal/Output)' }]);
        return;
      }
      evalDebugExpression(expr, {
        onResult: (text) => setDebugEntries((prev) => [...prev, { id: `ok-${Date.now()}`, kind: 'result', text }]),
        onError: (text) => setDebugEntries((prev) => [...prev, { id: `er-${Date.now()}`, kind: 'error', text }]),
      });
    },
    []
  );

  const persistGit = async (next: GitRepoState) => {
    setGitRepo(next);
    await saveGitRepo(next);
  };

  const handleGitDiscard = (status: GitFileStatus) => {
    if (status.oldContent === undefined) {
      handleDeletePath(status.path, false);
    } else {
      const exists = files.some((f) => f.path === status.path);
      const nextFiles = exists
        ? files.map((f) => (f.path === status.path ? { ...f, content: status.oldContent!, updatedAt: Date.now() } : f))
        : [...files, { path: status.path, content: status.oldContent!, mimeType: guessMimeType(status.path), updatedAt: Date.now() }];
      setFiles(nextFiles);
      scheduleAutoSave(nextFiles, openTabs, activeTab, language);
      if (project) {
        const target = nextFiles.find((f) => f.path === status.path);
        if (target) queueFileSync(project, target, true);
      }
    }
    notify(`Reverted ${status.path}`, 'info');
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's') {
        ev.preventDefault();
        handleSaveNow();
      } else if (ev.key === 'F5' && !ev.shiftKey) {
        ev.preventDefault();
        runTarget();
      } else if (ev.key === 'F5' && ev.shiftKey) {
        ev.preventDefault();
        handleStop();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleSaveNow, handleStop, runTarget]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const updateSettings = (patch: Partial<EditorSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  if (!booted || !project) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center gap-3 tx-app-backdrop text-slate-200">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        <div className="text-sm font-semibold tracking-wide">Initializing TRIZHAX IDE…</div>
        <div className="text-xs text-slate-400">Restoring local workspace (no sign-in required)</div>
      </div>
    );
  }

  const renderSidebarContent = (showQuickExt = !isMobile) => {
    switch (sidebarView) {
      case 'search':
        return (
          <SearchPanel
            files={files}
            iconTheme={settings.iconTheme}
            onJumpToFile={(p, line) => {
              handleOpenFile(p);
              setTimeout(() => editorHandleRef.current?.revealLine(line), 80);
            }}
            onReplaceAllInFiles={(matcher, summary) => {
              const nextFiles = files.map((f) =>
                f.isBinary ? f : { ...f, content: matcher(f.content), updatedAt: Date.now() }
              );
              setFiles(nextFiles);
              scheduleAutoSave(nextFiles, openTabs, activeTab, language);
              if (project) {
                nextFiles.forEach((nf, idx) => {
                  if (!nf.isBinary && nf.content !== files[idx]?.content) {
                    queueFileSync(project, nf, false);
                  }
                });
              }
              notify(summary, 'success');
            }}
          />
        );
      case 'git':
        return (
          <GitPanel
            repo={gitRepo}
            files={files}
            onStageFile={(p) => gitRepo && persistGit(stageFile(gitRepo, p))}
            onUnstageFile={(p) => gitRepo && persistGit(unstageFile(gitRepo, p))}
            onStageAll={() => gitRepo && persistGit(stageAllChanges(gitRepo, files))}
            onUnstageAll={() => gitRepo && persistGit(unstageAll(gitRepo))}
            onCommit={(msg) => {
              if (!gitRepo) return;
              try {
                persistGit(commitStaged(gitRepo, files, msg));
                notify(`Committed: "${msg}"`, 'success');
              } catch (err) {
                notify((err as Error).message, 'warn');
              }
            }}
            onCreateBranch={(name) => {
              if (!gitRepo) return;
              try {
                persistGit(createBranch(gitRepo, name));
                notify(`Switched to new branch "${name}"`, 'success');
              } catch (err) {
                notify((err as Error).message, 'warn');
              }
            }}
            onSwitchBranch={(name) => {
              if (!gitRepo) return;
              try {
                const { repo: nextRepo, restoredSnapshot } = switchBranch(gitRepo, name);
                persistGit(nextRepo);
                if (restoredSnapshot) {
                  const nextFiles: ProjectFile[] = Object.entries(restoredSnapshot).map(([p, c]) => ({
                    path: p,
                    content: c,
                    mimeType: guessMimeType(p),
                    updatedAt: Date.now(),
                  }));
                  setFiles(nextFiles);
                  scheduleAutoSave(nextFiles, openTabs, activeTab, language);
                  if (project) {
                    nextFiles.forEach((nf) => queueFileSync(project, nf, true));
                  }
                }
                notify(`Switched to branch "${name}"`, 'info');
              } catch (err) {
                notify((err as Error).message, 'warn');
              }
            }}
            onDiscardFile={handleGitDiscard}
          />
        );
      case 'extensions':
        return (
          <ExtensionsPanel
            extensionStates={extensionStates}
            currentTheme={settings.theme}
            currentIconTheme={settings.iconTheme}
            onInstall={async (id) => {
              setExtensionStates(await installExtension(extensionStates, id));
              notify('Extension installed', 'success');
            }}
            onToggleEnabled={async (id, en) => {
              setExtensionStates(await toggleExtensionEnabled(extensionStates, id, en));
            }}
            onUninstall={async (id) => {
              setExtensionStates(await uninstallExtension(extensionStates, id));
              notify('Extension removed', 'info');
            }}
            onInstallCustomJson={async (jsonText) => {
              const res = await installCustomExtensionJson(extensionStates, jsonText);
              setExtensionStates(res.states);
              notify(`Installed "${res.manifest.name}"`, 'success');
            }}
            onSelectTheme={(t: ThemeId) => updateSettings({ theme: t })}
            onSelectIconTheme={(it: IconThemeId) => updateSettings({ iconTheme: it })}
            onOpenColorPicker={() => setShowColorPicker(true)}
          />
        );
      case 'cloud':
        return (
          <CloudDrivePanel
            session={authSession}
            quota={driveQuota}
            cloudProjects={cloudProjects}
            projectSyncMeta={projectSyncMeta}
            queueItems={syncQueue}
            uploadProgress={uploadProgress}
            lastSyncAt={lastSyncAt}
            isOnline={isOnline}
            isRefreshing={isSyncing}
            onSignIn={() => handleGoogleSignIn()}
            onSyncNow={async () => {
              if (!authSession.activeAccount) return;
              await handleMigrateProjects([project.id]);
              await runSyncQueue({ ignoreBackoff: true });
            }}
            onRetryQueue={async () => {
              if (!authSession.activeAccount) return;
              const items = await idbListSyncQueue(authSession.activeAccount.sub);
              for (const it of items) {
                if (it.status === 'failed') {
                  await idbPutSyncQueueItem({ ...it, status: 'pending', retryCount: 0, nextAttemptAt: Date.now() });
                }
              }
              await runSyncQueue({ ignoreBackoff: true });
            }}
            onRefreshCloudList={() => {
              if (authSession.activeAccount) {
                refreshCloudCatalog(authSession.activeAccount.sub, authSession.activeAccount.email);
              }
            }}
            onPullCloudProject={handlePullCloudProject}
            onBackupZipToDrive={async () => {
              if (!authSession.activeAccount) return;
              try {
                notify('Uploading ZIP backup to TRIZHAX IDE/Backups/...', 'info');
                const res = await backupProjectZipToDrive(
                  authSession.activeAccount.sub,
                  authSession.activeAccount.email,
                  project,
                  files
                );
                notify(`Backed up ${res.name} to Google Drive`, 'success');
              } catch (err) {
                notify(`Backup failed: ${(err as Error).message}`, 'error');
              }
            }}
            onMigrateProjects={() => setShowMigration(true)}
            onDisconnect={(revoke) => handleGoogleSignOut(revoke)}
          />
        );
      case 'settings':
        return (
          <SettingsPanel
            settings={settings}
            cloudHealth={cloudHealth}
            onUpdateSettings={updateSettings}
            onCloudHealthChange={setCloudHealth}
            onOpenStorage={() => {
              refreshStorageStats();
              setShowStorage(true);
            }}
            onOpenGoogleDrive={() => {
              setSidebarView('cloud');
              setShowSidebar(true);
              if (isMobile) setMobileTab('files');
            }}
            googleEmail={authSession.activeAccount?.email || null}
          />
        );
      default:
        return (
          <ExplorerPanel
            projectName={project.name}
            files={files}
            folders={project.folders}
            activeTab={activeTab}
            iconTheme={settings.iconTheme}
            extensionStates={extensionStates}
            fileSyncStatuses={authSession.authenticated ? fileSyncStatuses : undefined}
            showQuickExtensions={showQuickExt}
            onOpenFile={handleOpenFile}
            onCreateFile={(p) => handleCreateFile(p, '')}
            onCreateFolder={handleCreateFolder}
            onRenamePath={handleRenamePath}
            onDeletePath={handleDeletePath}
            onDuplicateFile={handleDuplicateFile}
            onDownloadFile={downloadSingleFile}
            onUploadFiles={handleUploadFiles}
            onImportZip={handleImportZip}
            onDownloadZip={handleDownloadZip}
            onMoveItem={handleMoveItem}
            onInstallExtension={async (id) => {
              setExtensionStates(await installExtension(extensionStates, id));
              notify('Extension installed', 'success');
            }}
            onOpenExtensionsPanel={() => {
              setSidebarView('extensions');
              if (isMobile) setMobileTab('extensions');
            }}
            onRequestPrompt={(opts) => setPromptDialog({ mode: 'prompt', ...opts })}
            onRequestConfirm={(opts) => setPromptDialog({ mode: 'confirm', ...opts })}
          />
        );
    }
  };

  const editorPaneElement = (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden">
      <EditorTabs
        openTabs={openTabs}
        activeTab={activeTab}
        dirtyTabs={dirtyTabs}
        iconTheme={settings.iconTheme}
        showFormatBtn={isExtensionActive(extensionStates, 'trizhax.prettier')}
        showColorPickerBtn={isExtensionActive(extensionStates, 'trizhax.color-picker')}
        onSelectTab={(p) => handleOpenFile(p)}
        onCloseTab={handleCloseTab}
        onFormat={handleFormat}
        onOpenColorPicker={() => setShowColorPicker(true)}
      />
      <div className="flex-1 min-h-0 min-w-0 relative overflow-hidden">
        {activeFile ? (
          activeFile.isBinary ? (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 gap-3 bg-[#0b1020] text-center">
              {activeFile.mimeType?.startsWith('image/') && activeFile.content.startsWith('data:') ? (
                <img
                  src={activeFile.content}
                  alt={activeFile.path}
                  className="max-w-full max-h-64 rounded-xl border border-cyan-400/30"
                />
              ) : null}
              <div className="text-xs text-slate-300 font-mono">{activeFile.path}</div>
              <button
                type="button"
                onClick={() => downloadSingleFile(activeFile)}
                className="px-4 py-1.5 rounded-lg bg-blue-600 text-xs font-semibold text-white cursor-pointer"
              >
                Download Binary File
              </button>
            </div>
          ) : (
            <MonacoEditorPane
              filePath={activeFile.path}
              content={activeFile.content}
              settings={settings}
              diagnostics={problems}
              extensionStates={extensionStates}
              isMobile={isMobile}
              onChange={handleEditorChange}
              onSaveShortcut={handleSaveNow}
              onRunShortcut={() => runTarget()}
              onFormatShortcut={handleFormat}
              onRegisterHandle={(h) => {
                editorHandleRef.current = h;
              }}
            />
          )
        ) : (
          <WelcomeTab
            onNewFile={() =>
              setPromptDialog({
                mode: 'prompt',
                title: 'New File',
                label: 'File path relative to project root',
                placeholder: 'src/main.js',
                onConfirm: (val) => val && handleCreateFile(val, ''),
              })
            }
            onNewProject={() => setShowNewProject(true)}
            onImportZip={() => hiddenZipImportRef.current?.click()}
            onQuickOpenMain={() => files[0] && handleOpenFile(files[0].path)}
          />
        )}
      </div>
    </div>
  );

  const previewElement = (
    <LivePreviewPanel
      mode={previewMode}
      previewHtml={previewHtml}
      previewNonce={previewNonce}
      previewModeLabel={previewModeLabel}
      markdownHtml={markdownHtml}
      sqlResults={sqlResults}
      sqlTables={sqlTables}
      plotImageUrl={plotImageUrl}
      consoleMessages={consoleMessages}
      desktopGuiFramework={desktopGuiFramework}
      activeEntryFile={activeTab || ''}
      cloudRunnerUrl={settings.cloudRunnerUrl}
      cloudHealth={cloudHealth}
      cloudSession={cloudSession}
      onRefresh={() => {
        if (previewMode === 'markdown' && activeFile) {
          setMarkdownHtml(renderSafeMarkdown(activeFile.content));
        } else if (previewMode === 'sql') {
          runTarget();
        } else {
          rebuildWebPreview(files, activeTab);
        }
      }}
      onClearConsole={() => setConsoleMessages([])}
      onClose={isMobile ? undefined : () => setShowPreview(false)}
      onConfigureCloud={() => {
        setSidebarView('settings');
        setShowSidebar(true);
        if (isMobile) setMobileTab('files');
      }}
      onRunInCloud={() => runTarget()}
      onProbeCloud={async () => {
        setCloudHealth(await probeCloudRunner(settings.cloudRunnerUrl));
      }}
      onSelectMode={(m) => setPreviewMode(m)}
    />
  );

  const bottomPanelElement = (
    <BottomPanel
      activeTab={bottomTab}
      theme={settings.theme}
      cwdLabel={shellCwd}
      logs={logs}
      problems={problems}
      debugEntries={debugEntries}
      debugSessionLabel={language === 'python' ? 'Pyodide / JS' : 'JS Worker'}
      runtimeStatus={runtimeStatus}
      onSelectTab={setBottomTab}
      onClearActive={() => {
        if (bottomTab === 'terminal') {
          terminalHandleRef.current?.clear();
          terminalHandleRef.current?.prompt();
        } else if (bottomTab === 'output') setLogs([]);
        else if (bottomTab === 'debug') setDebugEntries([]);
      }}
      onClose={isMobile ? undefined : () => setShowBottom(false)}
      onExecuteCommand={handleTerminalCommand}
      onInterrupt={handleStop}
      onRegisterTerminal={(h) => {
        terminalHandleRef.current = h;
      }}
      onJumpToProblem={(fp, line, col) => {
        handleOpenFile(fp);
        setTimeout(() => editorHandleRef.current?.revealLine(line, col), 80);
      }}
      onEvalDebug={handleEvalDebug}
    />
  );

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-hidden tx-app-backdrop text-slate-100">
      <input
        ref={hiddenZipImportRef}
        type="file"
        accept=".zip,application/zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportZip(f);
          e.target.value = '';
        }}
      />

      {isMobile ? (
        <MobileHeader
          projectName={project.name}
          activeFilePath={activeTab}
          runtimeStatus={runtimeStatus}
          saveState={saveState}
          onRun={() => runTarget()}
          onStop={handleStop}
          onNewProject={() => setShowNewProject(true)}
          onSave={handleSaveNow}
          onDownloadZip={handleDownloadZip}
          onShare={() => setShowShare(true)}
          onOpenSettings={() => {
            setSidebarView('settings');
            setMobileTab('files');
          }}
          onOpenStorage={() => {
            refreshStorageStats();
            setShowStorage(true);
          }}
          authSession={authSession}
          overallSyncStatus={overallSyncStatus}
          onGoogleSignIn={() => handleGoogleSignIn()}
          onOpenCloudPanel={() => {
            setSidebarView('cloud');
            setMobileTab('files');
          }}
          onGoogleSignOut={() => handleGoogleSignOut(false)}
        />
      ) : (
        <TopBar
          project={project}
          projects={projects}
          language={language}
          runtimeStatus={runtimeStatus}
          saveState={saveState}
          showSidebar={showSidebar}
          showPreview={showPreview}
          showBottom={showBottom}
          isFullscreen={isFullscreen}
          compact={isTablet}
          onSelectProject={handleSwitchProject}
          onNewProject={() => setShowNewProject(true)}
          onChangeLanguage={(nextLang) => {
            setLanguage(nextLang);
            scheduleAutoSave(files, openTabs, activeTab, nextLang);
          }}
          onRun={() => runTarget()}
          onStop={handleStop}
          onDebug={() => {
            setShowBottom(true);
            setBottomTab('debug');
            if (isMobile) setMobileTab('terminal');
          }}
          onSave={handleSaveNow}
          onDownloadZip={handleDownloadZip}
          onShare={() => setShowShare(true)}
          onOpenSettings={() => {
            setSidebarView('settings');
            setShowSidebar(true);
          }}
          onToggleSidebar={() => setShowSidebar((v) => !v)}
          onTogglePreview={() => setShowPreview((v) => !v)}
          onToggleBottom={() => setShowBottom((v) => !v)}
          onToggleFullscreen={toggleFullscreen}
          authSession={authSession}
          overallSyncStatus={overallSyncStatus}
          onGoogleSignIn={() => handleGoogleSignIn()}
          onGoogleSwitchAccount={handleGoogleSwitchAccount}
          onGoogleAddAccount={() => handleGoogleSignIn('select_account consent')}
          onOpenCloudPanel={() => {
            setSidebarView('cloud');
            setShowSidebar(true);
          }}
          onSyncNow={async () => {
            if (!authSession.activeAccount) return;
            await handleMigrateProjects([project.id]);
            await runSyncQueue({ ignoreBackoff: true });
          }}
          onGoogleSignOut={handleGoogleSignOut}
        />
      )}

      {isMobile ? (
        <main className="flex-1 min-h-0 w-full flex flex-col overflow-hidden relative">
          <div className={mobileTab === 'editor' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
            {editorPaneElement}
          </div>
          {mobileTab === 'files' && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden tx-drawer-in" style={{ backgroundColor: 'var(--tx-bg-sidebar)' }}>
              <div className="flex items-center border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
                {(['explorer', 'search', 'git', 'cloud', 'settings'] as SidebarView[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setSidebarView(v)}
                    className={`flex-1 py-2.5 text-[10.5px] font-semibold capitalize ${
                      sidebarView === v ? 'text-cyan-300 border-b-2 border-cyan-400' : 'text-slate-400'
                    }`}
                  >
                    {v === 'cloud' ? 'Drive' : v}
                  </button>
                ))}
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">{renderSidebarContent(false)}</div>
            </div>
          )}
          <div className={mobileTab === 'terminal' ? 'flex-1 min-h-0 flex flex-col' : 'hidden'}>
            {bottomPanelElement}
          </div>
          {mobileTab === 'preview' && (
            <div className="flex-1 min-h-0 flex flex-col">{previewElement}</div>
          )}
          {mobileTab === 'extensions' && (
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: 'var(--tx-bg-sidebar)' }}>
              <ExtensionsPanel
                extensionStates={extensionStates}
                currentTheme={settings.theme}
                currentIconTheme={settings.iconTheme}
                onInstall={async (id) => {
                  setExtensionStates(await installExtension(extensionStates, id));
                  notify('Extension installed', 'success');
                }}
                onToggleEnabled={async (id, en) => {
                  setExtensionStates(await toggleExtensionEnabled(extensionStates, id, en));
                }}
                onUninstall={async (id) => {
                  setExtensionStates(await uninstallExtension(extensionStates, id));
                  notify('Extension removed', 'info');
                }}
                onInstallCustomJson={async (jsonText) => {
                  const res = await installCustomExtensionJson(extensionStates, jsonText);
                  setExtensionStates(res.states);
                  notify(`Installed "${res.manifest.name}"`, 'success');
                }}
                onSelectTheme={(t) => updateSettings({ theme: t })}
                onSelectIconTheme={(it) => updateSettings({ iconTheme: it })}
                onOpenColorPicker={() => setShowColorPicker(true)}
              />
            </div>
          )}
        </main>
      ) : (
        <main className="flex-1 min-h-0 w-full flex overflow-hidden relative">
          <ActivityBar
            activeView={sidebarView}
            sidebarOpen={showSidebar}
            gitChangesCount={gitChangesCount}
            cloudIssueCount={cloudIssueCount}
            problemCount={problems.length}
            storageStats={storageStats}
            onSelectView={(v) => {
              if (showSidebar && sidebarView === v) setShowSidebar(false);
              else {
                setSidebarView(v);
                setShowSidebar(true);
              }
            }}
            onOpenStorage={() => {
              refreshStorageStats();
              setShowStorage(true);
            }}
          />

          {showSidebar && isTablet && (
            <>
              <div
                className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px]"
                onClick={() => setShowSidebar(false)}
                aria-hidden="true"
              />
              <aside
                aria-label="Sidebar"
                className="absolute left-[62px] top-0 bottom-0 z-40 w-[264px] max-w-[75vw] overflow-hidden flex flex-col border-r shadow-2xl tx-drawer-in"
                style={{
                  backgroundColor: 'var(--tx-bg-sidebar)',
                  borderColor: 'var(--tx-border-strong)',
                }}
              >
                {renderSidebarContent(false)}
              </aside>
            </>
          )}
          {showSidebar && !isTablet && (
            <>
              <aside
                aria-label="Sidebar"
                className="h-full shrink-0 overflow-hidden flex flex-col border-r"
                style={{
                  width: sidebarResize.size,
                  backgroundColor: 'var(--tx-bg-sidebar)',
                  borderColor: 'var(--tx-border)',
                }}
              >
                {renderSidebarContent(sidebarView === 'explorer')}
              </aside>
              <div
                className="tx-resizer-col"
                data-dragging={sidebarResize.dragging}
                onPointerDown={sidebarResize.onPointerDown}
                role="separator"
                aria-orientation="vertical"
                aria-label="Resize sidebar"
              />
            </>
          )}

          <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
            <div className="flex-1 min-h-0 flex overflow-hidden">
              <section aria-label="Code editor" className="flex-1 min-w-[200px] min-h-0 flex flex-col overflow-hidden">
                {editorPaneElement}
              </section>

              {showPreview && (
                <>
                  <div
                    className="tx-resizer-col"
                    data-dragging={previewResize.dragging}
                    onPointerDown={previewResize.onPointerDown}
                    role="separator"
                    aria-orientation="vertical"
                    aria-label="Resize live preview"
                  />
                  <section
                    aria-label="Live preview"
                    className="h-full shrink-0 min-w-0 flex flex-col overflow-hidden"
                    style={{
                      width: isTablet ? '42%' : `${previewResize.size}px`,
                      maxWidth: '62%',
                    }}
                  >
                    {previewElement}
                  </section>
                </>
              )}
            </div>

            {showBottom && (
              <>
                <div
                  className="tx-resizer-row"
                  data-dragging={bottomResize.dragging}
                  onPointerDown={bottomResize.onPointerDown}
                  role="separator"
                  aria-orientation="horizontal"
                  aria-label="Resize terminal panel"
                />
                <section
                  aria-label="Terminal and diagnostics panel"
                  className="w-full shrink-0 overflow-hidden"
                  style={{ height: `${bottomResize.size}px`, maxHeight: '60%' }}
                >
                  {bottomPanelElement}
                </section>
              </>
            )}
          </div>
        </main>
      )}

      {isMobile && (
        <MobileBottomNav
          activeTab={mobileTab}
          problemCount={problems.length}
          onSelect={(tab) => {
            if (tab === 'files' && mobileTab !== 'files') {
              setSidebarView('explorer');
            }
            setMobileTab(tab);
          }}
        />
      )}

      <NewProjectModal
        open={showNewProject}
        onClose={() => setShowNewProject(false)}
        onCreateFromTemplate={handleCreateFromTemplate}
        onImportZip={handleImportZip}
      />

      <ShareModal
        open={showShare}
        projectName={project.name}
        language={language}
        activeTab={activeTab}
        files={files}
        onClose={() => setShowShare(false)}
        onDownloadZip={handleDownloadZip}
      />

      <ColorPickerModal
        open={showColorPicker}
        onClose={() => setShowColorPicker(false)}
        onInsertColor={(val) => {
          editorHandleRef.current?.insertAtCursor(val);
          notify(`Inserted ${val}`, 'success');
        }}
      />

      <StorageModal
        open={showStorage}
        stats={storageStats}
        projects={projects}
        activeProjectId={project.id}
        onClose={() => setShowStorage(false)}
        onRefresh={refreshStorageStats}
        onClearCaches={async () => {
          const n = await clearAppCaches();
          refreshStorageStats();
          notify(`Cleared ${n} cache store(s). Project files remain safe.`, 'success');
        }}
        onExportBackup={async () => {
          const json = await exportWorkspaceBackupJson();
          triggerBlobDownload(new Blob([json], { type: 'application/json' }), 'trizhax-workspace-backup.json');
          notify('Exported full JSON workspace backup', 'success');
        }}
        onImportBackup={async (file) => {
          try {
            const count = await importWorkspaceBackupJson(await file.text());
            setProjects(await listProjects());
            refreshStorageStats();
            notify(`Restored ${count} project(s) from backup`, 'success');
          } catch (err) {
            notify(`Restore failed: ${(err as Error).message}`, 'error');
          }
        }}
        onDeleteProject={async (id) => {
          if (projects.length <= 1) return;
          await deleteProject(id);
          const remaining = await listProjects();
          setProjects(remaining);
          if (project.id === id && remaining[0]) {
            handleSwitchProject(remaining[0].id);
          }
          refreshStorageStats();
          notify('Project deleted from local storage', 'info');
        }}
        onResetAll={() =>
          setPromptDialog({
            mode: 'confirm',
            title: 'Reset All Local Data?',
            message: 'This deletes all local projects, Git history, installed custom extensions, caches, and settings. Export a ZIP backup first!',
            confirmLabel: 'Delete',
            onConfirm: async () => {
              await resetAllStorage();
              window.location.reload();
            },
          })
        }
      />

      <ConfirmDialog dialog={promptDialog} onClose={() => setPromptDialog(null)} />

      <GuestMigrationModal
        open={showMigration}
        email={authSession.activeAccount?.email || ''}
        projects={projects}
        onClose={() => setShowMigration(false)}
        onUploadAll={() => handleMigrateProjects()}
        onUploadSelected={(ids) => handleMigrateProjects(ids)}
        onSkip={() => notify('Skipped migration. Local files remain safe — migrate anytime from the Drive panel.', 'info')}
      />

      <ConflictResolutionModal
        conflict={activeConflict}
        onResolve={handleResolveConflict}
        onClose={() => setActiveConflict(null)}
      />

      <GoogleSetupModal
        open={showGoogleSetup}
        config={authConfig}
        onClose={() => setShowGoogleSetup(false)}
        onRetryCheck={async () => {
          const cfg = await fetchAuthConfig();
          setAuthConfig(cfg);
          if (cfg.reachable && cfg.configured) {
            setShowGoogleSetup(false);
            startGoogleOAuthRedirect();
          } else {
            notify('OAuth server is still not configured/running.', 'warn');
          }
        }}
      />

      <div className="fixed bottom-16 sm:bottom-4 right-4 z-[70] flex flex-col gap-2 pointer-events-none max-w-[90vw]">
        {toasts.map((t) => (
          <div
            key={t.id}
            role="status"
            className={`pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium shadow-xl backdrop-blur-md tx-animate-in ${
              t.kind === 'success'
                ? 'bg-emerald-950/90 border-emerald-500/40 text-emerald-100'
                : t.kind === 'error'
                ? 'bg-rose-950/90 border-rose-500/40 text-rose-100'
                : t.kind === 'warn'
                ? 'bg-amber-950/90 border-amber-500/40 text-amber-100'
                : 'bg-slate-900/95 border-cyan-400/40 text-cyan-100'
            }`}
          >
            {t.kind === 'success' ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            ) : t.kind === 'warn' || t.kind === 'error' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            )}
            <span>{t.text}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="opacity-60 hover:opacity-100 cursor-pointer ml-1"
              aria-label="Dismiss notification"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
