import React, { useRef } from 'react';
import { X, HardDrive, Trash2, Download, Upload, RefreshCw, Database } from 'lucide-react';
import { ProjectRecord, StorageStats } from '../../types/ide';
import { formatBytes } from '../../storage/storageManager';

interface StorageModalProps {
  open: boolean;
  stats: StorageStats | null;
  projects: ProjectRecord[];
  activeProjectId: string;
  onClose: () => void;
  onRefresh: () => void;
  onClearCaches: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onDeleteProject: (projectId: string) => void;
  onResetAll: () => void;
}

export function StorageModal({
  open,
  stats,
  projects,
  activeProjectId,
  onClose,
  onRefresh,
  onClearCaches,
  onExportBackup,
  onImportBackup,
  onDeleteProject,
  onResetAll,
}: StorageModalProps): React.ReactElement | null {
  const backupInputRef = useRef<HTMLInputElement>(null);
  if (!open) return null;

  const usage = stats?.usageBytes ?? 0;
  const quota = stats?.quotaBytes ?? 0;
  const pct = quota > 0 ? Math.min(100, Math.max(1, (usage / quota) * 100)) : 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Local Storage Manager"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">Local Storage & Backups</h2>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={onRefresh} className="p-1.5 rounded text-slate-400 hover:text-cyan-300 cursor-pointer" title="Refresh stats">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={onClose} className="p-1.5 rounded text-slate-400 hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          <div className="p-3.5 rounded-xl border bg-black/35 space-y-2" style={{ borderColor: 'var(--tx-border)' }}>
            <div className="flex justify-between items-center">
              <span className="font-semibold text-slate-200">Browser Storage Usage</span>
              <span className="font-mono text-cyan-300">
                {formatBytes(usage)} / {quota > 0 ? formatBytes(quota) : 'N/A'}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  background: 'linear-gradient(90deg, #00e5ff, #3b82f6, #a855f7)',
                }}
              />
            </div>
            <p className="text-[10.5px] text-slate-400">
              Projects are durably saved in <strong>OPFS</strong> (where supported) &amp; <strong>IndexedDB</strong>. Cache API is used only for static app assets and Pyodide runtime caching.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { label: 'OPFS', val: stats?.opfsSupported ? `${stats.opfsProjectCount} proj` : 'Fallback' },
              { label: 'IndexedDB', val: `${stats?.idbProjectCount ?? 0} proj` },
              { label: 'Cache API', val: `${stats?.cacheEntryCount ?? 0} items` },
              { label: 'localStorage', val: formatBytes(stats?.localStorageBytes ?? 0) },
            ].map((item) => (
              <div key={item.label} className="p-2.5 rounded-lg bg-black/30 border border-slate-800">
                <div className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Database className="w-3 h-3 text-cyan-400" />
                  {item.label}
                </div>
                <div className="font-mono font-bold text-slate-100 mt-0.5">{item.val}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onExportBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export All Backup (JSON)
            </button>
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-cyan-400/35 text-cyan-200 hover:bg-cyan-500/10 font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Restore Backup
            </button>
            <input
              ref={backupInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onImportBackup(file);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={onClearCaches}
              className="px-3 py-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              Clear Asset Cache
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Saved Projects ({projects.length})
            </div>
            <div className="space-y-1 max-h-44 overflow-y-auto">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-black/30 border border-slate-800"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">
                      {p.name}{' '}
                      {p.id === activeProjectId && (
                        <span className="text-[9.5px] text-cyan-300 font-normal">(active)</span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500">
                      {p.storageBackend.toUpperCase()} · Updated {new Date(p.updatedAt).toLocaleString()}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={projects.length <= 1}
                    onClick={() => onDeleteProject(p.id)}
                    className="p-1.5 rounded text-slate-400 hover:text-rose-400 disabled:opacity-30 cursor-pointer"
                    title={projects.length <= 1 ? 'Keep at least one project' : 'Delete project'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t flex justify-end" style={{ borderColor: 'var(--tx-border)' }}>
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 font-medium cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Reset All Local Data
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
