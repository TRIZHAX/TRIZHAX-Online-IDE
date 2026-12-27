import React, { useState } from 'react';
import { X, Pipette, Copy, Check, CornerDownLeft } from 'lucide-react';

interface ColorPickerModalProps {
  open: boolean;
  onClose: () => void;
  onInsertColor: (value: string) => void;
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16) || 0;
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function rgbToHsl(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

const PRESETS = ['#00e5ff', '#00ffcc', '#2f7cf6', '#8b5cf6', '#c084fc', '#22c55e', '#f43f5e', '#fbbf24'];

export function ColorPickerModal({
  open,
  onClose,
  onInsertColor,
}: ColorPickerModalProps): React.ReactElement | null {
  const [hex, setHex] = useState('#00e5ff');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const { r, g, b } = hexToRgb(hex);
  const rgbStr = `rgb(${r}, ${g}, ${b})`;
  const hslStr = rgbToHsl(r, g, b);

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1400);
    } catch {
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Color Picker Extension"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl border p-5 space-y-4 shadow-2xl tx-animate-in"
        style={{ backgroundColor: 'var(--tx-bg-elevated)', borderColor: 'var(--tx-border-strong)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Pipette className="w-4 h-4 text-pink-400" />
            Color Picker Add-on
          </h2>
          <button type="button" onClick={onClose} className="p-1 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <input
            type="color"
            value={hex}
            onChange={(e) => setHex(e.target.value)}
            className="w-16 h-16 rounded-xl cursor-pointer border-0 bg-transparent"
            aria-label="Pick color"
          />
          <div className="flex-1 h-16 rounded-xl border border-white/15 shadow-inner" style={{ backgroundColor: hex }} />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setHex(p)}
              title={p}
              className={`w-7 h-7 rounded-lg border cursor-pointer ${
                hex.toLowerCase() === p ? 'border-white scale-110' : 'border-white/15'
              }`}
              style={{ backgroundColor: p }}
            />
          ))}
        </div>

        <div className="space-y-2">
          {[
            { key: 'hex', label: 'HEX', value: hex },
            { key: 'rgb', label: 'RGB', value: rgbStr },
            { key: 'hsl', label: 'HSL', value: hslStr },
          ].map((row) => (
            <div
              key={row.key}
              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700/70"
            >
              <span className="text-[10px] font-bold text-slate-400 w-8">{row.label}</span>
              <code className="flex-1 font-mono text-xs text-slate-100">{row.value}</code>
              <button
                type="button"
                onClick={() => copy(row.key, row.value)}
                className="p-1 text-slate-400 hover:text-cyan-300 cursor-pointer"
                title="Copy"
              >
                {copiedKey === row.key ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  onInsertColor(row.value);
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-200 text-[10px] font-semibold hover:bg-cyan-500/30 cursor-pointer"
                title="Insert at cursor"
              >
                <CornerDownLeft className="w-3 h-3" /> Insert
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
