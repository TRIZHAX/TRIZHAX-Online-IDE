import React from 'react';
import { Code2, FolderTree, Terminal, PlaySquare, Puzzle } from 'lucide-react';
import { MobileTab } from '../../types/ide';

interface MobileBottomNavProps {
  activeTab: MobileTab;
  problemCount: number;
  onSelect: (tab: MobileTab) => void;
}

export function MobileBottomNav({
  activeTab,
  problemCount,
  onSelect,
}: MobileBottomNavProps): React.ReactElement {
  const items: { id: MobileTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'editor', label: 'Editor', icon: <Code2 className="w-5 h-5" /> },
    { id: 'files', label: 'Files', icon: <FolderTree className="w-5 h-5" /> },
    {
      id: 'terminal',
      label: 'Terminal',
      icon: <Terminal className="w-5 h-5" />,
      badge: problemCount > 0 ? problemCount : undefined,
    },
    { id: 'preview', label: 'Preview', icon: <PlaySquare className="w-5 h-5" /> },
    { id: 'extensions', label: 'Add-ons', icon: <Puzzle className="w-5 h-5" /> },
  ];

  return (
    <nav
      aria-label="Mobile navigation"
      className="shrink-0 grid grid-cols-5 border-t pb-safe z-40 tx-glass"
      style={{
        backgroundColor: 'var(--tx-bg-chrome)',
        borderColor: 'var(--tx-border)',
      }}
    >
      {items.map((item) => {
        const active = activeTab === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-2 min-h-[54px] text-[10px] font-medium transition-colors ${
              active ? 'text-cyan-300' : 'text-slate-400 active:text-slate-200'
            }`}
          >
            {active && (
              <span
                className="absolute top-0 left-1/4 right-1/4 h-[2px] rounded-full"
                style={{ background: 'linear-gradient(90deg, #00e5ff, #8b5cf6)' }}
              />
            )}
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && (
              <span className="absolute top-1.5 right-3 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-bold flex items-center justify-center">
                {item.badge > 99 ? '99+' : item.badge}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );
}
