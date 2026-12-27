import React, { useEffect, useRef } from 'react';
import { OutputLogEntry } from '../../types/ide';

export function OutputPane({ logs }: { logs: OutputLogEntry[] }): React.ReactElement {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [logs.length]);

  const colorFor = (stream: OutputLogEntry['stream']) => {
    switch (stream) {
      case 'stderr':
        return 'text-rose-300';
      case 'warn':
        return 'text-amber-300';
      case 'success':
        return 'text-emerald-300';
      case 'system':
      case 'info':
        return 'text-cyan-300';
      default:
        return 'text-slate-200';
    }
  };

  return (
    <div className="w-full h-full overflow-y-auto p-3 font-mono text-[11.5px] leading-relaxed bg-[#070b15]">
      {logs.length === 0 ? (
        <div className="text-slate-500">
          No execution logs yet. Click <span className="text-emerald-400">Run</span> to execute the active file or project.
        </div>
      ) : (
        <div className="space-y-0.5">
          {logs.map((log) => (
            <div key={log.id} className="flex gap-2 whitespace-pre-wrap break-words">
              <span className="text-slate-600 shrink-0 select-none">
                {new Date(log.timestamp).toLocaleTimeString()}
              </span>
              {log.source && (
                <span className="text-purple-300/80 shrink-0">[{log.source}]</span>
              )}
              <span className={colorFor(log.stream)}>{log.text}</span>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      )}
    </div>
  );
}
