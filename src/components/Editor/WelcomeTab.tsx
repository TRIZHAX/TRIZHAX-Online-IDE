import React from 'react';
import { FilePlus2, FolderOpen, FolderInput, Play, Zap } from 'lucide-react';
import { TrizhaxLogo } from '../Logo';

interface WelcomeTabProps {
  onNewFile: () => void;
  onNewProject: () => void;
  onImportZip: () => void;
  onQuickOpenMain: () => void;
}

export function WelcomeTab({
  onNewFile,
  onNewProject,
  onImportZip,
  onQuickOpenMain,
}: WelcomeTabProps): React.ReactElement {
  return (
    <div
      className="w-full h-full flex flex-col items-center justify-center p-6 text-center overflow-y-auto"
      style={{ backgroundColor: 'var(--tx-bg-editor)' }}
    >
      <TrizhaxLogo className="mb-3 scale-125" />
      <p className="text-sm text-slate-300 max-w-md mb-6">
        Code · Run · Create · Anywhere — <span className="text-cyan-300 font-semibold">No sign-in required.</span>
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-md">
        {[
          { icon: <FilePlus2 className="w-4 h-4 text-cyan-400" />, label: 'New File', sub: 'Create in workspace', fn: onNewFile },
          { icon: <FolderOpen className="w-4 h-4 text-purple-400" />, label: 'New Project', sub: 'Web, React, Python, SQL…', fn: onNewProject },
          { icon: <FolderInput className="w-4 h-4 text-emerald-400" />, label: 'Import ZIP', sub: 'Open existing project', fn: onImportZip },
          { icon: <Play className="w-4 h-4 text-amber-400" />, label: 'Open Entry File', sub: 'Resume coding now', fn: onQuickOpenMain },
        ].map((item) => (
          <button
            key={item.label}
            type="button"
            onClick={item.fn}
            className="flex items-center gap-3 p-3.5 rounded-xl border text-left transition-all hover:border-cyan-400/50 hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--tx-border)', backgroundColor: 'var(--tx-bg-panel)' }}
          >
            <div className="p-2 rounded-lg bg-black/35 border border-white/10">{item.icon}</div>
            <div>
              <div className="text-xs font-semibold text-white">{item.label}</div>
              <div className="text-[11px] text-slate-400">{item.sub}</div>
            </div>
          </button>
        ))}
      </div>

      <div className="mt-8 flex flex-wrap justify-center gap-3 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1"><Zap className="w-3 h-3 text-cyan-400" /> Run: Ctrl+Enter / F5</span>
        <span>Save: Ctrl+S</span>
        <span>Format: Shift+Alt+F</span>
        <span>Find: Ctrl+F</span>
      </div>
    </div>
  );
}
