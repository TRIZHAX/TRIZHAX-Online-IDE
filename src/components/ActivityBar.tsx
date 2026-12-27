import React from 'react';
import {
  Files,
  Search,
  GitBranch,
  Cloud,
  Puzzle,
  Settings,
  HardDrive,
} from 'lucide-react';
import { SidebarView, StorageStats } from '../types/ide';
import { formatBytes } from '../storage/storageManager';

interface ActivityBarProps {
  activeView: SidebarView;
  sidebarOpen: boolean;
  gitChangesCount: number;
  cloudIssueCount?: number;
  problemCount: number;
  storageStats: StorageStats | null;
  onSelectView: (view: SidebarView) => void;
  onOpenStorage: () => void;
}

export function ActivityBar({
  activeView,
  sidebarOpen,
  gitChangesCount,
  cloudIssueCount = 0,
  storageStats,
  onSelectView,
  onOpenStorage,
}: ActivityBarProps): React.ReactElement {
  const items: { id: SidebarView; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'explorer', label: 'Explorer', icon: <Files className="w-5 h-5" /> },
    { id: 'search', label: 'Search', icon: <Search className="w-5 h-5" /> },
    {
      id: 'git',
      label: 'Git',
      icon: <GitBranch className="w-5 h-5" />,
      badge: gitChangesCount > 0 ? gitChangesCount : undefined,
    },
    {
      id: 'cloud',
      label: 'Drive',
      icon: <Cloud className="w-5 h-5" />,
      badge: cloudIssueCount > 0 ? cloudIssueCount : undefined,
    },
    { id: 'extensions', label: 'Extensions', icon: <Puzzle className="w-5 h-5" /> },
    { id: 'settings', label: 'Settings', icon: <Settings className="w-5 h-5" /> },
  ];

  const usage = storageStats?.usageBytes ?? 0;
  const quota = storageStats?.quotaBytes ?? 0;
  const pct = quota > 0 ? Math.min(100, Math.max(2, (usage / quota) * 100)) : 2;

  return (
    <nav
      aria-label="Workspace navigation"
      className="w-[62px] shrink-0 flex flex-col items-center justify-between py-2.5 border-r select-none"
      style={{
        backgroundColor: 'var(--tx-bg-chrome)',
        borderColor: 'var(--tx-border)',
      }}
    >
      <div className="flex flex-col items-center gap-1.5 w-full px-1.5">
        {items.map((item) => {
          const isActive = sidebarOpen && activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              title={item.label}
              aria-label={item.label}
              aria-pressed={isActive}
              className={`relative w-full py-2 rounded-xl flex flex-col items-center justify-center gap-1 text-[9.5px] font-medium transition-all cursor-pointer ${
                isActive
                  ? 'tx-neon-pill-active text-white'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
              }`}
            >
              {item.icon}
              <span className="leading-none">{item.label}</span>
              {item.badge !== undefined && (
                <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-cyan-400 text-[#041016] text-[9px] font-bold flex items-center justify-center">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={onOpenStorage}
        title="Manage local storage (IndexedDB, OPFS, Cache API)"
        className="w-[52px] p-1.5 rounded-xl border flex flex-col items-center gap-1 transition-all hover:border-cyan-400/50 cursor-pointer"
        style={{
          backgroundColor: 'rgba(15, 23, 42, 0.72)',
          borderColor: 'var(--tx-border)',
        }}
      >
        <HardDrive className="w-4 h-4 text-cyan-400" />
        <span className="text-[8.5px] font-semibold text-slate-300 leading-none">Storage</span>
        <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden mt-0.5">
          <div
            className="h-full rounded-full"
            style={{
              width: `${pct}%`,
              background: 'linear-gradient(90deg, #00e5ff, #3b82f6, #a855f7)',
            }}
          />
        </div>
        <span className="text-[8px] text-slate-400 leading-none truncate w-full text-center">
          {formatBytes(usage)}
        </span>
      </button>
    </nav>
  );
}
