import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  Square,
  MoreVertical,
  FolderPlus,
  Download,
  Save,
  Share2,
  Settings,
  HardDrive,
  Cloud,
  LogOut,
} from 'lucide-react';
import { RuntimeStatusState, SaveState } from '../../types/ide';
import { AuthSessionState, FileSyncStatus } from '../../types/sync';
import { TrizhaxLogo } from '../Logo';

interface MobileHeaderProps {
  projectName: string;
  activeFilePath: string | null;
  runtimeStatus: RuntimeStatusState;
  saveState: SaveState;
  onRun: () => void;
  onStop: () => void;
  onNewProject: () => void;
  onSave: () => void;
  onDownloadZip: () => void;
  onShare: () => void;
  onOpenSettings: () => void;
  onOpenStorage: () => void;
  authSession: AuthSessionState;
  overallSyncStatus: FileSyncStatus;
  onGoogleSignIn: () => void;
  onOpenCloudPanel: () => void;
  onGoogleSignOut: () => void;
}

export function MobileHeader({
  projectName,
  runtimeStatus,
  saveState,
  onRun,
  onStop,
  onNewProject,
  onSave,
  onDownloadZip,
  onShare,
  onOpenSettings,
  onOpenStorage,
  authSession,
  overallSyncStatus,
  onGoogleSignIn,
  onOpenCloudPanel,
  onGoogleSignOut,
}: MobileHeaderProps): React.ReactElement {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const isBusy = runtimeStatus.state === 'running' || runtimeStatus.state === 'loading';

  return (
    <header
      className="h-13 shrink-0 flex items-center justify-between gap-2 px-2.5 border-b pt-safe z-40 tx-glass"
      style={{
        backgroundColor: 'var(--tx-bg-chrome)',
        borderColor: 'var(--tx-border)',
      }}
    >
      <div className="flex items-center gap-2 min-w-0">
        <TrizhaxLogo compact />
        <div className="min-w-0">
          <div className="text-xs font-bold text-white truncate leading-tight">
            {projectName}
          </div>
          <div className="text-[10px] text-slate-400 leading-tight flex items-center gap-1">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                saveState.status === 'saved'
                  ? 'bg-emerald-400'
                  : saveState.status === 'saving'
                  ? 'bg-cyan-400 animate-pulse'
                  : saveState.status === 'error'
                  ? 'bg-rose-400'
                  : 'bg-amber-400'
              }`}
            />
            <span>
              {authSession.authenticated
                ? overallSyncStatus === 'syncing'
                  ? 'Syncing Drive…'
                  : overallSyncStatus === 'synced'
                  ? 'Drive synced'
                  : overallSyncStatus === 'offline'
                  ? 'Offline (local)'
                  : overallSyncStatus === 'conflict'
                  ? 'Sync conflict'
                  : overallSyncStatus === 'failed'
                  ? 'Sync failed'
                  : 'Drive connected'
                : saveState.status === 'saved'
                ? 'Saved locally'
                : saveState.status === 'saving'
                ? 'Saving...'
                : 'Unsaved'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isBusy ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white tx-neon-btn-stop active:scale-95"
            aria-label="Stop execution"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRun}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold text-white tx-neon-btn-run active:scale-95"
            aria-label="Run code"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Run</span>
          </button>
        )}

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="p-2 rounded-lg border text-slate-200 active:bg-white/10"
            style={{ borderColor: 'var(--tx-border)' }}
            aria-label="Project actions"
          >
            <MoreVertical className="w-4 h-4" />
          </button>

          {menuOpen && (
            <div
              className="absolute right-0 mt-1.5 w-52 rounded-xl border p-1.5 shadow-2xl z-50 tx-animate-in"
              style={{
                backgroundColor: 'var(--tx-bg-elevated)',
                borderColor: 'var(--tx-border-strong)',
              }}
            >
              {[
                {
                  icon: <Cloud className="w-4 h-4 text-cyan-300" />,
                  label: authSession.authenticated ? `Google Drive (${authSession.activeAccount?.email})` : 'Continue with Google',
                  fn: authSession.authenticated ? onOpenCloudPanel : onGoogleSignIn,
                },
                ...(authSession.authenticated
                  ? [{ icon: <LogOut className="w-4 h-4 text-rose-300" />, label: 'Sign Out Google', fn: onGoogleSignOut }]
                  : []),
                { icon: <FolderPlus className="w-4 h-4 text-cyan-400" />, label: 'New / Import Project', fn: onNewProject },
                { icon: <Save className="w-4 h-4 text-emerald-400" />, label: 'Save Now', fn: onSave },
                { icon: <Download className="w-4 h-4 text-sky-400" />, label: 'Download ZIP', fn: onDownloadZip },
                { icon: <Share2 className="w-4 h-4 text-purple-400" />, label: 'Share Link', fn: onShare },
                { icon: <HardDrive className="w-4 h-4 text-cyan-300" />, label: 'Local Storage', fn: onOpenStorage },
                { icon: <Settings className="w-4 h-4 text-slate-300" />, label: 'Settings', fn: onOpenSettings },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => {
                    item.fn();
                    setMenuOpen(false);
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-100 hover:bg-white/5 active:bg-white/10 text-left"
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
