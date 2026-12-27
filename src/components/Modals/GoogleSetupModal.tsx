import React from 'react';
import { X, ShieldCheck, Terminal, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { AuthConfigStatus } from '../../types/sync';

interface GoogleSetupModalProps {
  open: boolean;
  config: AuthConfigStatus | null;
  onClose: () => void;
  onRetryCheck: () => void;
}

export function GoogleSetupModal({
  open,
  config,
  onClose,
  onRetryCheck,
}: GoogleSetupModalProps): React.ReactElement | null {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Google OAuth Setup Required"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-cyan-400" />
            Google OAuth Setup Required
          </h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          TRIZHAX IDE never simulates Google Sign-In or stores secrets/refresh tokens in the browser. To connect your real Google Drive account, configure and start the included OAuth 2.0 + PKCE backend (<code className="text-cyan-300">server/auth-server.mjs</code>).
        </p>

        <div
          className={`p-3 rounded-xl border text-xs space-y-1.5 ${
            config?.configured
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-100'
              : 'border-amber-500/40 bg-amber-500/10 text-amber-100'
          }`}
        >
          <div className="font-semibold flex items-center gap-1.5">
            {config?.configured ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-400" />
            )}
            {!config?.reachable
              ? 'Auth Server Not Reachable'
              : config.configured
              ? 'OAuth Ready!'
              : 'OAuth Credentials Not Configured'}
          </div>
          {config?.error && <p className="text-[11px] opacity-90">{config.error}</p>}
          {config?.missingVars && config.missingVars.length > 0 && config.reachable && (
            <p className="text-[11px] font-mono">Missing: {config.missingVars.join(', ')}</p>
          )}
        </div>

        <div className="p-3 rounded-xl border bg-black/45 space-y-2 text-[11px]" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center gap-1.5 text-slate-400 font-semibold">
            <Terminal className="w-3.5 h-3.5 text-cyan-400" />
            Quick Setup Steps (see docs/GOOGLE_DRIVE_SETUP.md)
          </div>
          <ol className="list-decimal list-inside space-y-1 text-slate-300">
            <li>Enable <strong>Google Drive API</strong> in Google Cloud Console &amp; create a Web OAuth client with scope <code className="text-cyan-300">drive.file</code>.</li>
            <li>Copy <code className="text-cyan-300">.env.example</code> to <code className="text-cyan-300">.env</code> and fill in <code className="text-cyan-300">GOOGLE_CLIENT_ID</code>, <code className="text-cyan-300">GOOGLE_CLIENT_SECRET</code>, <code className="text-cyan-300">TOKEN_ENCRYPTION_KEY</code>, and <code className="text-cyan-300">SESSION_SECRET</code>.</li>
            <li>Run <code className="text-emerald-300">npm run auth-server</code> alongside <code className="text-emerald-300">npm run dev</code>.</li>
          </ol>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            Stay in Guest Mode
          </button>
          <button
            type="button"
            onClick={onRetryCheck}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer"
          >
            Re-check Server
          </button>
        </div>
      </div>
    </div>
  );
}
