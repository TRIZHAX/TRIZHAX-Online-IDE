import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface PromptDialogState {
  mode: 'prompt' | 'confirm';
  title: string;
  label?: string;
  message?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  onConfirm: (value: string) => void;
}

export function ConfirmDialog({
  dialog,
  onClose,
}: {
  dialog: PromptDialogState | null;
  onClose: () => void;
}): React.ReactElement | null {
  const [value, setValue] = useState(dialog?.defaultValue || '');

  useEffect(() => {
    setValue(dialog?.defaultValue || '');
  }, [dialog]);

  if (!dialog) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    dialog.onConfirm(value);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={dialog.title}
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-sm rounded-2xl border p-5 space-y-4 shadow-2xl tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">{dialog.title}</h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {dialog.message && <p className="text-xs text-slate-300 leading-relaxed">{dialog.message}</p>}

        {dialog.mode === 'prompt' && (
          <label className="block space-y-1.5">
            {dialog.label && <span className="text-xs text-slate-400">{dialog.label}</span>}
            <input
              autoFocus
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={dialog.placeholder}
              className="w-full px-3 py-2 rounded-lg bg-black/45 border border-slate-700 text-sm text-white placeholder-slate-500 outline-none focus:border-cyan-400"
            />
          </label>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-xs text-slate-300 hover:bg-white/5 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer ${
              dialog.mode === 'confirm' && dialog.confirmLabel === 'Delete'
                ? 'tx-neon-btn-stop'
                : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            {dialog.confirmLabel || (dialog.mode === 'prompt' ? 'Confirm' : 'OK')}
          </button>
        </div>
      </form>
    </div>
  );
}
