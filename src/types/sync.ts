export type FileSyncStatus =
  | 'local'
  | 'syncing'
  | 'synced'
  | 'failed'
  | 'offline'
  | 'conflict';

export interface GoogleAccount {
  sub: string;
  email: string;
  name: string;
  picture: string;
  status: 'connected' | 'revoked';
  connectedAt: number;
  expiresAt?: number;
}

export interface AuthConfigStatus {
  reachable: boolean;
  configured: boolean;
  missingVars: string[];
  scope?: string;
  redirectUri?: string;
  appOrigin?: string;
  error?: string;
}

export interface AuthSessionState {
  loaded: boolean;
  configured: boolean;
  authenticated: boolean;
  activeAccount: GoogleAccount | null;
  accounts: GoogleAccount[];
  backendReachable: boolean;
}

export interface DriveQuotaInfo {
  limitBytes: number;
  usageBytes: number;
  usageInDriveBytes: number;
  usageInDriveTrashBytes: number;
}

export interface DriveRootStructure {
  accountSub: string;
  rootId: string;
  projectsId: string;
  backupsId: string;
  workspaceId: string;
  email: string;
  updatedAt: number;
}

export interface DriveProjectMapping {
  key: string;
  accountSub: string;
  projectId: string;
  driveFolderId: string;
  folderName: string;
  subFolderIds: Record<string, string>;
  lastSyncedAt: number | null;
  status: FileSyncStatus;
  webViewLink?: string;
}

export interface FileSyncMetadata {
  key: string;
  accountSub: string;
  projectId: string;
  path: string;
  kind: 'file' | 'folder';
  driveFileId: string | null;
  contentHash: string;
  localUpdatedAt: number;
  remoteModifiedTime: string | null;
  lastSyncedAt: number | null;
  status: FileSyncStatus;
  retryCount: number;
  lastError?: string;
  webViewLink?: string;
  sizeBytes?: number;
}

export type SyncQueueOpType =
  | 'upload-file'
  | 'create-folder'
  | 'rename-file'
  | 'rename-folder'
  | 'delete-file'
  | 'delete-folder'
  | 'create-project'
  | 'backup-zip';

export interface SyncQueueItem {
  id: string;
  accountSub: string;
  projectId: string;
  projectName: string;
  op: SyncQueueOpType;
  path: string;
  oldPath?: string;
  content?: string;
  isBinary?: boolean;
  mimeType?: string;
  createdAt: number;
  nextAttemptAt: number;
  retryCount: number;
  status: 'pending' | 'running' | 'failed';
  lastError?: string;
}

export interface SyncConflictInfo {
  accountSub: string;
  projectId: string;
  path: string;
  driveFileId: string;
  localContent: string;
  remoteContent: string;
  localUpdatedAt: number;
  remoteModifiedTime: string;
  isBinary?: boolean;
  mimeType?: string;
}

export interface UploadProgressState {
  active: boolean;
  completed: number;
  total: number;
  currentPath: string;
  bytesTransferred: number;
  totalBytes: number;
}

export interface DriveFileEntry {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  md5Checksum?: string;
  sha256Checksum?: string;
  parents?: string[];
  appProperties?: Record<string, string>;
  webViewLink?: string;
  trashed?: boolean;
}

export interface CloudProjectSummary {
  driveFolderId: string;
  name: string;
  localProjectId?: string;
  modifiedTime?: string;
  webViewLink?: string;
}
