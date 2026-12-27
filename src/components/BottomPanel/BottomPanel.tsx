import React from 'react';
import {
  Terminal,
  FileOutput,
  AlertTriangle,
  Bug,
  Trash2,
  X,
  Loader2,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import {
  BottomTab,
  OutputLogEntry,
  ProblemDiagnostic,
  RuntimeStatusState,
  ThemeId,
} from '../../types/ide';
import { TerminalHandle, TerminalPane } from './TerminalPane';
import { OutputPane } from './OutputPane';
import { ProblemsPane } from './ProblemsPane';
import { DebugConsolePane, DebugEntry } from './DebugConsolePane';

interface BottomPanelProps {
  activeTab: BottomTab;
  theme: ThemeId;
  cwdLabel: string;
  logs: OutputLogEntry[];
  problems: ProblemDiagnostic[];
  debugEntries: DebugEntry[];
  debugSessionLabel: string;
  runtimeStatus: RuntimeStatusState;
  onSelectTab: (tab: BottomTab) => void;
  onClearActive: () => void;
  onClose?: () => void;
  onExecuteCommand: (command: string) => void;
  onInterrupt: () => void;
  onRegisterTerminal: (handle: TerminalHandle | null) => void;
  onJumpToProblem: (filePath: string, line: number, column: number) => void;
  onEvalDebug: (expr: string) => void;
}

export function BottomPanel({
  activeTab,
  theme,
  cwdLabel,
  logs,
  problems,
  debugEntries,
  debugSessionLabel,
  runtimeStatus,
  onSelectTab,
  onClearActive,
  onClose,
  onExecuteCommand,
  onInterrupt,
  onRegisterTerminal,
  onJumpToProblem,
  onEvalDebug,
}: BottomPanelProps): React.ReactElement {
  const tabs: { id: BottomTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'terminal', label: 'Terminal', icon: <Terminal className="w-3.5 h-3.5" /> },
    { id: 'output', label: 'Output', icon: <FileOutput className="w-3.5 h-3.5" /> },
    {
      id: 'problems',
      label: 'Problems',
      icon: <AlertTriangle className="w-3.5 h-3.5" />,
      badge: problems.length > 0 ? problems.length : undefined,
    },
    { id: 'debug', label: 'Debug Console', icon: <Bug className="w-3.5 h-3.5" /> },
  ];

  return (
    <div
      className="h-full flex flex-col overflow-hidden min-w-0"
      style={{ backgroundColor: 'var(--tx-bg-panel)' }}
    >
      <div
        className="h-8.5 shrink-0 flex items-center justify-between gap-2 px-2 border-b select-none"
        style={{
          backgroundColor: 'var(--tx-bg-chrome)',
          borderColor: 'var(--tx-border)',
        }}
      >
        <div className="flex items-center gap-0.5 overflow-x-auto h-full">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`relative h-full inline-flex items-center gap-1.5 px-2.5 text-[11.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  active ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {active && (
                  <span
                    className="absolute bottom-0 left-1 right-1 h-[2px] rounded-full"
                    style={{ background: 'linear-gradient(90deg, #00e5ff, #8b5cf6)' }}
                  />
                )}
                {tab.icon}
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="min-w-[16px] h-4 px-1 rounded-full bg-amber-500/25 text-amber-300 text-[9.5px] font-bold flex items-center justify-center">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden lg:inline-flex items-center gap-1.5 text-[10.5px] text-slate-300 max-w-[230px] truncate">
            {runtimeStatus.state === 'running' || runtimeStatus.state === 'loading' ? (
              <Loader2 className="w-3 h-3 animate-spin text-cyan-400 shrink-0" />
            ) : runtimeStatus.state === 'error' ? (
              <XCircle className="w-3 h-3 text-rose-400 shrink-0" />
            ) : runtimeStatus.state === 'idle' && runtimeStatus.exitCode === 0 ? (
              <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
            ) : null}
            <span className="truncate">{runtimeStatus.message}</span>
          </div>

          <button
            type="button"
            onClick={onClearActive}
            title="Clear active panel"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close panel"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 relative overflow-hidden">
        <div className={activeTab === 'terminal' ? 'w-full h-full' : 'hidden'}>
          <TerminalPane
            theme={theme}
            cwdLabel={cwdLabel}
            onExecuteCommand={onExecuteCommand}
            onInterrupt={onInterrupt}
            onRegisterHandle={onRegisterTerminal}
          />
        </div>
        {activeTab === 'output' && <OutputPane logs={logs} />}
        {activeTab === 'problems' && <ProblemsPane problems={problems} onJump={onJumpToProblem} />}
        {activeTab === 'debug' && (
          <DebugConsolePane
            entries={debugEntries}
            sessionLabel={debugSessionLabel}
            onEvaluate={onEvalDebug}
          />
        )}
      </div>
    </div>
  );
}
