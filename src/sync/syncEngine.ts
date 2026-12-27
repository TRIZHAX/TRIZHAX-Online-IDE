import { ProjectFile, ProjectRecord } from '../types/ide';
import {
  CloudProjectSummary,
  DriveProjectMapping,
  DriveRootStructure,
  FileSyncMetadata,
  FileSyncStatus,
  SyncConflictInfo,
  SyncQueueItem,
  UploadProgressState,
} from '../types/sync';
import {
  driveProjectKey,
  idbDeleteSyncMeta,
  idbDeleteSyncQueueItem,
  idbGetDriveProject,
  idbGetDriveRoot,
  idbGetSyncMeta,
  idbListSyncMetaForProject,
  idbListSyncQueue,
  idbPutSyncQueueItem,
  idbSaveDriveProject,
  idbSaveDriveRoot,
  idbSaveSyncMeta,
  syncMetaKey,
} from '../storage/idb';
import {
  downloadDriveFile,
  DriveApiError,
  ensureDriveFolder,
  getDriveFileMeta,
  listDriveFiles,
  patchDriveFile,
  trashDriveFile,
  uploadDriveFile,
} from './driveApi';
import { estimateByteSize, sha256Hex } from './hashUtils';
import { basename, collectParentFolders, dirname, normalizePath } from '../utils/pathUtils';
import { guessMimeType, isBinaryFileName } from '../utils/detectLanguage';
import { buildProjectZipBlob } from '../storage/zipService';

const ROOT_FOLDER_NAME = 'TRIZHAX IDE';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const MAX_RETRY_COUNT = 5;

function dataUrlToBase64(dataUrl: string): { base64: string; mimeType: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.*)$/s);
  if (match) return { mimeType: match[1], base64: match[2] };
  return { mimeType: 'application/octet-stream', base64: dataUrl };
}

function base64ToDataUrl(base64: string, mimeType: string): string {
  return `data:${mimeType};base64,${base64}`;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const comma = str.indexOf(',');
      resolve(comma >= 0 ? str.slice(comma + 1) : str);
    };
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function ensureRootStructure(
  accountSub: string,
  email: string
): Promise<DriveRootStructure> {
  const cached = await idbGetDriveRoot(accountSub);
  if (cached?.rootId && cached?.projectsId && cached?.backupsId && cached?.workspaceId) {
    try {
      const meta = await getDriveFileMeta(accountSub, cached.rootId);
      if (!meta.trashed) return cached;
    } catch (err) {
      if (err instanceof DriveApiError && err.status === 401) throw err;
      // If deleted remotely (404), recreate cleanly below
    }
  }

  const rootRes = await ensureDriveFolder(accountSub, {
    name: ROOT_FOLDER_NAME,
    appPropertyKey: 'trizhaxRole',
    appPropertyValue: 'root',
  });
  const [projectsRes, backupsRes, workspaceRes] = await Promise.all([
    ensureDriveFolder(accountSub, {
      name: 'Projects',
      parentId: rootRes.folder.id,
      appPropertyKey: 'trizhaxRole',
      appPropertyValue: 'projects',
    }),
    ensureDriveFolder(accountSub, {
      name: 'Backups',
      parentId: rootRes.folder.id,
      appPropertyKey: 'trizhaxRole',
      appPropertyValue: 'backups',
    }),
    ensureDriveFolder(accountSub, {
      name: 'Workspace',
      parentId: rootRes.folder.id,
      appPropertyKey: 'trizhaxRole',
      appPropertyValue: 'workspace',
    }),
  ]);

  const structure: DriveRootStructure = {
    accountSub,
    rootId: rootRes.folder.id,
    projectsId: projectsRes.folder.id,
    backupsId: backupsRes.folder.id,
    workspaceId: workspaceRes.folder.id,
    email,
    updatedAt: Date.now(),
  };
  await idbSaveDriveRoot(structure);
  return structure;
}

export async function ensureProjectStructure(
  accountSub: string,
  email: string,
  projectId: string,
  projectName: string
): Promise<DriveProjectMapping> {
  const existing = await idbGetDriveProject(accountSub, projectId);
  if (existing?.driveFolderId) {
    try {
      const meta = await getDriveFileMeta(accountSub, existing.driveFolderId);
      if (!meta.trashed) return existing;
    } catch (err) {
      if (err instanceof DriveApiError && err.status === 401) throw err;
    }
  }

  const roots = await ensureRootStructure(accountSub, email);
  const folderRes = await ensureDriveFolder(accountSub, {
    name: projectName,
    parentId: roots.projectsId,
    appPropertyKey: 'trizhaxProjectId',
    appPropertyValue: projectId,
  });

  const mapping: DriveProjectMapping = {
    key: driveProjectKey(accountSub, projectId),
    accountSub,
    projectId,
    driveFolderId: folderRes.folder.id,
    folderName: projectName,
    subFolderIds: existing?.subFolderIds || {},
    lastSyncedAt: existing?.lastSyncedAt ?? null,
    status: 'synced',
    webViewLink: folderRes.folder.webViewLink,
  };
  await idbSaveDriveProject(mapping);
  return mapping;
}

export async function ensureNestedFolder(
  accountSub: string,
  mapping: DriveProjectMapping,
  folderPath: string
): Promise<{ mapping: DriveProjectMapping; folderId: string }> {
  const clean = normalizePath(folderPath);
  if (!clean) return { mapping, folderId: mapping.driveFolderId };
  if (mapping.subFolderIds[clean]) {
    return { mapping, folderId: mapping.subFolderIds[clean] };
  }

  const segments = clean.split('/');
  let parentId = mapping.driveFolderId;
  let currentPath = '';
  const nextSubIds = { ...mapping.subFolderIds };

  for (const seg of segments) {
    currentPath = currentPath ? `${currentPath}/${seg}` : seg;
    if (nextSubIds[currentPath]) {
      parentId = nextSubIds[currentPath];
      continue;
    }
    const res = await ensureDriveFolder(accountSub, {
      name: seg,
      parentId,
    });
    nextSubIds[currentPath] = res.folder.id;
    parentId = res.folder.id;
  }

  const updated: DriveProjectMapping = { ...mapping, subFolderIds: nextSubIds };
  await idbSaveDriveProject(updated);
  return { mapping: updated, folderId: parentId };
}

export interface FileUploadResult {
  outcome: 'synced' | 'skipped' | 'conflict';
  meta?: FileSyncMetadata;
  conflict?: SyncConflictInfo;
  bytesUploaded?: number;
}

export async function syncSingleFileUpload(
  accountSub: string,
  email: string,
  projectId: string,
  projectName: string,
  file: Pick<ProjectFile, 'path' | 'content' | 'isBinary' | 'mimeType' | 'updatedAt'>,
  opts: { forceOverwrite?: boolean } = {}
): Promise<FileUploadResult> {
  const cleanPath = normalizePath(file.path);
  const hash = await sha256Hex(file.content);
  const prevMeta = await idbGetSyncMeta(accountSub, projectId, cleanPath);

  if (
    !opts.forceOverwrite &&
    prevMeta?.driveFileId &&
    prevMeta.contentHash === hash &&
    prevMeta.status === 'synced'
  ) {
    return { outcome: 'skipped', meta: prevMeta, bytesUploaded: 0 };
  }

  const mapping0 = await ensureProjectStructure(accountSub, email, projectId, projectName);
  const parentFolderPath = dirname(cleanPath);
  const { mapping, folderId: parentId } = await ensureNestedFolder(accountSub, mapping0, parentFolderPath);
  const fileName = basename(cleanPath);

  let targetFileId = prevMeta?.driveFileId || null;

  if (targetFileId && !opts.forceOverwrite) {
    try {
      const remoteMeta = await getDriveFileMeta(accountSub, targetFileId);
      if (remoteMeta.trashed) {
        targetFileId = null;
      } else if (
        remoteMeta.modifiedTime &&
        prevMeta?.remoteModifiedTime &&
        Date.parse(remoteMeta.modifiedTime) > Date.parse(prevMeta.remoteModifiedTime) + 1000
      ) {
        const dl = await downloadDriveFile(accountSub, targetFileId, Boolean(file.isBinary));
        const remoteContent =
          file.isBinary && dl.isBase64
            ? base64ToDataUrl(dl.content, dl.mimeType || file.mimeType || guessMimeType(cleanPath))
            : dl.content;
        const remoteHash = await sha256Hex(remoteContent);
        if (remoteHash !== hash) {
          const conflictMeta: FileSyncMetadata = {
            key: syncMetaKey(accountSub, projectId, cleanPath),
            accountSub,
            projectId,
            path: cleanPath,
            kind: 'file',
            driveFileId: targetFileId,
            contentHash: prevMeta.contentHash,
            localUpdatedAt: file.updatedAt,
            remoteModifiedTime: remoteMeta.modifiedTime,
            lastSyncedAt: prevMeta.lastSyncedAt,
            status: 'conflict',
            retryCount: 0,
            lastError: 'Modified on another device.',
          };
          await idbSaveSyncMeta(conflictMeta);
          return {
            outcome: 'conflict',
            meta: conflictMeta,
            conflict: {
              accountSub,
              projectId,
              path: cleanPath,
              driveFileId: targetFileId,
              localContent: file.content,
              remoteContent,
              localUpdatedAt: file.updatedAt,
              remoteModifiedTime: remoteMeta.modifiedTime,
              isBinary: file.isBinary,
              mimeType: file.mimeType,
            },
          };
        }
      }
    } catch (err) {
      if (err instanceof DriveApiError && err.status === 404) {
        targetFileId = null;
      } else {
        throw err;
      }
    }
  }

  let uploadContent = file.content;
  let mimeType = file.mimeType || guessMimeType(cleanPath);
  let isBase64 = false;
  if (file.isBinary && file.content.startsWith('data:')) {
    const parsed = dataUrlToBase64(file.content);
    uploadContent = parsed.base64;
    mimeType = parsed.mimeType;
    isBase64 = true;
  }

  const res = await uploadDriveFile(accountSub, {
    fileId: targetFileId,
    parentId,
    name: fileName,
    content: uploadContent,
    mimeType,
    isBase64,
    appProperties: {
      trizhaxProjectId: projectId,
      trizhaxPath: cleanPath,
    },
  });

  const now = Date.now();
  const nextMeta: FileSyncMetadata = {
    key: syncMetaKey(accountSub, projectId, cleanPath),
    accountSub,
    projectId,
    path: cleanPath,
    kind: 'file',
    driveFileId: res.file.id,
    contentHash: hash,
    localUpdatedAt: file.updatedAt,
    remoteModifiedTime: res.file.modifiedTime || new Date(now).toISOString(),
    lastSyncedAt: now,
    status: 'synced',
    retryCount: 0,
    webViewLink: res.file.webViewLink,
    sizeBytes: res.bytesUploaded,
  };
  await idbSaveSyncMeta(nextMeta);
  await idbSaveDriveProject({ ...mapping, lastSyncedAt: now, status: 'synced' });
  return { outcome: 'synced', meta: nextMeta, bytesUploaded: res.bytesUploaded };
}

export async function syncRenameOrMove(
  accountSub: string,
  email: string,
  projectId: string,
  projectName: string,
  oldPath: string,
  newPath: string,
  isFolder: boolean
): Promise<void> {
  const from = normalizePath(oldPath);
  const to = normalizePath(newPath);
  const mapping0 = await ensureProjectStructure(accountSub, email, projectId, projectName);

  if (isFolder) {
    const folderId = mapping0.subFolderIds[from];
    if (!folderId) {
      await ensureNestedFolder(accountSub, mapping0, to);
      return;
    }
    const oldParentPath = dirname(from);
    const newParentPath = dirname(to);
    let mapping = mapping0;
    let addParentId: string | undefined;
    let removeParentId: string | undefined;
    if (oldParentPath !== newParentPath) {
      const target = await ensureNestedFolder(accountSub, mapping, newParentPath);
      mapping = target.mapping;
      addParentId = target.folderId;
      removeParentId = oldParentPath ? mapping.subFolderIds[oldParentPath] : mapping.driveFolderId;
    }
    await patchDriveFile(accountSub, folderId, {
      name: basename(to),
      addParentId,
      removeParentId,
    });
    const nextSubIds: Record<string, string> = {};
    for (const [k, v] of Object.entries(mapping.subFolderIds)) {
      if (k === from) nextSubIds[to] = v;
      else if (k.startsWith(`${from}/`)) nextSubIds[`${to}/${k.slice(from.length + 1)}`] = v;
      else nextSubIds[k] = v;
    }
    await idbSaveDriveProject({ ...mapping, subFolderIds: nextSubIds, lastSyncedAt: Date.now() });
    const allMetas = await idbListSyncMetaForProject(accountSub, projectId);
    for (const m of allMetas) {
      if (m.path.startsWith(`${from}/`)) {
        const nextPath = `${to}/${m.path.slice(from.length + 1)}`;
        await idbDeleteSyncMeta(accountSub, projectId, m.path);
        await idbSaveSyncMeta({ ...m, key: syncMetaKey(accountSub, projectId, nextPath), path: nextPath });
      }
    }
    return;
  }

  const meta = await idbGetSyncMeta(accountSub, projectId, from);
  if (!meta?.driveFileId) return;

  const oldParentPath = dirname(from);
  const newParentPath = dirname(to);
  let addParentId: string | undefined;
  let removeParentId: string | undefined;
  if (oldParentPath !== newParentPath) {
    const target = await ensureNestedFolder(accountSub, mapping0, newParentPath);
    addParentId = target.folderId;
    removeParentId = oldParentPath ? target.mapping.subFolderIds[oldParentPath] : target.mapping.driveFolderId;
  }

  const updated = await patchDriveFile(accountSub, meta.driveFileId, {
    name: basename(to),
    addParentId,
    removeParentId,
    appProperties: { trizhaxProjectId: projectId, trizhaxPath: to },
  });

  await idbDeleteSyncMeta(accountSub, projectId, from);
  await idbSaveSyncMeta({
    ...meta,
    key: syncMetaKey(accountSub, projectId, to),
    path: to,
    remoteModifiedTime: updated.modifiedTime || meta.remoteModifiedTime,
    lastSyncedAt: Date.now(),
    status: 'synced',
  });
}

export async function syncDeleteRemote(
  accountSub: string,
  projectId: string,
  relPath: string,
  isFolder: boolean
): Promise<void> {
  const clean = normalizePath(relPath);
  if (isFolder) {
    const mapping = await idbGetDriveProject(accountSub, projectId);
    const folderId = mapping?.subFolderIds[clean];
    if (folderId) {
      await trashDriveFile(accountSub, folderId).catch((err) => {
        if (err instanceof DriveApiError && err.status === 404) return;
        throw err;
      });
    }
    if (mapping) {
      const nextSubIds = { ...mapping.subFolderIds };
      for (const k of Object.keys(nextSubIds)) {
        if (k === clean || k.startsWith(`${clean}/`)) delete nextSubIds[k];
      }
      await idbSaveDriveProject({ ...mapping, subFolderIds: nextSubIds, lastSyncedAt: Date.now() });
    }
    const allMetas = await idbListSyncMetaForProject(accountSub, projectId);
    for (const m of allMetas) {
      if (m.path === clean || m.path.startsWith(`${clean}/`)) {
        await idbDeleteSyncMeta(accountSub, projectId, m.path);
      }
    }
    return;
  }

  const meta = await idbGetSyncMeta(accountSub, projectId, clean);
  if (meta?.driveFileId) {
    await trashDriveFile(accountSub, meta.driveFileId).catch((err) => {
      if (err instanceof DriveApiError && err.status === 404) return;
      throw err;
    });
  }
  await idbDeleteSyncMeta(accountSub, projectId, clean);
}

export async function backupProjectZipToDrive(
  accountSub: string,
  email: string,
  project: ProjectRecord,
  files: ProjectFile[]
): Promise<{ fileId: string; name: string; webViewLink?: string }> {
  const roots = await ensureRootStructure(accountSub, email);
  const blob = await buildProjectZipBlob(files, project.folders);
  const base64 = await blobToBase64(blob);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const safeName = project.name.replace(/[^a-zA-Z0-9._-]+/g, '-');
  const zipName = `${safeName}-${stamp}.zip`;
  const res = await uploadDriveFile(accountSub, {
    parentId: roots.backupsId,
    name: zipName,
    content: base64,
    mimeType: 'application/zip',
    isBase64: true,
    appProperties: {
      trizhaxRole: 'backup',
      trizhaxProjectId: project.id,
    },
  });
  return { fileId: res.file.id, name: zipName, webViewLink: res.file.webViewLink };
}

export async function discoverCloudProjects(
  accountSub: string,
  email: string
): Promise<CloudProjectSummary[]> {
  const roots = await ensureRootStructure(accountSub, email);
  const entries = await listDriveFiles(accountSub, roots.projectsId);
  return entries
    .filter((e) => e.mimeType === FOLDER_MIME)
    .map((e) => ({
      driveFolderId: e.id,
      name: e.name,
      localProjectId: e.appProperties?.trizhaxProjectId,
      modifiedTime: e.modifiedTime,
      webViewLink: e.webViewLink,
    }));
}

export async function pullProjectFromDrive(
  accountSub: string,
  email: string,
  summary: CloudProjectSummary
): Promise<{ record: ProjectRecord; files: ProjectFile[] }> {
  const projectId = summary.localProjectId || `drive-${summary.driveFolderId.slice(0, 12)}`;
  const subFolderIds: Record<string, string> = {};
  const files: ProjectFile[] = [];
  const folders: string[] = [];

  async function walk(folderId: string, prefix: string): Promise<void> {
    const items = await listDriveFiles(accountSub, folderId);
    for (const item of items) {
      const relPath = normalizePath(prefix ? `${prefix}/${item.name}` : item.name);
      if (item.mimeType === FOLDER_MIME) {
        subFolderIds[relPath] = item.id;
        folders.push(relPath);
        await walk(item.id, relPath);
      } else {
        const binary = isBinaryFileName(relPath);
        const dl = await downloadDriveFile(accountSub, item.id, binary);
        const content =
          binary && dl.isBase64
            ? base64ToDataUrl(dl.content, dl.mimeType || guessMimeType(relPath))
            : dl.content;
        const updatedAt = item.modifiedTime ? Date.parse(item.modifiedTime) : Date.now();
        files.push({
          path: relPath,
          content,
          isBinary: binary,
          mimeType: dl.mimeType || guessMimeType(relPath),
          updatedAt,
        });
        const hash = await sha256Hex(content);
        await idbSaveSyncMeta({
          key: syncMetaKey(accountSub, projectId, relPath),
          accountSub,
          projectId,
          path: relPath,
          kind: 'file',
          driveFileId: item.id,
          contentHash: hash,
          localUpdatedAt: updatedAt,
          remoteModifiedTime: item.modifiedTime || new Date(updatedAt).toISOString(),
          lastSyncedAt: Date.now(),
          status: 'synced',
          retryCount: 0,
          webViewLink: item.webViewLink,
          sizeBytes: dl.size,
        });
      }
    }
  }

  await walk(summary.driveFolderId, '');

  const mapping: DriveProjectMapping = {
    key: driveProjectKey(accountSub, projectId),
    accountSub,
    projectId,
    driveFolderId: summary.driveFolderId,
    folderName: summary.name,
    subFolderIds,
    lastSyncedAt: Date.now(),
    status: 'synced',
    webViewLink: summary.webViewLink,
  };
  await idbSaveDriveProject(mapping);

  const firstEntry =
    files.find((f) => f.path.endsWith('index.html'))?.path ||
    files.find((f) => f.path.endsWith('.py'))?.path ||
    files[0]?.path ||
    null;

  const record: ProjectRecord = {
    id: projectId,
    name: summary.name,
    description: 'Synced from Google Drive',
    language: firstEntry?.endsWith('.py') ? 'python' : firstEntry?.endsWith('.sql') ? 'sql' : 'html',
    folders: Array.from(new Set([...folders, ...files.flatMap((f) => collectParentFolders(f.path))])).sort(),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    storageBackend: 'idb',
    openTabs: files.slice(0, 4).map((f) => f.path),
    activeTab: firstEntry,
  };
  return { record, files };
}

export async function enqueueSyncOp(
  item: Omit<SyncQueueItem, 'id' | 'createdAt' | 'nextAttemptAt' | 'retryCount' | 'status'>
): Promise<SyncQueueItem> {
  const existing = await idbListSyncQueue(item.accountSub);
  const match = existing.find(
    (q) =>
      q.op === 'upload-file' &&
      item.op === 'upload-file' &&
      q.projectId === item.projectId &&
      q.path === item.path &&
      q.status !== 'running'
  );
  const entry: SyncQueueItem = {
    ...item,
    id: match?.id || `sq-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    createdAt: match?.createdAt || Date.now(),
    nextAttemptAt: Date.now(),
    retryCount: 0,
    status: 'pending',
    lastError: undefined,
  };
  await idbPutSyncQueueItem(entry);
  return entry;
}

export interface ProcessQueueCallbacks {
  onStatusChange?: (projectId: string, path: string, status: FileSyncStatus, error?: string) => void;
  onProgress?: (progress: UploadProgressState) => void;
  onConflict?: (conflict: SyncConflictInfo) => void;
  onAuthError?: (err: DriveApiError) => void;
}

export async function processSyncQueue(
  accountSub: string,
  email: string,
  callbacks: ProcessQueueCallbacks = {},
  opts: { ignoreBackoff?: boolean } = {}
): Promise<{ synced: number; failed: number; conflicts: number; skippedOffline: boolean }> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { synced: 0, failed: 0, conflicts: 0, skippedOffline: true };
  }

  const all = await idbListSyncQueue(accountSub);
  const now = Date.now();
  const due = all.filter((q) => {
    if (q.status === 'failed' && !opts.ignoreBackoff) return false;
    return opts.ignoreBackoff || q.nextAttemptAt <= now;
  });

  if (due.length === 0) return { synced: 0, failed: 0, conflicts: 0, skippedOffline: false };

  let synced = 0;
  let failed = 0;
  let conflicts = 0;
  let bytesTransferred = 0;
  const totalBytes = due.reduce((acc, q) => acc + estimateByteSize(q.content || '', q.isBinary), 0);

  for (let i = 0; i < due.length; i += 1) {
    const item = due[i];
    callbacks.onProgress?.({
      active: true,
      completed: i,
      total: due.length,
      currentPath: `${item.projectName}/${item.path}`,
      bytesTransferred,
      totalBytes,
    });
    callbacks.onStatusChange?.(item.projectId, item.path, 'syncing');

    try {
      await idbPutSyncQueueItem({ ...item, status: 'running' });

      if (item.op === 'upload-file') {
        const res = await syncSingleFileUpload(accountSub, email, item.projectId, item.projectName, {
          path: item.path,
          content: item.content ?? '',
          isBinary: item.isBinary,
          mimeType: item.mimeType,
          updatedAt: item.createdAt,
        });
        bytesTransferred += res.bytesUploaded || 0;
        if (res.outcome === 'conflict' && res.conflict) {
          conflicts += 1;
          callbacks.onStatusChange?.(item.projectId, item.path, 'conflict', 'Modified on another device');
          callbacks.onConflict?.(res.conflict);
          await idbDeleteSyncQueueItem(item.id);
          continue;
        }
        callbacks.onStatusChange?.(item.projectId, item.path, 'synced');
      } else if (item.op === 'create-project') {
        await ensureProjectStructure(accountSub, email, item.projectId, item.projectName);
      } else if (item.op === 'create-folder') {
        const map = await ensureProjectStructure(accountSub, email, item.projectId, item.projectName);
        await ensureNestedFolder(accountSub, map, item.path);
      } else if (item.op === 'rename-file' || item.op === 'rename-folder') {
        if (item.oldPath) {
          await syncRenameOrMove(
            accountSub,
            email,
            item.projectId,
            item.projectName,
            item.oldPath,
            item.path,
            item.op === 'rename-folder'
          );
        }
        callbacks.onStatusChange?.(item.projectId, item.path, 'synced');
      } else if (item.op === 'delete-file' || item.op === 'delete-folder') {
        await syncDeleteRemote(accountSub, item.projectId, item.path, item.op === 'delete-folder');
      }

      await idbDeleteSyncQueueItem(item.id);
      synced += 1;
    } catch (err) {
      if (err instanceof DriveApiError && (err.code === 'TOKEN_REVOKED' || err.code === 'UNAUTHENTICATED' || err.code === 'ACCOUNT_MISMATCH')) {
        await idbPutSyncQueueItem({ ...item, status: 'pending', lastError: err.message });
        callbacks.onAuthError?.(err);
        callbacks.onProgress?.({ active: false, completed: i, total: due.length, currentPath: '', bytesTransferred, totalBytes });
        return { synced, failed, conflicts, skippedOffline: false };
      }

      const retryCount = item.retryCount + 1;
      const exhausted = retryCount >= MAX_RETRY_COUNT;
      const backoffMs = Math.min(30_000, 1000 * 2 ** (retryCount - 1));
      const msg = (err as Error).message || 'Sync failed';
      await idbPutSyncQueueItem({
        ...item,
        retryCount,
        status: exhausted ? 'failed' : 'pending',
        nextAttemptAt: Date.now() + backoffMs,
        lastError: msg,
      });
      callbacks.onStatusChange?.(item.projectId, item.path, 'failed', msg);
      failed += 1;
    }
  }

  callbacks.onProgress?.({
    active: false,
    completed: due.length,
    total: due.length,
    currentPath: '',
    bytesTransferred,
    totalBytes,
  });
  return { synced, failed, conflicts, skippedOffline: false };
}

export async function migrateProjectsToDrive(
  accountSub: string,
  email: string,
  entries: { project: ProjectRecord; files: ProjectFile[] }[],
  onProgress?: (p: UploadProgressState) => void,
  onConflict?: (c: SyncConflictInfo) => void
): Promise<{ uploadedFiles: number; skippedFiles: number; conflicts: number; errors: string[] }> {
  const totalFiles = entries.reduce((sum, e) => sum + e.files.length, 0);
  const totalBytes = entries.reduce(
    (sum, e) => sum + e.files.reduce((fs, f) => fs + estimateByteSize(f.content, f.isBinary), 0),
    0
  );
  let completed = 0;
  let bytesTransferred = 0;
  let uploadedFiles = 0;
  let skippedFiles = 0;
  let conflicts = 0;
  const errors: string[] = [];

  for (const { project, files } of entries) {
    try {
      const mapping = await ensureProjectStructure(accountSub, email, project.id, project.name);
      for (const folder of project.folders) {
        await ensureNestedFolder(accountSub, mapping, folder);
      }
      for (const file of files) {
        onProgress?.({
          active: true,
          completed,
          total: totalFiles,
          currentPath: `${project.name}/${file.path}`,
          bytesTransferred,
          totalBytes,
        });
        try {
          const res = await syncSingleFileUpload(accountSub, email, project.id, project.name, file);
          bytesTransferred += res.bytesUploaded || 0;
          if (res.outcome === 'synced') uploadedFiles += 1;
          else if (res.outcome === 'skipped') skippedFiles += 1;
          else if (res.outcome === 'conflict' && res.conflict) {
            conflicts += 1;
            onConflict?.(res.conflict);
          }
        } catch (err) {
          errors.push(`${project.name}/${file.path}: ${(err as Error).message}`);
        }
        completed += 1;
      }
    } catch (err) {
      errors.push(`${project.name}: ${(err as Error).message}`);
    }
  }

  onProgress?.({
    active: false,
    completed: totalFiles,
    total: totalFiles,
    currentPath: '',
    bytesTransferred,
    totalBytes,
  });

  return { uploadedFiles, skippedFiles, conflicts, errors };
}
