import React, { useEffect, useState } from 'react';
import {
  Cloud,
  Copy,
  Check,
  ExternalLink,
  Monitor,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  AlertTriangle,
} from 'lucide-react';
import { CloudHealthInfo, CloudSessionInfo } from '../../types/ide';

interface DesktopGuiPanelProps {
  frameworkLabel: string;
  entryFile: string;
  cloudRunnerUrl: string;
  cloudHealth: CloudHealthInfo | null;
  cloudSession: CloudSessionInfo | null;
  onConfigureUrl: () => void;
  onRunInCloud: () => void;
  onProbeCloud: () => void;
}

const DOCKER_CMD = 'cd cloud-runner && docker compose up --build';

export function DesktopGuiPanel({
  frameworkLabel,
  entryFile,
  cloudRunnerUrl,
  cloudHealth,
  cloudSession,
  onConfigureUrl,
  onRunInCloud,
  onProbeCloud,
}: DesktopGuiPanelProps): React.ReactElement {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (cloudRunnerUrl && !cloudHealth) {
      onProbeCloud();
    }
  }, [cloudHealth, cloudRunnerUrl, onProbeCloud]);

  const copyCmd = async () => {
    try {
      await navigator.clipboard.writeText(DOCKER_CMD);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
    }
  };

  if (cloudSession?.noVncUrl && cloudSession.status === 'running') {
    return (
      <div className="w-full h-full flex flex-col bg-[#050811]">
        <div className="px-3 py-1.5 border-b flex items-center justify-between text-xs bg-emerald-500/10 border-emerald-500/30 text-emerald-200">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            Live X11 / noVNC Session · {frameworkLabel}
          </span>
          <a
            href={cloudSession.noVncUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-cyan-300 hover:underline"
          >
            Open Popout <ExternalLink className="w-3 h-3" />
          </a>
        </div>
        <iframe
          title="TRIZHAX Desktop GUI (noVNC)"
          src={cloudSession.noVncUrl}
          className="flex-1 w-full border-0 bg-black"
          allow="clipboard-read; clipboard-write"
        />
      </div>
    );
  }

  return (
    <div className="w-full h-full overflow-y-auto p-4 sm:p-5 flex flex-col justify-center items-center text-center bg-[#080d19]">
      <div className="max-w-md w-full space-y-4">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-purple-500/25 to-cyan-500/20 border border-purple-400/40 flex items-center justify-center shadow-[0_0_24px_rgba(139,92,246,0.28)]">
          <Monitor className="w-7 h-7 text-cyan-300" />
        </div>

        <div>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold bg-purple-500/20 border border-purple-400/35 text-purple-200 mb-2">
            <Cloud className="w-3 h-3" />
            Isolated Linux Desktop GUI Runtime
          </span>
          <h3 className="text-base font-bold text-white">{frameworkLabel}</h3>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            <code className="text-cyan-300">{entryFile}</code> uses native desktop window APIs that cannot run directly inside a browser sandbox. TRIZHAX IDE never fakes GUI output — connect the included isolated Linux X11 + noVNC container to run it for real.
          </p>
        </div>

        <div
          className={`p-3 rounded-xl border text-left text-xs space-y-2 ${
            cloudHealth?.reachable
              ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
              : 'border-amber-500/35 bg-amber-500/10 text-amber-100'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold flex items-center gap-1.5">
              {cloudHealth?.reachable ? (
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-amber-400" />
              )}
              {cloudHealth?.reachable ? 'Cloud Runner Connected' : 'Cloud Runner Not Connected'}
            </span>
            <button
              type="button"
              onClick={onProbeCloud}
              className="p-1 rounded hover:bg-white/10 cursor-pointer"
              title="Re-check connection"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] opacity-85">
            {cloudHealth?.reachable
              ? `Ready at ${cloudHealth.url} (Memory cap: ${cloudHealth.maxMemoryMb ?? 512}MB, Timeout: ${cloudHealth.maxTimeoutSec ?? 60}s).`
              : cloudHealth?.error || 'Start the Docker runner locally or configure your remote runner URL in Settings.'}
          </p>
        </div>

        <div className="p-3 rounded-xl border bg-black/45 text-left space-y-1.5" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center justify-between text-[10.5px] text-slate-400">
            <span className="inline-flex items-center gap-1">
              <Terminal className="w-3 h-3 text-cyan-400" />
              Start included runner (Docker)
            </span>
            <button
              type="button"
              onClick={copyCmd}
              className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-200 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <code className="block font-mono text-[11px] text-emerald-300 break-all">{DOCKER_CMD}</code>
          <div className="text-[10px] text-slate-500">
            Then set Runner URL in Settings to <code className="text-slate-300">http://localhost:8787</code>.
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          {cloudHealth?.reachable && (
            <button
              type="button"
              onClick={onRunInCloud}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white tx-neon-btn-run cursor-pointer"
            >
              Launch Desktop GUI Session
            </button>
          )}
          <button
            type="button"
            onClick={onConfigureUrl}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border text-xs font-medium text-cyan-200 hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--tx-border-strong)' }}
          >
            <Server className="w-3.5 h-3.5" />
            Configure Runner URL
          </button>
        </div>
      </div>
    </div>
  );
}
