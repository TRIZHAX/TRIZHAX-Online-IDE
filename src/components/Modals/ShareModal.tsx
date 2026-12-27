import React, { useEffect, useState } from 'react';
import { X, Copy, Check, Download, Link2, AlertTriangle } from 'lucide-react';
import { LanguageId, ProjectFile } from '../../types/ide';
import { createShareUrl } from '../../services/shareService';
import { formatBytes } from '../../storage/storageManager';

interface ShareModalProps {
  open: boolean;
  projectName: string;
  language: LanguageId;
  activeTab: string | null;
  files: ProjectFile[];
  onClose: () => void;
  onDownloadZip: () => void;
}

export function ShareModal({
  open,
  projectName,
  language,
  activeTab,
  files,
  onClose,
  onDownloadZip,
}: ShareModalProps): React.ReactElement | null {
  const [url, setUrl] = useState('');
  const [sizeBytes, setSizeBytes] = useState(0);
  const [tooLarge, setTooLarge] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    createShareUrl(projectName, language, activeTab, files).then((res) => {
      setUrl(res.url);
      setSizeBytes(res.sizeBytes);
      setTooLarge(res.tooLarge);
    });
  }, [activeTab, files, language, open, projectName]);

  if (!open) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Share project"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-5 space-y-4 shadow-2xl tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Link2 className="w-4 h-4 text-purple-400" />
            Share Project (Zero Account)
          </h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">
          TRIZHAX encodes your project right inside a compressed URL hash — nothing is uploaded to a server and no sign-in is required.
        </p>

        {tooLarge && (
          <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              This project link is large ({formatBytes(sizeBytes)}). Some browsers or chat apps truncate very long URLs — ZIP export is recommended instead.
            </span>
          </div>
        )}

        <div className="flex gap-2">
          <input
            readOnly
            value={url}
            className="flex-1 px-3 py-2 rounded-lg bg-black/45 border border-slate-700 font-mono text-[11px] text-cyan-200 outline-none"
          />
          <button
            type="button"
            onClick={copy}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white cursor-pointer shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>

        <div className="flex items-center justify-between pt-1">
          <span className="text-[11px] text-slate-500">Link size: {formatBytes(sizeBytes)}</span>
          <button
            type="button"
            onClick={onDownloadZip}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-400/35 text-xs text-cyan-300 hover:bg-cyan-500/10 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download ZIP Backup
          </button>
        </div>
      </div>
    </div>
  );
}
