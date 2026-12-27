import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';

export interface DebugEntry {
  id: string;
  kind: 'input' | 'result' | 'error' | 'info';
  text: string;
}

interface DebugConsolePaneProps {
  entries: DebugEntry[];
  sessionLabel: string;
  onEvaluate: (expression: string) => void;
}

export function DebugConsolePane({
  entries,
  sessionLabel,
  onEvaluate,
}: DebugConsolePaneProps): React.ReactElement {
  const [expr, setExpr] = useState('');
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [entries.length]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expr.trim()) return;
    onEvaluate(expr.trim());
    setExpr('');
  };

  return (
    <div className="w-full h-full flex flex-col bg-[#070b15] overflow-hidden">
      <div className="flex-1 overflow-y-auto p-3 font-mono text-[11.5px] space-y-1">
        {entries.length === 0 ? (
          <div className="text-slate-500">
            Debug Console ready ({sessionLabel}). Evaluate live JavaScript expressions or active Python expressions below.
          </div>
        ) : (
          entries.map((entry) => (
            <div
              key={entry.id}
              className={
                entry.kind === 'input'
                  ? 'text-cyan-300'
                  : entry.kind === 'error'
                  ? 'text-rose-300'
                  : entry.kind === 'info'
                  ? 'text-purple-300'
                  : 'text-emerald-200'
              }
            >
              {entry.kind === 'input' ? `> ${entry.text}` : entry.text}
            </div>
          ))
        )}
        <div ref={endRef} />
      </div>
      <form
        onSubmit={submit}
        className="shrink-0 flex items-center gap-2 px-3 py-1.5 border-t border-slate-800 bg-black/40"
      >
        <span className="font-mono text-xs text-cyan-400">&gt;</span>
        <input
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          placeholder={`Evaluate expression (${sessionLabel})...`}
          className="flex-1 bg-transparent font-mono text-xs text-slate-100 placeholder-slate-500 outline-none"
        />
        <button
          type="submit"
          className="p-1 rounded text-cyan-300 hover:bg-cyan-500/20 cursor-pointer"
          aria-label="Evaluate expression"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
}
