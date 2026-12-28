import React, { useState, useRef, useEffect } from 'react';
import {
  Bug,
  ChevronDown,
  Cloud,
  Download,
  FolderPlus,
  Maximize2,
  Minimize2,
  PanelBottom,
  PanelLeft,
  PanelRight,
  Play,
  Save,
  Settings,
  Share2,
  Square,
  Trash2,
  CheckCircle2,
  Loader2,
  AlertCircle,
  Cpu,
  Globe,
} from 'lucide-react';
import { LANGUAGES, getTierLabel } from '../constants/languages';
import { LanguageId, ProjectRecord, RuntimeStatusState, SaveState } from '../types/ide';
import { AuthSessionState, FileSyncStatus } from '../types/sync';
import { TrizhaxLogo } from './Logo';
import { GoogleAccountControl } from './Auth/GoogleAccountControl';

interface TopBarProps {
  project: ProjectRecord;
  projects: ProjectRecord[];
  language: LanguageId;
  runtimeStatus: RuntimeStatusState;
  saveState: SaveState;
  showSidebar: boolean;
  showPreview: boolean;
  showBottom: boolean;
  isFullscreen: boolean;
  compact?: boolean;
  onSelectProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onNewProject: () => void;
  onChangeLanguage: (lang: LanguageId) => void;
  onRun: () => void;
  onStop: () => void;
  onDebug: () => void;
  onSave: () => void;
  onDownloadZip: () => void;
  onShare: () => void;
  onOpenSettings: () => void;
  onToggleSidebar: () => void;
  onTogglePreview: () => void;
  onToggleBottom: () => void;
  onToggleFullscreen: () => void;
  authSession: AuthSessionState;
  overallSyncStatus: FileSyncStatus;
  onGoogleSignIn: () => void;
  onGoogleSwitchAccount: (sub: string) => void;
  onGoogleAddAccount: () => void;
  onOpenCloudPanel: () => void;
  onSyncNow: () => void;
  onGoogleSignOut: (revoke: boolean) => void;
}

export function TopBar({
  project,
  projects,
  language,
  runtimeStatus,
  saveState,
  showSidebar,
  showPreview,
  showBottom,
  isFullscreen,
  compact = false,
  onSelectProject,
  onDeleteProject,
  onNewProject,
  onChangeLanguage,
  onRun,
  onStop,
  onDebug,
  onSave,
  onDownloadZip,
  onShare,
  onOpenSettings,
  onToggleSidebar,
  onTogglePreview,
  onToggleBottom,
  onToggleFullscreen,
  authSession,
  overallSyncStatus,
  onGoogleSignIn,
  onGoogleSwitchAccount,
  onGoogleAddAccount,
  onOpenCloudPanel,
  onSyncNow,
  onGoogleSignOut,
}: TopBarProps): React.ReactElement {
  const [projMenuOpen, setProjMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const projRef = useRef<HTMLDivElement>(null);
  const langRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (ev: MouseEvent) => {
      if (projRef.current && !projRef.current.contains(ev.target as Node)) setProjMenuOpen(false);
      if (langRef.current && !langRef.current.contains(ev.target as Node)) setLangMenuOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const currentLang = LANGUAGES.find((l) => l.id === language) || LANGUAGES[0];
  const isBusy = runtimeStatus.state === 'running' || runtimeStatus.state === 'loading';

  const tierIcon = (tier: 'browser' | 'wasm' | 'cloud') => {
    if (tier === 'browser') return <Globe className="w-3 h-3 text-emerald-400" />;
    if (tier === 'wasm') return <Cpu className="w-3 h-3 text-cyan-400" />;
    return <Cloud className="w-3 h-3 text-purple-400" />;
  };

  return (
    <header
      className="h-13 shrink-0 flex items-center justify-between gap-2 px-3 border-b select-none z-40 tx-glass"
      style={{
        backgroundColor: 'var(--tx-bg-chrome)',
        borderColor: 'var(--tx-border)',
      }}
      role="banner"
    >
      <div className="flex items-center gap-2 min-w-0">
        <TrizhaxLogo compact={compact} />

        <button
          type="button"
          onClick={onNewProject}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all hover:brightness-110 active:scale-[0.98] whitespace-nowrap cursor-pointer"
          style={{
            backgroundColor: 'var(--tx-bg-elevated)',
            borderColor: 'var(--tx-border-strong)',
            color: 'var(--tx-text)',
          }}
          title="Create new project or import ZIP"
        >
          <FolderPlus className="w-3.5 h-3.5 text-cyan-400" />
          {!compact && <span>New Project</span>}
        </button>

        {!compact && (
          <div className="relative" ref={projRef}>
            <button
              type="button"
              onClick={() => setProjMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-white/5 max-w-[160px] cursor-pointer"
              style={{ color: 'var(--tx-text-muted)' }}
              aria-haspopup="listbox"
              aria-expanded={projMenuOpen}
              title="Switch local project"
            >
              <span className="truncate">{project.name}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </button>

            {projMenuOpen && (
              <div
                className="absolute left-0 mt-1.5 w-64 rounded-xl border p-1.5 shadow-2xl z-50 tx-animate-in"
                style={{
                  backgroundColor: 'var(--tx-bg-elevated)',
                  borderColor: 'var(--tx-border-strong)',
                }}
              >
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Local Projects ({projects.length}) · No Sign-In
                </div>
                <div className="max-h-60 overflow-y-auto space-y-0.5">
                  {projects.map((p) => (
                    <div
                      key={p.id}
                      className={`w-full rounded-lg text-xs flex items-center justify-between gap-1 transition-colors ${
                        p.id === project.id
                          ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                          : 'text-slate-200 hover:bg-white/5 border border-transparent'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onSelectProject(p.id);
                          setProjMenuOpen(false);
                        }}
                        className="flex-1 min-w-0 text-left px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer"
                      >
                        <span className="truncate font-medium">{p.name}</span>
                        <span className="text-[10px] text-slate-400 uppercase shrink-0">{p.storageBackend}</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setProjMenuOpen(false);
                          onDeleteProject(p.id);
                        }}
                        className="p-1.5 mr-1 rounded text-slate-400 hover:text-rose-400 hover:bg-white/5 shrink-0 cursor-pointer"
                        title={`Delete "${p.name}"`}
                        aria-label={`Delete project ${p.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <div className="relative" ref={langRef}>
          <button
            type="button"
            onClick={() => setLangMenuOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:border-cyan-400/50 cursor-pointer"
            style={{
              backgroundColor: 'var(--tx-bg-panel)',
              borderColor: 'var(--tx-border)',
              color: 'var(--tx-text)',
            }}
            aria-haspopup="listbox"
            aria-expanded={langMenuOpen}
            title={`Runtime: ${currentLang.runtimeName}`}
          >
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: currentLang.badgeColor }}
            />
            <span className="hidden sm:inline">{currentLang.label}</span>
            <span className="sm:hidden">{currentLang.shortLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 opacity-70" />
          </button>

          {langMenuOpen && (
            <div
              className="absolute left-1/2 -translate-x-1/2 sm:left-0 sm:translate-x-0 mt-1.5 w-80 max-w-[92vw] rounded-xl border p-1.5 shadow-2xl z-50 tx-animate-in"
              style={{
                backgroundColor: 'var(--tx-bg-elevated)',
                borderColor: 'var(--tx-border-strong)',
              }}
            >
              <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex justify-between">
                <span>Select Language Runtime</span>
                <span>Tier</span>
              </div>
              <div className="max-h-80 overflow-y-auto space-y-0.5">
                {LANGUAGES.map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(lang.id);
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      lang.id === language
                        ? 'bg-blue-500/25 text-white border border-cyan-400/35'
                        : 'text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: lang.badgeColor }} />
                      <div className="min-w-0">
                        <div className="font-medium truncate">{lang.label}</div>
                        <div className="text-[10px] text-slate-400 truncate">{lang.runtimeName}</div>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/30 border border-white/10 text-[10px] shrink-0 text-slate-300">
                      {tierIcon(lang.tier)}
                      {getTierLabel(lang.tier)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {isBusy ? (
          <button
            type="button"
            onClick={onStop}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all active:scale-95 cursor-pointer tx-neon-btn-stop"
            title="Stop execution (Shift+F5)"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Stop</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onRun}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white transition-all active:scale-95 cursor-pointer tx-neon-btn-run"
            title="Run active file / project (Ctrl+Enter / F5)"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Run</span>
          </button>
        )}

        <button
          type="button"
          onClick={onDebug}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white transition-all active:scale-95 cursor-pointer tx-neon-btn-debug"
          title="Open Debug Console & run diagnostics"
        >
          <Bug className="w-3.5 h-3.5" />
          <span className={compact ? 'hidden' : 'hidden md:inline'}>Debug</span>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onSave}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-white/5 cursor-pointer"
          style={{
            borderColor: 'var(--tx-border)',
            color: saveState.status === 'error' ? '#fda4af' : 'var(--tx-text)',
          }}
          title={
            saveState.status === 'saved'
              ? `Saved locally (${saveState.backend.toUpperCase()})`
              : saveState.status === 'saving'
              ? 'Saving changes...'
              : saveState.status === 'error'
              ? saveState.errorMessage || 'Save error'
              : 'Unsaved changes (Ctrl+S)'
          }
        >
          {saveState.status === 'saving' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
          ) : saveState.status === 'error' ? (
            <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
          ) : saveState.status === 'saved' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <Save className="w-3.5 h-3.5 text-amber-400" />
          )}
          <span className="hidden xl:inline">
            {saveState.status === 'saving' ? 'Saving...' : saveState.status === 'unsaved' ? 'Save*' : 'Saved'}
          </span>
        </button>

        <button
          type="button"
          onClick={onDownloadZip}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-white/5 cursor-pointer"
          style={{ borderColor: 'var(--tx-border)', color: 'var(--tx-text)' }}
          title="Download entire project as ZIP"
        >
          <Download className="w-3.5 h-3.5 text-cyan-300" />
          <span className="hidden xl:inline">Download</span>
        </button>

        <button
          type="button"
          onClick={onShare}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors hover:bg-white/5 cursor-pointer"
          style={{ borderColor: 'var(--tx-border)', color: 'var(--tx-text)' }}
          title="Share project link (no account required)"
        >
          <Share2 className="w-3.5 h-3.5 text-purple-300" />
          <span className="hidden xl:inline">Share</span>
        </button>

        <div className="hidden md:flex items-center gap-0.5 pl-1 ml-1 border-l" style={{ borderColor: 'var(--tx-border)' }}>
          <button
            type="button"
            onClick={onToggleSidebar}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              showSidebar ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-400 hover:bg-white/5'
            }`}
            title="Toggle left sidebar"
            aria-label="Toggle left sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleBottom}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              showBottom ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-400 hover:bg-white/5'
            }`}
            title="Toggle bottom panel"
            aria-label="Toggle bottom panel"
          >
            <PanelBottom className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onTogglePreview}
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              showPreview ? 'text-cyan-300 bg-cyan-500/15' : 'text-slate-400 hover:bg-white/5'
            }`}
            title="Toggle Live Preview panel"
            aria-label="Toggle Live Preview panel"
          >
            <PanelRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="p-1.5 rounded-md text-slate-300 hover:bg-white/5 transition-colors cursor-pointer"
            title="Settings"
            aria-label="Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="p-1.5 rounded-md text-slate-300 hover:bg-white/5 transition-colors cursor-pointer"
            title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen mode'}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen mode'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="pl-1 ml-0.5 border-l shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
          <GoogleAccountControl
            session={authSession}
            overallSyncStatus={overallSyncStatus}
            compact={compact}
            onSignInClick={onGoogleSignIn}
            onSwitchAccount={onGoogleSwitchAccount}
            onAddAccount={onGoogleAddAccount}
            onOpenCloudPanel={onOpenCloudPanel}
            onSyncNow={onSyncNow}
            onSignOut={onGoogleSignOut}
          />
        </div>
      </div>
    </header>
  );
}
