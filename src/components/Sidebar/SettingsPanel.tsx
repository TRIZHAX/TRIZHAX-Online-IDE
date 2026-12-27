import React, { useState } from 'react';
import { Cloud, HardDrive, RefreshCw, CheckCircle2, XCircle, Loader2 } from 'lucide-react';
import { CloudHealthInfo, EditorSettings, IconThemeId, ThemeId } from '../../types/ide';
import { ICON_THEMES, IDE_THEMES } from '../../constants/themes';
import { probeCloudRunner } from '../../runtimes/cloudAdapter';

interface SettingsPanelProps {
  settings: EditorSettings;
  cloudHealth: CloudHealthInfo | null;
  onUpdateSettings: (patch: Partial<EditorSettings>) => void;
  onCloudHealthChange: (health: CloudHealthInfo) => void;
  onOpenStorage: () => void;
  onOpenGoogleDrive?: () => void;
  googleEmail?: string | null;
}

export function SettingsPanel({
  settings,
  cloudHealth,
  onUpdateSettings,
  onCloudHealthChange,
  onOpenStorage,
  onOpenGoogleDrive,
  googleEmail,
}: SettingsPanelProps): React.ReactElement {
  const [testingCloud, setTestingCloud] = useState(false);

  const handleTestCloud = async () => {
    setTestingCloud(true);
    const res = await probeCloudRunner(settings.cloudRunnerUrl);
    onCloudHealthChange(res);
    setTestingCloud(false);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 py-2.5 border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Settings
        </span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        <section className="space-y-2">
          <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-cyan-300">Appearance</h3>
          <label className="block space-y-1">
            <span className="text-slate-300">Color Theme</span>
            <select
              value={settings.theme}
              onChange={(e) => onUpdateSettings({ theme: e.target.value as ThemeId })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700 text-slate-100 outline-none"
            >
              {IDE_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-slate-300">File Icon Theme</span>
            <select
              value={settings.iconTheme}
              onChange={(e) => onUpdateSettings({ iconTheme: e.target.value as IconThemeId })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700 text-slate-100 outline-none"
            >
              {ICON_THEMES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-cyan-300">Monaco Editor</h3>
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Font Size ({settings.fontSize}px)</span>
            <input
              type="range"
              min={11}
              max={24}
              value={settings.fontSize}
              onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
              className="w-28 accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Tab Size</span>
            <select
              value={settings.tabSize}
              onChange={(e) => onUpdateSettings({ tabSize: Number(e.target.value) })}
              className="px-2 py-1 rounded bg-black/40 border border-slate-700 text-slate-100"
            >
              <option value={2}>2 spaces</option>
              <option value={4}>4 spaces</option>
            </select>
          </label>
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Line Numbers</span>
            <select
              value={settings.lineNumbers}
              onChange={(e) => onUpdateSettings({ lineNumbers: e.target.value as 'on' | 'off' | 'relative' })}
              className="px-2 py-1 rounded bg-black/40 border border-slate-700 text-slate-100"
            >
              <option value="on">On</option>
              <option value="relative">Relative</option>
              <option value="off">Off</option>
            </select>
          </label>
          {[
            { label: 'Show Minimap', checked: settings.minimap, key: 'minimap' as const },
            { label: 'Word Wrap', checked: settings.wordWrap === 'on', toggle: () => onUpdateSettings({ wordWrap: settings.wordWrap === 'on' ? 'off' : 'on' }) },
            { label: 'Font Ligatures', checked: settings.fontLigatures, key: 'fontLigatures' as const },
            { label: 'Format on Save (Prettier)', checked: settings.formatOnSave, key: 'formatOnSave' as const },
            { label: 'Live Server Auto-Reload', checked: settings.liveServerAutoReload, key: 'liveServerAutoReload' as const },
          ].map((item) => (
            <label key={item.label} className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-slate-300">{item.label}</span>
              <input
                type="checkbox"
                checked={item.checked}
                onChange={() =>
                  item.toggle ? item.toggle() : onUpdateSettings({ [item.key]: !item.checked })
                }
                className="w-4 h-4 accent-cyan-400"
              />
            </label>
          ))}
        </section>

        <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-cyan-300">Auto-Save & Local Storage</h3>
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Save Delay</span>
            <select
              value={settings.autoSaveDelayMs}
              onChange={(e) => onUpdateSettings({ autoSaveDelayMs: Number(e.target.value) })}
              className="px-2 py-1 rounded bg-black/40 border border-slate-700 text-slate-100"
            >
              <option value={300}>Fast (300ms)</option>
              <option value={650}>Normal (650ms)</option>
              <option value={1500}>Relaxed (1.5s)</option>
            </select>
          </label>
          <button
            type="button"
            onClick={onOpenStorage}
            className="w-full py-2 rounded-lg border border-cyan-400/35 bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-200 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <HardDrive className="w-3.5 h-3.5" />
            Manage Storage & Backups
          </button>
        </section>

        <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-emerald-300">
            Google Account &amp; Drive Sync
          </h3>
          <div className="text-[11px] text-slate-400">
            {googleEmail ? (
              <>Connected: <span className="text-cyan-300 font-medium">{googleEmail}</span></>
            ) : (
              'Guest Mode (local browser storage only)'
            )}
          </div>
          <label className="flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-slate-300">Automatic Google Drive Sync</span>
            <input
              type="checkbox"
              checked={settings.googleAutoSync}
              onChange={() => onUpdateSettings({ googleAutoSync: !settings.googleAutoSync })}
              className="w-4 h-4 accent-cyan-400"
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            <span className="text-slate-300">Sync Debounce</span>
            <select
              value={settings.googleSyncDebounceMs}
              onChange={(e) => onUpdateSettings({ googleSyncDebounceMs: Number(e.target.value) })}
              className="px-2 py-1 rounded bg-black/40 border border-slate-700 text-slate-100"
            >
              <option value={1000}>1.0s (Fast)</option>
              <option value={1800}>1.8s (Balanced)</option>
              <option value={3000}>3.0s (Battery saver)</option>
            </select>
          </label>
          {onOpenGoogleDrive && (
            <button
              type="button"
              onClick={onOpenGoogleDrive}
              className="w-full py-2 rounded-lg border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-200 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Cloud className="w-3.5 h-3.5" />
              Open Google Drive Panel
            </button>
          )}
        </section>

        <section className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--tx-border)' }}>
          <h3 className="text-[10.5px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5" />
            Cloud Linux & Desktop GUI Runner
          </h3>
          <label className="block space-y-1">
            <span className="text-slate-300">Runner Endpoint URL</span>
            <input
              value={settings.cloudRunnerUrl}
              onChange={(e) => onUpdateSettings({ cloudRunnerUrl: e.target.value })}
              placeholder="http://localhost:8787"
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700 text-slate-100 font-mono text-[11px] outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-slate-300">Access Token (optional)</span>
            <input
              type="password"
              value={settings.cloudRunnerToken}
              onChange={(e) => onUpdateSettings({ cloudRunnerToken: e.target.value })}
              placeholder="Bearer token if configured"
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700 text-slate-100 font-mono text-[11px] outline-none"
            />
          </label>
          <button
            type="button"
            disabled={testingCloud}
            onClick={handleTestCloud}
            className="w-full py-1.5 rounded-lg bg-purple-600/80 hover:bg-purple-500 text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {testingCloud ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Test Cloud Runner Connection
          </button>
          {cloudHealth && (
            <div
              className={`p-2 rounded-lg border text-[10.5px] flex items-start gap-1.5 ${
                cloudHealth.reachable
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                  : 'border-amber-500/35 bg-amber-500/10 text-amber-200'
              }`}
            >
              {cloudHealth.reachable ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-emerald-400" />
              ) : (
                <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
              )}
              <div>
                {cloudHealth.reachable
                  ? `Connected! Desktop GUI (noVNC): ${cloudHealth.desktopGui ? 'Available' : 'Off'}.`
                  : cloudHealth.error || 'Not reachable.'}
              </div>
            </div>
          )}

          <label className="block space-y-1 pt-2">
            <span className="text-slate-300">Pyodide CDN / Self-Host URL</span>
            <input
              value={settings.pyodideIndexUrl}
              onChange={(e) => onUpdateSettings({ pyodideIndexUrl: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded-lg bg-black/40 border border-slate-700 text-slate-100 font-mono text-[10px] outline-none"
            />
          </label>
        </section>
      </div>
    </div>
  );
}
