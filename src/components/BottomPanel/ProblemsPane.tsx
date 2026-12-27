import React, { useState } from 'react';
import { AlertCircle, AlertTriangle, Info, CheckCircle2 } from 'lucide-react';
import { ProblemDiagnostic } from '../../types/ide';

interface ProblemsPaneProps {
  problems: ProblemDiagnostic[];
  onJump: (filePath: string, line: number, column: number) => void;
}

export function ProblemsPane({ problems, onJump }: ProblemsPaneProps): React.ReactElement {
  const [filter, setFilter] = useState<'all' | 'error' | 'warning' | 'info'>('all');
  const shown = filter === 'all' ? problems : problems.filter((p) => p.severity === filter);

  const errCount = problems.filter((p) => p.severity === 'error').length;
  const warnCount = problems.filter((p) => p.severity === 'warning').length;
  const infoCount = problems.filter((p) => p.severity === 'info').length;

  return (
    <div className="w-full h-full flex flex-col overflow-hidden bg-[#070b15]">
      <div className="px-3 py-1.5 border-b border-slate-800/80 flex items-center gap-2 text-[11px] shrink-0">
        {[
          { id: 'all' as const, label: `All (${problems.length})` },
          { id: 'error' as const, label: `Errors (${errCount})` },
          { id: 'warning' as const, label: `Warnings (${warnCount})` },
          { id: 'info' as const, label: `Info (${infoCount})` },
        ].map((btn) => (
          <button
            key={btn.id}
            type="button"
            onClick={() => setFilter(btn.id)}
            className={`px-2 py-0.5 rounded cursor-pointer ${
              filter === btn.id ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            {btn.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1">
        {shown.length === 0 ? (
          <div className="flex items-center justify-center gap-2 text-xs text-emerald-300/80 py-8">
            <CheckCircle2 className="w-4 h-4" />
            No problems detected.
          </div>
        ) : (
          shown.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onJump(p.filePath, p.line, p.column)}
              className="w-full text-left flex items-start gap-2 px-2.5 py-1.5 rounded-lg hover:bg-white/5 text-xs cursor-pointer"
            >
              {p.severity === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
              ) : p.severity === 'warning' ? (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-3.5 h-3.5 text-sky-400 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0 flex-1">
                <div className="text-slate-200">{p.message}</div>
                <div className="text-[10.5px] font-mono text-slate-500">
                  {p.filePath}:{p.line}:{p.column} · {p.source}
                </div>
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
