import React from 'react';
import { AlertTriangle, X, Cloud, Laptop, Copy } from 'lucide-react';
import { SyncConflictInfo } from '../../types/sync';

interface ConflictResolutionModalProps {
  conflict: SyncConflictInfo | null;
  onResolve: (strategy: 'keep-local' | 'keep-cloud' | 'keep-both') => void;
  onClose: () => void;
}

export function ConflictResolutionModal({
  conflict,
  onResolve,
  onClose,
}: ConflictResolutionModalProps): React.ReactElement | null {
  if (!conflict) return null;

  const preview = (str: string) =>
    conflict.isBinary ? '(binary file content)' : str.slice(0, 1200) + (str.length > 1200 ? '\n…(truncated)' : '');

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Sync conflict detected"
    >
      <div
        className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'rgba(245, 158, 11, 0.55)' }}
      >
        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center gap-2 text-amber-300">
            <AlertTriangle className="w-4 h-4" />
            <h2 className="text-sm font-bold text-white">Sync Conflict Detected</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-xs text-slate-300">
            <code className="text-cyan-300">{conflict.path}</code> was changed on another device before your local edits synced. Choose safely how to resolve — nothing will be silently overwritten.
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-cyan-400/35 bg-black/40 overflow-hidden">
              <div className="px-3 py-1.5 bg-cyan-500/15 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-cyan-200 inline-flex items-center gap-1.5">
                  <Laptop className="w-3.5 h-3.5" /> Local Version
                </span>
                <span className="text-slate-400">{new Date(conflict.localUpdatedAt).toLocaleString()}</span>
              </div>
              <pre className="p-3 font-mono text-[10.5px] text-slate-200 overflow-auto max-h-56 whitespace-pre-wrap">
                {preview(conflict.localContent)}
              </pre>
            </div>

            <div className="rounded-xl border border-purple-400/35 bg-black/40 overflow-hidden">
              <div className="px-3 py-1.5 bg-purple-500/15 flex items-center justify-between text-[11px]">
                <span className="font-semibold text-purple-200 inline-flex items-center gap-1.5">
                  <Cloud className="w-3.5 h-3.5" /> Google Drive Version
                </span>
                <span className="text-slate-400">{new Date(conflict.remoteModifiedTime).toLocaleString()}</span>
              </div>
              <pre className="p-3 font-mono text-[10.5px] text-slate-200 overflow-auto max-h-56 whitespace-pre-wrap">
                {preview(conflict.remoteContent)}
              </pre>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onResolve('keep-both')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-xs font-semibold text-emerald-200 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              Save Both Versions
            </button>
            <button
              type="button"
              onClick={() => onResolve('keep-cloud')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-purple-600 hover:bg-purple-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              Keep Cloud Version
            </button>
            <button
              type="button"
              onClick={() => onResolve('keep-local')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
            >
              <Laptop className="w-3.5 h-3.5" />
              Keep Local (Overwrite Drive)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
