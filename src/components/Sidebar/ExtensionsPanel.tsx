import React, { useMemo, useState } from 'react';
import {
  Search,
  Pipette,
  Trash2,
  Code2,
  Palette,
  Power,
  Plus,
  BookOpen,
  Info,
} from 'lucide-react';
import { IconThemeId, InstalledExtensionState, ThemeId } from '../../types/ide';
import { resolveExtensions } from '../../extensions/extensionManager';
import { SAMPLE_CUSTOM_EXTENSION_JSON } from '../../extensions/extensionApi';
import { ICON_THEMES, IDE_THEMES } from '../../constants/themes';

interface ExtensionsPanelProps {
  extensionStates: Map<string, InstalledExtensionState>;
  currentTheme: ThemeId;
  currentIconTheme: IconThemeId;
  onInstall: (id: string) => void;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onUninstall: (id: string) => void;
  onInstallCustomJson: (jsonText: string) => Promise<void>;
  onSelectTheme: (theme: ThemeId) => void;
  onSelectIconTheme: (iconTheme: IconThemeId) => void;
  onOpenColorPicker: () => void;
}

export function ExtensionsPanel({
  extensionStates,
  currentTheme,
  currentIconTheme,
  onInstall,
  onToggleEnabled,
  onUninstall,
  onInstallCustomJson,
  onSelectTheme,
  onSelectIconTheme,
  onOpenColorPicker,
}: ExtensionsPanelProps): React.ReactElement {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'installed'>('all');
  const [showCustom, setShowCustom] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [customJson, setCustomJson] = useState(SAMPLE_CUSTOM_EXTENSION_JSON);
  const [customError, setCustomError] = useState<string | null>(null);
  const [customSuccess, setCustomSuccess] = useState<string | null>(null);

  const extensions = useMemo(() => {
    const all = resolveExtensions(extensionStates);
    const q = query.trim().toLowerCase();
    return all.filter((e) => {
      if (filter === 'installed' && !e.installed) return false;
      if (!q) return true;
      return (
        e.manifest.name.toLowerCase().includes(q) ||
        e.manifest.description.toLowerCase().includes(q) ||
        e.manifest.category.toLowerCase().includes(q)
      );
    });
  }, [extensionStates, filter, query]);

  const handleInstallCustom = async () => {
    setCustomError(null);
    setCustomSuccess(null);
    try {
      await onInstallCustomJson(customJson);
      setCustomSuccess('Extension validated & installed locally!');
    } catch (err) {
      setCustomError((err as Error).message);
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2.5 border-b flex items-center justify-between shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Extensions & Add-ons
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenColorPicker}
            className="p-1.5 rounded-md text-pink-300 hover:bg-white/5 cursor-pointer"
            title="Open Color Picker tool"
          >
            <Pipette className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowDocs((v) => !v)}
            className="p-1.5 rounded-md text-cyan-300 hover:bg-white/5 cursor-pointer"
            title="Extension API v1.0 Docs"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-2.5 space-y-2 border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-black/35 border border-slate-700/70">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search themes, tools, linters..."
            className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
          />
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`flex-1 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
              filter === 'all' ? 'bg-blue-600/35 text-cyan-200 border border-cyan-400/30' : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            All Add-ons
          </button>
          <button
            type="button"
            onClick={() => setFilter('installed')}
            className={`flex-1 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
              filter === 'installed' ? 'bg-blue-600/35 text-cyan-200 border border-cyan-400/30' : 'text-slate-400 hover:bg-white/5'
            }`}
          >
            Installed
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-3 min-h-0">
        <div className="flex gap-2 p-2 rounded-lg bg-blue-950/40 border border-blue-400/20 text-[10.5px] text-slate-300 leading-relaxed">
          <Info className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
          <span>
            Uses the browser-safe <strong>TRIZHAX Extension API v1.0</strong>. Native VS Code Node.js extensions are not directly compatible.
          </span>
        </div>

        {showDocs && (
          <div className="p-2.5 rounded-lg bg-black/40 border border-cyan-400/30 text-[11px] space-y-1.5 text-slate-300">
            <div className="font-semibold text-cyan-300">TRIZHAX Extension API v1.0</div>
            <p className="text-[10.5px] text-slate-400">
              Manifests declare <code className="text-cyan-200">id</code>, <code className="text-cyan-200">name</code>, <code className="text-cyan-200">version</code>, <code className="text-cyan-200">category</code>, and <code className="text-cyan-200">contributes</code> (snippets, themes, iconThemes, commands). Stored locally in IndexedDB. See <code className="text-cyan-200">docs/EXTENSION_API.md</code>.
            </p>
          </div>
        )}

        <div className="p-2.5 rounded-xl border space-y-2" style={{ borderColor: 'var(--tx-border)', backgroundColor: 'rgba(10,16,30,0.6)' }}>
          <div className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-cyan-400" />
            Color Themes
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {IDE_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => onSelectTheme(t.id)}
                className={`p-1.5 rounded-lg border text-left transition-all cursor-pointer ${
                  currentTheme === t.id
                    ? 'border-cyan-400 bg-cyan-500/15'
                    : 'border-slate-800 bg-black/25 hover:border-slate-600'
                }`}
              >
                <div className="flex gap-1 mb-1">
                  {t.swatches.map((hex) => (
                    <span key={hex} className="w-3 h-3 rounded-full border border-white/10" style={{ backgroundColor: hex }} />
                  ))}
                </div>
                <div className="text-[10px] font-medium text-slate-200 truncate">
                  {t.name.replace('TRIZHAX ', '').replace(' Dark', '')}
                </div>
              </button>
            ))}
          </div>
          <div className="pt-1 flex items-center gap-1">
            {ICON_THEMES.map((it) => (
              <button
                key={it.id}
                type="button"
                onClick={() => onSelectIconTheme(it.id)}
                className={`flex-1 py-1 rounded text-[9.5px] font-medium border cursor-pointer ${
                  currentIconTheme === it.id
                    ? 'border-purple-400/60 bg-purple-500/20 text-purple-200'
                    : 'border-slate-800 text-slate-400 hover:bg-white/5'
                }`}
              >
                {it.name.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          {extensions.map(({ manifest, installed, enabled }) => (
            <div
              key={manifest.id}
              className="p-2.5 rounded-xl border transition-colors"
              style={{
                borderColor: enabled ? `${manifest.color}44` : 'var(--tx-border)',
                backgroundColor: 'rgba(13, 19, 35, 0.72)',
              }}
            >
              <div className="flex items-start gap-2.5">
                <div
                  className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 font-bold text-xs border"
                  style={{
                    color: manifest.color,
                    backgroundColor: `${manifest.color}1e`,
                    borderColor: `${manifest.color}55`,
                  }}
                >
                  {manifest.name.slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-white truncate">{manifest.name}</span>
                    <span className="text-[9.5px] text-slate-500 font-mono shrink-0">v{manifest.version}</span>
                  </div>
                  <div className="text-[10px] text-cyan-300/80">{manifest.category} · {manifest.publisher}</div>
                  <p className="text-[10.5px] text-slate-400 mt-1 leading-snug">{manifest.description}</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-1.5 mt-2">
                {manifest.id === 'trizhax.color-picker' && enabled && (
                  <button
                    type="button"
                    onClick={onOpenColorPicker}
                    className="px-2 py-1 rounded-md text-[10px] font-medium bg-pink-500/20 text-pink-200 border border-pink-500/35 cursor-pointer"
                  >
                    Open Picker
                  </button>
                )}
                {installed ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onToggleEnabled(manifest.id, !enabled)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer ${
                        enabled
                          ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700 bg-slate-800 text-slate-300'
                      }`}
                    >
                      <Power className="w-3 h-3" />
                      {enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onUninstall(manifest.id)}
                      className="p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      title="Remove extension"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInstall(manifest.id)}
                    className="px-3 py-1 rounded-md text-[10px] font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                  >
                    Install
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <button
            type="button"
            onClick={() => setShowCustom((v) => !v)}
            className="w-full py-2 rounded-lg border border-dashed text-xs font-medium text-cyan-300 flex items-center justify-center gap-1.5 hover:bg-cyan-500/10 cursor-pointer"
            style={{ borderColor: 'var(--tx-border-strong)' }}
          >
            {showCustom ? <Code2 className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            Install Custom Extension (API v1.0 JSON)
          </button>

          {showCustom && (
            <div className="mt-2 space-y-2">
              <textarea
                rows={8}
                value={customJson}
                onChange={(e) => setCustomJson(e.target.value)}
                className="w-full p-2 rounded-lg bg-black/45 border border-slate-700 font-mono text-[10px] text-slate-200 outline-none resize-y"
              />
              {customError && <div className="text-[11px] text-rose-400">{customError}</div>}
              {customSuccess && <div className="text-[11px] text-emerald-400">{customSuccess}</div>}
              <button
                type="button"
                onClick={handleInstallCustom}
                className="w-full py-1.5 rounded-lg bg-gradient-to-r from-cyan-600 to-blue-600 hover:brightness-110 text-xs font-semibold text-white cursor-pointer"
              >
                Validate & Install Extension
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
