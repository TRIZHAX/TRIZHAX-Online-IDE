import React, { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudOff,
  Loader2,
  LogOut,
  RefreshCw,
  UserPlus,
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Check,
} from 'lucide-react';
import { AuthSessionState, FileSyncStatus } from '../../types/sync';

function GoogleGIcon({ className = 'w-3.5 h-3.5' }: { className?: string }): React.ReactElement {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.3-2.04 3.01l3.3 2.56c1.92-1.77 3.04-4.38 3.04-7.47 0-.72-.06-1.41-.18-2.08H12Z" />
      <path fill="#4285F4" d="M12 22c2.7 0 4.97-.9 6.62-2.43l-3.3-2.56c-.9.6-2.05.96-3.32.96-2.55 0-4.72-1.72-5.49-4.04H3.1v2.64A10 10 0 0 0 12 22Z" />
      <path fill="#FBBC05" d="M6.51 13.93A6 6 0 0 1 6.2 12c0-.67.11-1.32.31-1.93V7.43H3.1A10 10 0 0 0 2 12c0 1.61.39 3.14 1.1 4.57l3.41-2.64Z" />
      <path fill="#34A853" d="M12 6.03c1.47 0 2.79.5 3.83 1.5l2.87-2.87C16.96 3.04 14.7 2 12 2A10 10 0 0 0 3.1 7.43l3.41 2.64C7.28 7.75 9.45 6.03 12 6.03Z" />
    </svg>
  );
}

interface GoogleAccountControlProps {
  session: AuthSessionState;
  overallSyncStatus: FileSyncStatus;
  compact?: boolean;
  onSignInClick: () => void;
  onSwitchAccount: (sub: string) => void;
  onAddAccount: () => void;
  onOpenCloudPanel: () => void;
  onSyncNow: () => void;
  onSignOut: (revoke: boolean) => void;
}

export function GoogleAccountControl({
  session,
  overallSyncStatus,
  compact = false,
  onSignInClick,
  onSwitchAccount,
  onAddAccount,
  onOpenCloudPanel,
  onSyncNow,
  onSignOut,
}: GoogleAccountControlProps): React.ReactElement {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (ev: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(ev.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const syncDot = () => {
    if (overallSyncStatus === 'syncing') return <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />;
    if (overallSyncStatus === 'synced') return <CheckCircle2 className="w-3 h-3 text-emerald-400" />;
    if (overallSyncStatus === 'conflict' || overallSyncStatus === 'failed') {
      return <AlertTriangle className="w-3 h-3 text-amber-400" />;
    }
    if (overallSyncStatus === 'offline') return <CloudOff className="w-3 h-3 text-slate-400" />;
    return <Cloud className="w-3 h-3 text-cyan-300" />;
  };

  if (!session.authenticated || !session.activeAccount) {
    return (
      <button
        type="button"
        onClick={onSignInClick}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all hover:border-cyan-400/60 hover:bg-white/10 active:scale-[0.98] whitespace-nowrap cursor-pointer"
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.85)',
          borderColor: 'var(--tx-border-strong)',
          color: 'var(--tx-text)',
        }}
        title="Guest Mode active — Continue with Google to enable automatic Google Drive sync"
      >
        <GoogleGIcon className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden' : 'hidden 2xl:inline'}>Continue with Google</span>
        <span className={compact ? 'hidden' : '2xl:hidden hidden sm:inline'}>Sign in</span>
      </button>
    );
  }

  const acct = session.activeAccount;

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border transition-all hover:border-cyan-400/60 cursor-pointer"
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.8)',
          borderColor: acct.status === 'revoked' ? 'rgba(244, 63, 94, 0.6)' : 'var(--tx-border-strong)',
        }}
        title={`${acct.email} (${acct.status === 'revoked' ? 'Reconnect required' : overallSyncStatus})`}
        aria-haspopup="menu"
        aria-expanded={open}
      >
        {acct.picture ? (
          <img
            src={acct.picture}
            alt={acct.name}
            referrerPolicy="no-referrer"
            className="w-6 h-6 rounded-full object-cover border border-cyan-400/40"
          />
        ) : (
          <span className="w-6 h-6 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 text-white text-[10px] font-bold flex items-center justify-center">
            {acct.email[0]?.toUpperCase() || 'G'}
          </span>
        )}
        {syncDot()}
      </button>

      {open && (
        <div
          className="absolute right-0 mt-1.5 w-72 max-w-[92vw] rounded-2xl border p-2 shadow-2xl z-50 tx-animate-in space-y-2"
          style={{
            backgroundColor: 'var(--tx-bg-elevated)',
            borderColor: 'var(--tx-border-strong)',
          }}
          role="menu"
        >
          <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/30 border border-white/10">
            {acct.picture ? (
              <img src={acct.picture} alt={acct.name} referrerPolicy="no-referrer" className="w-9 h-9 rounded-full object-cover shrink-0" />
            ) : (
              <div className="w-9 h-9 rounded-full bg-gradient-to-br from-cyan-500 to-purple-600 text-white font-bold flex items-center justify-center shrink-0">
                {acct.email[0]?.toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-white truncate">{acct.name}</div>
              <div className="text-[11px] text-slate-400 truncate">{acct.email}</div>
              <div className="text-[10px] mt-0.5 flex items-center gap-1">
                {acct.status === 'revoked' ? (
                  <span className="text-rose-300 font-semibold">Access revoked — reconnect</span>
                ) : (
                  <span className="text-emerald-300 inline-flex items-center gap-1">
                    {syncDot()} Drive sync: {overallSyncStatus}
                  </span>
                )}
              </div>
            </div>
          </div>

          {acct.status === 'revoked' && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSignInClick();
              }}
              className="w-full py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold hover:bg-amber-500/30 cursor-pointer"
            >
              Reconnect Google Drive
            </button>
          )}

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSyncNow();
                setOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-100 hover:bg-white/5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400" />
              Sync Now with Google Drive
            </button>
            <button
              type="button"
              onClick={() => {
                onOpenCloudPanel();
                setOpen(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-100 hover:bg-white/5 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5 text-purple-400" />
              Open Cloud Storage Panel
            </button>
            <a
              href="https://drive.google.com/drive/my-drive"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-100 hover:bg-white/5"
              onClick={() => setOpen(false)}
            >
              <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
              Open Google Drive
            </a>
          </div>

          {session.accounts.length > 1 && (
            <div className="pt-1.5 border-t" style={{ borderColor: 'var(--tx-border)' }}>
              <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Switch Google Account
              </div>
              <div className="space-y-0.5">
                {session.accounts.map((item) => (
                  <button
                    key={item.sub}
                    type="button"
                    onClick={() => {
                      if (item.sub !== acct.sub) onSwitchAccount(item.sub);
                      setOpen(false);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-white/5 cursor-pointer"
                  >
                    <span className="truncate">{item.email}</span>
                    {item.sub === acct.sub && <Check className="w-3.5 h-3.5 text-cyan-400 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="pt-1.5 border-t space-y-0.5" style={{ borderColor: 'var(--tx-border)' }}>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddAccount();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/5 cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5 text-sky-400" />
              Add Another Google Account
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onSignOut(false);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs text-rose-300 hover:bg-rose-500/10 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out (Keep Local Files)
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
