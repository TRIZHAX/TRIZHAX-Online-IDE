import React, { useRef, useState } from 'react';
import { X, FolderInput, Sparkles, Globe, Cpu, Cloud } from 'lucide-react';
import { PROJECT_TEMPLATES, ProjectTemplate } from '../../constants/templates';

interface NewProjectModalProps {
  open: boolean;
  onClose: () => void;
  onCreateFromTemplate: (template: ProjectTemplate, customName: string) => void;
  onImportZip: (file: File) => void;
}

export function NewProjectModal({
  open,
  onClose,
  onCreateFromTemplate,
  onImportZip,
}: NewProjectModalProps): React.ReactElement | null {
  const [selectedId, setSelectedId] = useState(PROJECT_TEMPLATES[0].id);
  const [name, setName] = useState('');
  const zipRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const selected = PROJECT_TEMPLATES.find((t) => t.id === selectedId) || PROJECT_TEMPLATES[0];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateFromTemplate(selected, name.trim() || selected.name.split(' (')[0]);
    setName('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Create new project"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b flex items-center justify-between" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">New Project — No Sign-In Required</h2>
          </div>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <label className="flex-1 space-y-1">
              <span className="text-xs font-medium text-slate-300">Project Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={selected.name.split(' (')[0]}
                className="w-full px-3 py-2 rounded-lg bg-black/40 border border-slate-700 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400"
              />
            </label>
            <button
              type="button"
              onClick={() => zipRef.current?.click()}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg border border-purple-400/40 bg-purple-500/15 hover:bg-purple-500/25 text-xs font-semibold text-purple-200 cursor-pointer shrink-0"
            >
              <FolderInput className="w-4 h-4" />
              Import Existing ZIP
            </button>
            <input
              ref={zipRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportZip(file);
                  onClose();
                }
                e.target.value = '';
              }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {PROJECT_TEMPLATES.map((tpl) => {
              const active = tpl.id === selectedId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedId(tpl.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_16px_rgba(0,229,255,0.16)]'
                      : 'border-slate-800 bg-black/25 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="text-xs font-bold text-white">{tpl.name}</span>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/40 border border-white/10 text-[9.5px] text-slate-300 shrink-0">
                      {tpl.tier === 'browser' ? (
                        <Globe className="w-2.5 h-2.5 text-emerald-400" />
                      ) : tpl.tier === 'wasm' ? (
                        <Cpu className="w-2.5 h-2.5 text-cyan-400" />
                      ) : (
                        <Cloud className="w-2.5 h-2.5 text-purple-400" />
                      )}
                      {tpl.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{tpl.description}</p>
                </button>
              );
            })}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-lg text-xs font-semibold text-white tx-neon-btn-run cursor-pointer"
            >
              Create Project
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
