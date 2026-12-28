import { EditorSettings, ProjectFile, ProjectRecord, StorageStats } from '../types/ide';
import {
  idbClearAll,
  idbDeleteProject,
  idbGetMeta,
  idbListProjects,
  idbLoadFiles,
  idbSaveAllFiles,
  idbSaveProject,
  idbSetMeta,
} from './idb';
import {
  isOpfsSupported,
  opfsClearAll,
  opfsCountProjects,
  opfsDeleteProject,
  opfsLoadFiles,
  opfsSaveFiles,
} from './opfs';

const PREFS_KEY = 'trizhax_ide_settings_v1';
const LAST_PROJECT_KEY = 'trizhax_ide_last_project_v1';

export const DEFAULT_SETTINGS: EditorSettings = {
  theme: 'cyber-dark',
  iconTheme: 'cyber-neon',
  fontSize: 14,
  tabSize: 2,
  wordWrap: 'off',
  minimap: true,
  lineNumbers: 'on',
  fontLigatures: true,
  formatOnSave: false,
  autoSaveDelayMs: 650,
  autoPreview: true,
  liveServerAutoReload: true,
  cloudRunnerUrl: '',
  cloudRunnerToken: '',
  pyodideIndexUrl: 'https://cdn.jsdelivr.net/pyodide/v0.27.5/full/',
  googleAutoSync: true,
  googleSyncDebounceMs: 1800,
};

export function loadSettings(): EditorSettings {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<EditorSettings>;
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: EditorSettings): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(settings));
  } catch {
  }
}

export function getLastActiveProjectId(): string | null {
  try {
    return localStorage.getItem(LAST_PROJECT_KEY);
  } catch {
    return null;
  }
}

export function setLastActiveProjectId(projectId: string | null): void {
  try {
    if (projectId) localStorage.setItem(LAST_PROJECT_KEY, projectId);
    else localStorage.removeItem(LAST_PROJECT_KEY);
  } catch {
  }
}

export async function listProjects(): Promise<ProjectRecord[]> {
  return idbListProjects();
}

export async function saveProjectAndFiles(
  project: ProjectRecord,
  files: ProjectFile[]
): Promise<'opfs' | 'idb'> {
  let backend: 'opfs' | 'idb' = 'idb';
  if (isOpfsSupported()) {
    try {
      await opfsSaveFiles(project.id, files);
      backend = 'opfs';
    } catch {
      backend = 'idb';
    }
  }
  const updated: ProjectRecord = { ...project, storageBackend: backend, updatedAt: Date.now() };
  await idbSaveProject(updated);
  await idbSaveAllFiles(project.id, files);
  await idbSetMeta('lastSavedAt', updated.updatedAt);
  return backend;
}

export async function loadProjectFiles(project: ProjectRecord): Promise<ProjectFile[]> {
  if (project.storageBackend === 'opfs' && isOpfsSupported()) {
    const opfsFiles = await opfsLoadFiles(project.id);
    if (opfsFiles !== null) return opfsFiles;
  }
  return idbLoadFiles(project.id);
}

export async function deleteProject(projectId: string): Promise<void> {
  if (!projectId || !projectId.trim()) {
    throw new Error('Invalid project ID.');
  }
  if (isOpfsSupported()) {
    await opfsDeleteProject(projectId);
  }
  await idbDeleteProject(projectId);
  if (getLastActiveProjectId() === projectId) {
    setLastActiveProjectId(null);
  }
}

export async function getStorageStats(): Promise<StorageStats> {
  let usageBytes = 0;
  let quotaBytes = 0;
  let persisted = false;

  if (typeof navigator !== 'undefined' && navigator.storage) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage ?? 0;
      quotaBytes = est.quota ?? 0;
    } catch {
    }
    try {
      if (navigator.storage.persisted) {
        persisted = await navigator.storage.persisted();
      }
    } catch {
    }
  }

  let cacheEntryCount = 0;
  let cacheBytesEstimate = 0;
  if (typeof caches !== 'undefined') {
    try {
      const names = await caches.keys();
      for (const name of names) {
        const cache = await caches.open(name);
        const keys = await cache.keys();
        cacheEntryCount += keys.length;
        for (const req of keys.slice(0, 60)) {
          const res = await cache.match(req);
          const len = res?.headers.get('content-length');
          if (len) cacheBytesEstimate += Number(len) || 0;
        }
      }
    } catch {
    }
  }

  let localStorageBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i) || '';
      const v = localStorage.getItem(k) || '';
      localStorageBytes += (k.length + v.length) * 2;
    }
  } catch {
  }

  const projects = await idbListProjects();
  const opfsProjectCount = await opfsCountProjects();

  return {
    usageBytes,
    quotaBytes,
    opfsSupported: isOpfsSupported(),
    opfsProjectCount,
    idbProjectCount: projects.length,
    cacheBytesEstimate,
    cacheEntryCount,
    localStorageBytes,
    persisted,
  };
}

export async function clearAppCaches(): Promise<number> {
  if (typeof caches === 'undefined') return 0;
  const names = await caches.keys();
  let removed = 0;
  for (const name of names) {
    const ok = await caches.delete(name);
    if (ok) removed += 1;
  }
  return removed;
}

export async function exportWorkspaceBackupJson(): Promise<string> {
  const projects = await idbListProjects();
  const bundle: {
    version: 1;
    exportedAt: string;
    settings: EditorSettings;
    projects: { record: ProjectRecord; files: ProjectFile[] }[];
  } = {
    version: 1,
    exportedAt: new Date().toISOString(),
    settings: loadSettings(),
    projects: [],
  };
  for (const p of projects) {
    const files = await loadProjectFiles(p);
    bundle.projects.push({ record: p, files });
  }
  return JSON.stringify(bundle, null, 2);
}

export async function importWorkspaceBackupJson(json: string): Promise<number> {
  const parsed = JSON.parse(json) as {
    version?: number;
    projects?: { record: ProjectRecord; files: ProjectFile[] }[];
  };
  if (!parsed || !Array.isArray(parsed.projects)) {
    throw new Error('Invalid backup JSON format.');
  }
  let imported = 0;
  for (const item of parsed.projects) {
    if (!item.record?.id || !Array.isArray(item.files)) continue;
    await saveProjectAndFiles(item.record, item.files);
    imported += 1;
  }
  return imported;
}

export async function resetAllStorage(): Promise<void> {
  await opfsClearAll();
  await idbClearAll();
  await clearAppCaches();
  try {
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem(LAST_PROJECT_KEY);
  } catch {
  }
}

export async function getLastSavedTimestamp(): Promise<number | null> {
  return (await idbGetMeta<number>('lastSavedAt')) ?? null;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let idx = 0;
  let value = bytes;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx += 1;
  }
  return `${value >= 10 || idx === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[idx]}`;
}
