import React, { useMemo, useRef, useState } from 'react';
import {
  ExternalLink,
  Monitor,
  RefreshCw,
  Smartphone,
  Tablet,
  X,
  Maximize2,
  ShieldCheck,
  Terminal,
  Trash2,
  Database,
  Image as ImageIcon,
} from 'lucide-react';
import {
  CloudHealthInfo,
  CloudSessionInfo,
  ConsolePreviewMessage,
  PreviewMode,
  SqlQueryResult,
  ViewportPreset,
} from '../../types/ide';
import { DesktopGuiPanel } from './DesktopGuiPanel';

interface LivePreviewPanelProps {
  mode: PreviewMode;
  previewHtml: string;
  previewNonce: number;
  previewModeLabel: string;
  markdownHtml: string;
  sqlResults: SqlQueryResult[];
  sqlTables: { name: string; columns: string[] }[];
  plotImageUrl: string | null;
  consoleMessages: ConsolePreviewMessage[];
  desktopGuiFramework: string | null;
  activeEntryFile: string;
  cloudRunnerUrl: string;
  cloudHealth: CloudHealthInfo | null;
  cloudSession: CloudSessionInfo | null;
  onRefresh: () => void;
  onClearConsole: () => void;
  onClose?: () => void;
  onConfigureCloud: () => void;
  onRunInCloud: () => void;
  onProbeCloud: () => void;
  onSelectMode: (mode: PreviewMode) => void;
}

export function LivePreviewPanel({
  mode,
  previewHtml,
  previewNonce,
  previewModeLabel,
  markdownHtml,
  sqlResults,
  sqlTables,
  plotImageUrl,
  consoleMessages,
  desktopGuiFramework,
  activeEntryFile,
  cloudRunnerUrl,
  cloudHealth,
  cloudSession,
  onRefresh,
  onClearConsole,
  onClose,
  onConfigureCloud,
  onRunInCloud,
  onProbeCloud,
  onSelectMode,
}: LivePreviewPanelProps): React.ReactElement {
  const [viewport, setViewport] = useState<ViewportPreset>('full');
  const [showConsole, setShowConsole] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const openInNewWindow = () => {
    const content =
      mode === 'markdown'
        ? `<!doctype html><html><head><meta charset="utf-8"><title>Markdown Preview</title><style>body{background:#0b1020;color:#e6eefc;font-family:system-ui;max-width:820px;margin:40px auto;padding:0 20px;line-height:1.65;}pre,code{background:#151e34;border-radius:6px;}pre{padding:12px;overflow:auto;}code{padding:2px 6px;}a{color:#00e5ff;}</style></head><body>${markdownHtml}</body></html>`
        : previewHtml;
    const blob = new Blob([content], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  const viewportWidth = useMemo(() => {
    switch (viewport) {
      case 'mobile':
        return '375px';
      case 'tablet':
        return '768px';
      case 'desktop':
        return '1024px';
      default:
        return '100%';
    }
  }, [viewport]);

  const errorCount = consoleMessages.filter((m) => m.level === 'error').length;

  return (
    <div
      className="h-full flex flex-col overflow-hidden min-w-0"
      style={{ backgroundColor: 'var(--tx-bg-panel)' }}
    >
      <div
        className="h-9 shrink-0 flex items-center justify-between gap-1.5 px-2.5 border-b select-none overflow-hidden"
        style={{
          backgroundColor: 'var(--tx-bg-chrome)',
          borderColor: 'var(--tx-border)',
        }}
      >
        <div className="flex items-center gap-1.5 min-w-0 overflow-hidden">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
            <span className="truncate">Live Preview</span>
          </span>
          <span className="hidden xl:inline-block px-1.5 py-0.5 rounded text-[9.5px] font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-400/25 truncate max-w-[130px]">
            {previewModeLabel}
          </span>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {plotImageUrl && mode !== 'plot' && (
            <button
              type="button"
              onClick={() => onSelectMode('plot')}
              className="px-1.5 py-1 rounded text-[10px] bg-purple-500/20 text-purple-200 hover:bg-purple-500/30 cursor-pointer flex items-center gap-1"
              title="View matplotlib plot"
            >
              <ImageIcon className="w-3 h-3" />
              <span className="hidden sm:inline">Plot</span>
            </button>
          )}
          {sqlResults.length > 0 && mode !== 'sql' && (
            <button
              type="button"
              onClick={() => onSelectMode('sql')}
              className="px-1.5 py-1 rounded text-[10px] bg-teal-500/20 text-teal-200 hover:bg-teal-500/30 cursor-pointer flex items-center gap-1"
              title="View SQL results"
            >
              <Database className="w-3 h-3" />
              <span className="hidden sm:inline">SQL</span>
            </button>
          )}

          {mode === 'web' && (
            <div className="hidden lg:flex items-center gap-0.5 mr-1 pr-1 border-r" style={{ borderColor: 'var(--tx-border)' }}>
              {[
                { id: 'full' as const, icon: <Maximize2 className="w-3.5 h-3.5" />, label: 'Fill panel' },
                { id: 'desktop' as const, icon: <Monitor className="w-3.5 h-3.5" />, label: 'Desktop (1024px)' },
                { id: 'tablet' as const, icon: <Tablet className="w-3.5 h-3.5" />, label: 'Tablet (768px)' },
                { id: 'mobile' as const, icon: <Smartphone className="w-3.5 h-3.5" />, label: 'Mobile (375px)' },
              ].map((vp) => (
                <button
                  key={vp.id}
                  type="button"
                  onClick={() => setViewport(vp.id)}
                  title={vp.label}
                  className={`p-1 rounded cursor-pointer ${
                    viewport === vp.id ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {vp.icon}
                </button>
              ))}
            </div>
          )}

          {mode === 'web' && (
            <button
              type="button"
              onClick={() => setShowConsole((v) => !v)}
              title="Toggle preview console"
              className={`relative p-1.5 rounded cursor-pointer ${
                showConsole ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              {errorCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-3.5 px-0.5 rounded-full bg-rose-500 text-white text-[8px] font-bold flex items-center justify-center">
                  {errorCount}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={onRefresh}
            title="Refresh preview"
            className="p-1.5 rounded text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>

          {(mode === 'web' || mode === 'markdown') && (
            <button
              type="button"
              onClick={openInNewWindow}
              title="Open preview in new window"
              className="p-1.5 rounded text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          )}

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              title="Close preview"
              className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col overflow-hidden relative bg-[#060913]">
        {mode === 'desktop-gui' ? (
          <DesktopGuiPanel
            frameworkLabel={desktopGuiFramework || 'Desktop GUI Application'}
            entryFile={activeEntryFile}
            cloudRunnerUrl={cloudRunnerUrl}
            cloudHealth={cloudHealth}
            cloudSession={cloudSession}
            onConfigureUrl={onConfigureCloud}
            onRunInCloud={onRunInCloud}
            onProbeCloud={onProbeCloud}
          />
        ) : mode === 'markdown' ? (
          <div className="flex-1 overflow-y-auto p-5 sm:p-6 bg-[#0b1020] text-slate-200 text-sm leading-relaxed">
            <article
              className="max-w-3xl mx-auto space-y-3 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-white [&_h1]:border-b [&_h1]:border-slate-700/60 [&_h1]:pb-2 [&_h2]:text-lg [&_h2]:font-semibold [&_h2]:text-cyan-300 [&_h2]:pt-2 [&_code]:bg-slate-800/80 [&_code]:text-cyan-200 [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:rounded [&_code]:text-xs [&_pre]:bg-slate-950 [&_pre]:p-3 [&_pre]:rounded-xl [&_pre]:overflow-x-auto [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-cyan-400 [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-cyan-400 [&_blockquote]:pl-3 [&_blockquote]:text-slate-400"
              dangerouslySetInnerHTML={{ __html: markdownHtml }}
            />
          </div>
        ) : mode === 'sql' ? (
          <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-4 bg-[#080d19]">
            {sqlTables.length > 0 && (
              <div className="p-3 rounded-xl border bg-slate-900/50 space-y-2" style={{ borderColor: 'var(--tx-border)' }}>
                <div className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                  SQLite Schema ({sqlTables.length} table{sqlTables.length === 1 ? '' : 's'})
                </div>
                <div className="flex flex-wrap gap-2">
                  {sqlTables.map((t) => (
                    <div key={t.name} className="px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700/70 text-[11px]">
                      <div className="font-mono font-bold text-white">{t.name}</div>
                      <div className="text-[10px] text-slate-400">{t.columns.join(', ')}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {sqlResults.length === 0 ? (
              <div className="text-center text-xs text-slate-400 py-10">
                Statement executed successfully (no rows returned). Add a <code className="text-teal-300">SELECT</code> query and click <strong>Run</strong>.
              </div>
            ) : (
              sqlResults.map((res, idx) => (
                <div key={idx} className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--tx-border)' }}>
                  <div className="px-3 py-1.5 bg-slate-900/80 flex items-center justify-between text-[11px] text-slate-300">
                    <span className="font-semibold text-teal-300">Result Set #{idx + 1}</span>
                    <span>
                      {res.values.length} row{res.values.length === 1 ? '' : 's'} · {res.durationMs}ms
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-black/40 text-slate-300 border-b border-slate-800">
                          {res.columns.map((col) => (
                            <th key={col} className="px-3 py-2 font-mono font-semibold text-cyan-200 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {res.values.map((row, rIdx) => (
                          <tr key={rIdx} className="border-b border-slate-800/60 hover:bg-white/5">
                            {row.map((val, cIdx) => (
                              <td key={cIdx} className="px-3 py-1.5 font-mono text-slate-200 whitespace-nowrap">
                                {val === null ? <span className="text-slate-500 italic">NULL</span> : String(val)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>
        ) : mode === 'plot' && plotImageUrl ? (
          <div className="flex-1 overflow-auto p-4 flex flex-col items-center justify-center bg-[#0b1020] gap-3">
            <img
              src={plotImageUrl}
              alt="Python matplotlib output"
              className="max-w-full max-h-full rounded-xl border border-cyan-400/30 shadow-xl"
            />
            <button
              type="button"
              onClick={() => onSelectMode('web')}
              className="text-xs text-cyan-300 hover:underline cursor-pointer"
            >
              Switch back to Web Preview
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex justify-center overflow-auto bg-[#060913] p-0 sm:p-1.5">
            <div
              className={`h-full transition-all duration-200 bg-white overflow-hidden ${
                viewport === 'full' ? 'w-full rounded-none sm:rounded-lg' : 'rounded-xl border border-cyan-400/30 shadow-2xl'
              }`}
              style={{ width: viewportWidth, maxWidth: '100%' }}
            >
              <iframe
                ref={iframeRef}
                key={previewNonce}
                title="TRIZHAX Live Preview"
                srcDoc={previewHtml}
                sandbox="allow-scripts allow-forms allow-modals allow-downloads"
                referrerPolicy="no-referrer"
                className="w-full h-full border-0 bg-[#070c1a]"
              />
            </div>
          </div>
        )}

        {showConsole && mode === 'web' && (
          <div
            className="h-36 shrink-0 border-t flex flex-col bg-[#070b15]"
            style={{ borderColor: 'var(--tx-border-strong)' }}
          >
            <div className="px-2.5 py-1 flex items-center justify-between text-[10.5px] border-b border-slate-800 text-slate-300">
              <span className="font-semibold">Preview Console ({consoleMessages.length})</span>
              <button
                type="button"
                onClick={onClearConsole}
                className="inline-flex items-center gap-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <Trash2 className="w-3 h-3" /> Clear
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2 font-mono text-[11px] space-y-1">
              {consoleMessages.length === 0 ? (
                <div className="text-slate-500">No console messages yet.</div>
              ) : (
                consoleMessages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.level === 'error'
                        ? 'text-rose-300'
                        : m.level === 'warn'
                        ? 'text-amber-300'
                        : 'text-emerald-200'
                    }
                  >
                    <span className="text-slate-500 mr-2">[{m.level}]</span>
                    {m.args.join(' ')}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
