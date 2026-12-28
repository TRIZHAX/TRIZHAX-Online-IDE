import { openDB, DBSchema, IDBPDatabase } from 'idb';
import {
  GitRepoState,
  InstalledExtensionState,
  ProjectFile,
  ProjectRecord,
} from '../types/ide';
import {
  DriveProjectMapping,
  DriveRootStructure,
  FileSyncMetadata,
  SyncQueueItem,
} from '../types/sync';

const DB_NAME = 'trizhax-ide-db';
const DB_VERSION = 2;

interface TrizhaxDBSchema extends DBSchema {
  projects: {
    key: string;
    value: ProjectRecord;
  };
  files: {
    key: string;
    value: {
      key: string;
      projectId: string;
      file: ProjectFile;
    };
    indexes: { 'by-project': string };
  };
  git: {
    key: string;
    value: GitRepoState;
  };
  extensions: {
    key: string;
    value: InstalledExtensionState;
  };
  meta: {
    key: string;
    value: { key: string; value: unknown };
  };
  driveRoots: {
    key: string;
    value: DriveRootStructure;
  };
  driveProjects: {
    key: string;
    value: DriveProjectMapping;
    indexes: { 'by-account': string };
  };
  syncMeta: {
    key: string;
    value: FileSyncMetadata;
    indexes: { 'by-account-project': string; 'by-account': string };
  };
  syncQueue: {
    key: string;
    value: SyncQueueItem;
    indexes: { 'by-account': string };
  };
}

let dbPromise: Promise<IDBPDatabase<TrizhaxDBSchema>> | null = null;

export function getDB(): Promise<IDBPDatabase<TrizhaxDBSchema>> {
  if (!dbPromise) {
    dbPromise = openDB<TrizhaxDBSchema>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('files')) {
          const fileStore = db.createObjectStore('files', { keyPath: 'key' });
          fileStore.createIndex('by-project', 'projectId');
        }
        if (!db.objectStoreNames.contains('git')) {
          db.createObjectStore('git', { keyPath: 'projectId' });
        }
        if (!db.objectStoreNames.contains('extensions')) {
          db.createObjectStore('extensions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('driveRoots')) {
          db.createObjectStore('driveRoots', { keyPath: 'accountSub' });
        }
        if (!db.objectStoreNames.contains('driveProjects')) {
          const dp = db.createObjectStore('driveProjects', { keyPath: 'key' });
          dp.createIndex('by-account', 'accountSub');
        }
        if (!db.objectStoreNames.contains('syncMeta')) {
          const sm = db.createObjectStore('syncMeta', { keyPath: 'key' });
          sm.createIndex('by-account', 'accountSub');
          sm.createIndex('by-account-project', ['accountSub', 'projectId']);
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const sq = db.createObjectStore('syncQueue', { keyPath: 'id' });
          sq.createIndex('by-account', 'accountSub');
        }
      },
    });
  }
  return dbPromise;
}

export async function idbListProjects(): Promise<ProjectRecord[]> {
  const db = await getDB();
  const list = await db.getAll('projects');
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function idbSaveProject(project: ProjectRecord): Promise<void> {
  const db = await getDB();
  await db.put('projects', project);
}

export async function idbDeleteProject(projectId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['projects', 'files', 'git', 'driveProjects', 'syncMeta', 'syncQueue'],
    'readwrite'
  );
  await tx.objectStore('projects').delete(projectId);
  await tx.objectStore('git').delete(projectId);
  const index = tx.objectStore('files').index('by-project');
  let cursor = await index.openCursor(projectId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  for (const storeName of ['driveProjects', 'syncMeta', 'syncQueue'] as const) {
    let sc = await tx.objectStore(storeName).openCursor();
    while (sc) {
      if (sc.value.projectId === projectId) {
        await sc.delete();
      }
      sc = await sc.continue();
    }
  }
  await tx.done;
}

export async function idbSaveFile(projectId: string, file: ProjectFile): Promise<void> {
  const db = await getDB();
  await db.put('files', {
    key: `${projectId}::${file.path}`,
    projectId,
    file,
  });
}

export async function idbSaveAllFiles(projectId: string, files: ProjectFile[]): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('files', 'readwrite');
  const store = tx.objectStore('files');
  const index = store.index('by-project');
  let cursor = await index.openCursor(projectId);
  while (cursor) {
    await cursor.delete();
    cursor = await cursor.continue();
  }
  for (const file of files) {
    await store.put({
      key: `${projectId}::${file.path}`,
      projectId,
      file,
    });
  }
  await tx.done;
}

export async function idbLoadFiles(projectId: string): Promise<ProjectFile[]> {
  const db = await getDB();
  const rows = await db.getAllFromIndex('files', 'by-project', projectId);
  return rows.map((r) => r.file);
}

export async function idbDeleteFile(projectId: string, path: string): Promise<void> {
  const db = await getDB();
  await db.delete('files', `${projectId}::${path}`);
}

export async function idbGetGitRepo(projectId: string): Promise<GitRepoState | undefined> {
  const db = await getDB();
  return db.get('git', projectId);
}

export async function idbSaveGitRepo(repo: GitRepoState): Promise<void> {
  const db = await getDB();
  await db.put('git', repo);
}

export async function idbListExtensions(): Promise<InstalledExtensionState[]> {
  const db = await getDB();
  return db.getAll('extensions');
}

export async function idbSaveExtension(ext: InstalledExtensionState): Promise<void> {
  const db = await getDB();
  await db.put('extensions', ext);
}

export async function idbDeleteExtension(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('extensions', id);
}

export async function idbGetMeta<T>(key: string): Promise<T | undefined> {
  const db = await getDB();
  const row = await db.get('meta', key);
  return row ? (row.value as T) : undefined;
}

export async function idbSetMeta(key: string, value: unknown): Promise<void> {
  const db = await getDB();
  await db.put('meta', { key, value });
}

export async function idbClearAll(): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(
    ['projects', 'files', 'git', 'extensions', 'meta', 'driveRoots', 'driveProjects', 'syncMeta', 'syncQueue'],
    'readwrite'
  );
  await Promise.all([
    tx.objectStore('projects').clear(),
    tx.objectStore('files').clear(),
    tx.objectStore('git').clear(),
    tx.objectStore('extensions').clear(),
    tx.objectStore('meta').clear(),
    tx.objectStore('driveRoots').clear(),
    tx.objectStore('driveProjects').clear(),
    tx.objectStore('syncMeta').clear(),
    tx.objectStore('syncQueue').clear(),
  ]);
  await tx.done;
}

export function driveProjectKey(accountSub: string, projectId: string): string {
  return `${accountSub}::${projectId}`;
}

export function syncMetaKey(accountSub: string, projectId: string, relPath: string): string {
  return `${accountSub}::${projectId}::${relPath}`;
}

export async function idbGetDriveRoot(accountSub: string): Promise<DriveRootStructure | undefined> {
  const db = await getDB();
  return db.get('driveRoots', accountSub);
}

export async function idbSaveDriveRoot(root: DriveRootStructure): Promise<void> {
  const db = await getDB();
  await db.put('driveRoots', root);
}

export async function idbGetDriveProject(
  accountSub: string,
  projectId: string
): Promise<DriveProjectMapping | undefined> {
  const db = await getDB();
  return db.get('driveProjects', driveProjectKey(accountSub, projectId));
}

export async function idbListDriveProjects(accountSub: string): Promise<DriveProjectMapping[]> {
  const db = await getDB();
  return db.getAllFromIndex('driveProjects', 'by-account', accountSub);
}

export async function idbSaveDriveProject(mapping: DriveProjectMapping): Promise<void> {
  const db = await getDB();
  await db.put('driveProjects', mapping);
}

export async function idbGetSyncMeta(
  accountSub: string,
  projectId: string,
  relPath: string
): Promise<FileSyncMetadata | undefined> {
  const db = await getDB();
  return db.get('syncMeta', syncMetaKey(accountSub, projectId, relPath));
}

export async function idbListSyncMetaForProject(
  accountSub: string,
  projectId: string
): Promise<FileSyncMetadata[]> {
  const db = await getDB();
  const range = IDBKeyRange.only([accountSub, projectId]);
  return db.getAllFromIndex('syncMeta', 'by-account-project', range);
}

export async function idbSaveSyncMeta(meta: FileSyncMetadata): Promise<void> {
  const db = await getDB();
  await db.put('syncMeta', meta);
}

export async function idbDeleteSyncMeta(
  accountSub: string,
  projectId: string,
  relPath: string
): Promise<void> {
  const db = await getDB();
  await db.delete('syncMeta', syncMetaKey(accountSub, projectId, relPath));
}

export async function idbListSyncQueue(accountSub: string): Promise<SyncQueueItem[]> {
  const db = await getDB();
  const list = await db.getAllFromIndex('syncQueue', 'by-account', accountSub);
  return list.sort((a, b) => a.createdAt - b.createdAt);
}

export async function idbPutSyncQueueItem(item: SyncQueueItem): Promise<void> {
  const db = await getDB();
  await db.put('syncQueue', item);
}

export async function idbDeleteSyncQueueItem(id: string): Promise<void> {
  const db = await getDB();
  await db.delete('syncQueue', id);
}

export async function idbDeleteSyncQueueForProject(projectId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction('syncQueue', 'readwrite');
  let cur = await tx.objectStore('syncQueue').openCursor();
  while (cur) {
    if (cur.value.projectId === projectId) {
      await cur.delete();
    }
    cur = await cur.continue();
  }
  await tx.done;
}

export async function idbDeleteSyncQueueForPath(
  projectId: string,
  targetPath: string,
  isFolder: boolean
): Promise<void> {
  const clean = targetPath.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
  if (!clean) return;
  const prefix = `${clean}/`;
  const matches = (p?: string): boolean => {
    if (!p) return false;
    const norm = p.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '');
    return norm === clean || (isFolder && norm.startsWith(prefix));
  };
  const db = await getDB();
  const tx = db.transaction('syncQueue', 'readwrite');
  let cur = await tx.objectStore('syncQueue').openCursor();
  while (cur) {
    const val = cur.value;
    if (
      val.projectId === projectId &&
      val.op !== 'create-project' &&
      (matches(val.path) || matches(val.oldPath))
    ) {
      await cur.delete();
    }
    cur = await cur.continue();
  }
  await tx.done;
}

export async function idbClearAccountSyncData(accountSub: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['driveRoots', 'driveProjects', 'syncMeta', 'syncQueue'], 'readwrite');
  await tx.objectStore('driveRoots').delete(accountSub);
  for (const storeName of ['driveProjects', 'syncMeta', 'syncQueue'] as const) {
    const idx = tx.objectStore(storeName).index('by-account');
    let cur = await idx.openCursor(accountSub);
    while (cur) {
      await cur.delete();
      cur = await cur.continue();
    }
  }
  await tx.done;
}
