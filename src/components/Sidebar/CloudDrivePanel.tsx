import React from 'react';
import {
  Cloud,
  CloudOff,
  RefreshCw,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Folder,
  FileCode2,
  Download,
  Archive,
  LogOut,
  Upload,
  ShieldCheck,
} from 'lucide-react';
import {
  AuthSessionState,
  CloudProjectSummary,
  DriveQuotaInfo,
  FileSyncMetadata,
  SyncQueueItem,
  UploadProgressState,
} from '../../types/sync';
import { formatBytes } from '../../storage/storageManager';

interface CloudDrivePanelProps {
  session: AuthSessionState;
  quota: DriveQuotaInfo | null;
  cloudProjects: CloudProjectSummary[];
  projectSyncMeta: FileSyncMetadata[];
  queueItems: SyncQueueItem[];
  uploadProgress: UploadProgressState;
  lastSyncAt: number | null;
  isOnline: boolean;
  isRefreshing: boolean;
  onSignIn: () => void;
  onSyncNow: () => void;
  onRetryQueue: () => void;
  onRefreshCloudList: () => void;
  onPullCloudProject: (summary: CloudProjectSummary) => void;
  onBackupZipToDrive: () => void;
  onMigrateProjects: () => void;
  onDisconnect: (revoke: boolean) => void;
}

export function CloudDrivePanel({
  session,
  quota,
  cloudProjects,
  projectSyncMeta,
  queueItems,
  uploadProgress,
  lastSyncAt,
  isOnline,
  isRefreshing,
  onSignIn,
  onSyncNow,
  onRetryQueue,
  onRefreshCloudList,
  onPullCloudProject,
  onBackupZipToDrive,
  onMigrateProjects,
  onDisconnect,
}: CloudDrivePanelProps): React.ReactElement {
  if (!session.authenticated || !session.activeAccount) {
    return (
      <div className="h-full flex flex-col overflow-hidden">
        <div className="px-3 py-2.5 border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
            Google Drive Sync
          </span>
        </div>
        <div className="flex-1 overflow-y-auto p-4 flex flex-col items-center justify-center text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500/20 to-cyan-500/20 border border-cyan-400/35 flex items-center justify-center">
            <Cloud className="w-7 h-7 text-cyan-300" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-sm font-bold text-white">Guest Mode (Local Storage)</h3>
            <p className="text-xs text-slate-400 leading-relaxed max-w-[230px]">
              Your projects save automatically in your browser. Connect Google Drive to sync files under <code className="text-cyan-300">TRIZHAX IDE/</code> across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            className="w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-all cursor-pointer shadow-lg shadow-blue-900/30"
          >
            Continue with Google
          </button>
          <div className="text-[10.5px] text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Minimal <code className="text-slate-300">drive.file</code> scope · OAuth 2.0 + PKCE</span>
          </div>
          {!session.backendReachable && (
            <div className="w-full p-2.5 rounded-lg border border-amber-500/35 bg-amber-500/10 text-[10.5px] text-amber-200 text-left">
              Auth server offline. Start it with <code className="text-white">npm run auth-server</code> and configure <code className="text-white">.env</code> (see <code className="text-white">docs/GOOGLE_DRIVE_SETUP.md</code>).
            </div>
          )}
        </div>
      </div>
    );
  }

  const acct = session.activeAccount;
  const failedItems = queueItems.filter((q) => q.status === 'failed');
  const pendingItems = queueItems.filter((q) => q.status !== 'failed');
  const conflictFiles = projectSyncMeta.filter((m) => m.status === 'conflict');
  const syncedFiles = projectSyncMeta.filter((m) => m.status === 'synced');
  const quotaPct =
    quota && quota.limitBytes > 0
      ? Math.min(100, Math.max(1, (quota.usageBytes / quota.limitBytes) * 100))
      : 0;

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div
        className="px-3 py-2.5 border-b flex items-center justify-between shrink-0"
        style={{ borderColor: 'var(--tx-border)' }}
      >
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Google Drive
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSyncNow}
            disabled={isRefreshing || !isOnline}
            className="p-1.5 rounded text-cyan-300 hover:bg-white/5 disabled:opacity-40 cursor-pointer"
            title="Sync Now"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <a
            href="https://drive.google.com/drive/my-drive"
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded text-emerald-300 hover:bg-white/5"
            title="Open Google Drive"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        <div
          className="p-2.5 rounded-xl border space-y-2"
          style={{ borderColor: 'var(--tx-border)', backgroundColor: 'rgba(10,16,30,0.65)' }}
        >
          <div className="flex items-center gap-2.5">
            {acct.picture ? (
              <img src={acct.picture} alt={acct.name} referrerPolicy="no-referrer" className="w-8 h-8 rounded-full object-cover shrink-0" />
            ) : (
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                {acct.email[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-white truncate">{acct.name}</div>
              <div className="text-[10.5px] text-slate-400 truncate">{acct.email}</div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[10.5px]">
            <span className="inline-flex items-center gap-1">
              {!isOnline ? (
                <>
                  <CloudOff className="w-3 h-3 text-slate-400" />
                  <span className="text-slate-300">Offline (queued locally)</span>
                </>
              ) : acct.status === 'revoked' ? (
                <>
                  <AlertTriangle className="w-3 h-3 text-rose-400" />
                  <span className="text-rose-300">Access revoked</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                  <span className="text-emerald-300">Connected</span>
                </>
              )}
            </span>
            <span className="text-slate-500">
              {lastSyncAt ? `Synced ${new Date(lastSyncAt).toLocaleTimeString()}` : 'Not synced yet'}
            </span>
          </div>

          {quota && quota.limitBytes > 0 && (
            <div className="space-y-1 pt-1">
              <div className="flex justify-between text-[10px] text-slate-400">
                <span>Drive Storage</span>
                <span className="font-mono text-cyan-300">
                  {formatBytes(quota.usageBytes)} / {formatBytes(quota.limitBytes)}
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${quotaPct}%`,
                    background: 'linear-gradient(90deg, #00e5ff, #3b82f6, #a855f7)',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {uploadProgress.active && (
          <div className="p-2.5 rounded-xl border border-cyan-400/35 bg-cyan-500/10 space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-cyan-200">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Syncing ({uploadProgress.completed}/{uploadProgress.total})
              </span>
              <span className="font-mono text-[10px]">
                {uploadProgress.totalBytes > 0 ? `${Math.round((uploadProgress.bytesTransferred / uploadProgress.totalBytes) * 100)}%` : ''}
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-all"
                style={{
                  width: `${uploadProgress.total > 0 ? Math.max(8, (uploadProgress.completed / uploadProgress.total) * 100) : 10}%`,
                }}
              />
            </div>
            <div className="text-[10px] text-cyan-100/80 truncate font-mono">{uploadProgress.currentPath}</div>
          </div>
        )}

        {conflictFiles.length > 0 && (
          <div className="p-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-[11px] text-amber-200 space-y-1">
            <div className="font-semibold flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              {conflictFiles.length} conflict(s) detected
            </div>
            {conflictFiles.map((c) => (
              <div key={c.path} className="text-[10.5px] font-mono truncate">{c.path}</div>
            ))}
          </div>
        )}

        {(failedItems.length > 0 || pendingItems.length > 0) && (
          <div className="p-2.5 rounded-xl border border-slate-700 bg-black/30 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-semibold text-slate-200">
                Queue: {pendingItems.length} pending ·{' '}
                <span className={failedItems.length > 0 ? 'text-rose-300' : 'text-slate-400'}>
                  {failedItems.length} failed
                </span>
              </span>
              <button
                type="button"
                onClick={onRetryQueue}
                className="text-[10.5px] text-cyan-300 hover:underline cursor-pointer"
              >
                Retry All
              </button>
            </div>
            {failedItems.slice(0, 5).map((item) => (
              <div key={item.id} className="text-[10px] text-rose-300 bg-rose-500/10 rounded px-2 py-1">
                <div className="font-mono truncate">{item.projectName}/{item.path}</div>
                <div className="text-rose-200/75 truncate">{item.lastError}</div>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={onMigrateProjects}
            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-[11px] font-medium text-cyan-200 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Migrate Local
          </button>
          <button
            type="button"
            onClick={onBackupZipToDrive}
            className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-lg border border-purple-400/35 bg-purple-500/10 hover:bg-purple-500/20 text-[11px] font-medium text-purple-200 cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            Backup ZIP
          </button>
        </div>

        <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center justify-between">
            <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Drive Projects ({cloudProjects.length})
            </span>
            <button
              type="button"
              onClick={onRefreshCloudList}
              className="text-[10px] text-cyan-400 hover:underline cursor-pointer"
            >
              Refresh
            </button>
          </div>
          {cloudProjects.length === 0 ? (
            <div className="text-[11px] text-slate-500 py-2">
              No cloud projects yet. Click <strong>Migrate Local</strong> or edit a file to start syncing.
            </div>
          ) : (
            <div className="space-y-1">
              {cloudProjects.map((cp) => (
                <div
                  key={cp.driveFolderId}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-black/25 border border-slate-800"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Folder className="w-4 h-4 text-cyan-400 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-medium text-white truncate">{cp.name}</div>
                      <div className="text-[9.5px] text-slate-500 truncate">
                        {cp.modifiedTime ? new Date(cp.modifiedTime).toLocaleDateString() : 'Google Drive'}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPullCloudProject(cp)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-600/80 hover:bg-blue-500 text-[10px] font-semibold text-white shrink-0 cursor-pointer"
                    title="Pull project from Google Drive to this device"
                  >
                    <Download className="w-3 h-3" />
                    Pull
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            Synced Project Files ({syncedFiles.length})
          </div>
          <div className="space-y-1 max-h-40 overflow-y-auto">
            {syncedFiles.length === 0 ? (
              <div className="text-[11px] text-slate-500 py-1">No files synced for the active project yet.</div>
            ) : (
              syncedFiles.map((f) => (
                <div key={f.key} className="flex items-center justify-between gap-1.5 px-2 py-1 rounded hover:bg-white/5 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 min-w-0 truncate text-slate-300 font-mono">
                    <FileCode2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="truncate">{f.path}</span>
                  </span>
                  <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--tx-border)' }}>
          <button
            type="button"
            onClick={() => onDisconnect(false)}
            className="w-full py-1.5 rounded-lg border border-slate-700 text-slate-300 hover:bg-white/5 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out (Keep Local Files)
          </button>
          <button
            type="button"
            onClick={() => onDisconnect(true)}
            className="w-full py-1.5 rounded-lg border border-rose-500/35 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-[11px] cursor-pointer"
          >
            Disconnect &amp; Revoke Drive Access
          </button>
        </div>
      </div>
    </div>
  );
}
