import React, { useState } from 'react';
import { Cloud, CheckSquare, Square, X, ShieldCheck, Upload } from 'lucide-react';
import { ProjectRecord } from '../../types/ide';

interface GuestMigrationModalProps {
  open: boolean;
  email: string;
  projects: ProjectRecord[];
  onClose: () => void;
  onUploadAll: () => void;
  onUploadSelected: (ids: string[]) => void;
  onSkip: () => void;
}

export function GuestMigrationModal({
  open,
  email,
  projects,
  onClose,
  onUploadAll,
  onUploadSelected,
  onSkip,
}: GuestMigrationModalProps): React.ReactElement | null {
  const [selected, setSelected] = useState<Set<string>>(() => new Set(projects.map((p) => p.id)));

  if (!open) return null;

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Migrate local projects to Google Drive"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Cloud className="w-4 h-4 text-cyan-400" />
            Migrate Local Projects to Google Drive?
          </h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          Signed in as <strong className="text-cyan-300">{email}</strong>. You have{' '}
          <strong>{projects.length}</strong> local project{projects.length === 1 ? '' : 's'} saved in this browser. Choose what to upload to <code className="text-cyan-200">TRIZHAX IDE/Projects/</code>.
        </p>

        <div className="max-h-56 overflow-y-auto space-y-1.5 border rounded-xl p-2 bg-black/30" style={{ borderColor: 'var(--tx-border)' }}>
          {projects.map((p) => {
            const checked = selected.has(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggle(p.id)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-left text-xs transition-colors cursor-pointer ${
                  checked ? 'bg-cyan-500/15 border border-cyan-400/35 text-white' : 'hover:bg-white/5 text-slate-300 border border-transparent'
                }`}
              >
                {checked ? (
                  <CheckSquare className="w-4 h-4 text-cyan-400 shrink-0" />
                ) : (
                  <Square className="w-4 h-4 text-slate-500 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="font-semibold truncate">{p.name}</div>
                  <div className="text-[10px] text-slate-400 uppercase">{p.language} · {p.storageBackend}</div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/90">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>Your local files are <strong>never deleted</strong> after migration.</span>
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => {
              onSkip();
              onClose();
            }}
            className="px-3.5 py-2 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            Continue without migration
          </button>
          <button
            type="button"
            disabled={selected.size === 0}
            onClick={() => {
              onUploadSelected(Array.from(selected));
              onClose();
            }}
            className="px-3.5 py-2 rounded-lg border border-cyan-400/40 bg-cyan-500/15 hover:bg-cyan-500/25 disabled:opacity-40 text-xs font-semibold text-cyan-200 cursor-pointer"
          >
            Upload Selected ({selected.size})
          </button>
          <button
            type="button"
            onClick={() => {
              onUploadAll();
              onClose();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-white tx-neon-btn-run cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Upload All Projects
          </button>
        </div>
      </div>
    </div>
  );
}
