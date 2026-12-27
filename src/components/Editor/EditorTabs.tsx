import React, { useEffect, useRef } from 'react';
import { X, Wand2, Pipette } from 'lucide-react';
import { IconThemeId } from '../../types/ide';
import { FileIcon } from '../../utils/fileIcons';
import { basename } from '../../utils/pathUtils';

interface EditorTabsProps {
  openTabs: string[];
  activeTab: string | null;
  dirtyTabs: Set<string>;
  iconTheme: IconThemeId;
  showFormatBtn?: boolean;
  showColorPickerBtn?: boolean;
  onSelectTab: (path: string) => void;
  onCloseTab: (path: string) => void;
  onFormat: () => void;
  onOpenColorPicker: () => void;
}

export function EditorTabs({
  openTabs,
  activeTab,
  dirtyTabs,
  iconTheme,
  showFormatBtn = true,
  showColorPickerBtn = true,
  onSelectTab,
  onCloseTab,
  onFormat,
  onOpenColorPicker,
}: EditorTabsProps): React.ReactElement {
  const activeTabRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
  }, [activeTab, openTabs.length]);

  return (
    <div
      className="h-9 shrink-0 flex items-center justify-between border-b select-none overflow-hidden"
      style={{
        backgroundColor: 'var(--tx-bg-chrome)',
        borderColor: 'var(--tx-border)',
      }}
    >
      <div className="flex items-center overflow-x-auto overflow-y-hidden h-full flex-1 min-w-0">
        {openTabs.map((path) => {
          const isActive = path === activeTab;
          const isDirty = dirtyTabs.has(path);
          return (
            <div
              key={path}
              ref={isActive ? activeTabRef : undefined}
              role="tab"
              aria-selected={isActive}
              onClick={() => onSelectTab(path)}
              className={`group relative h-full inline-flex items-center gap-1.5 px-2.5 text-xs border-r cursor-pointer shrink-0 max-w-[165px] transition-colors ${
                isActive ? 'text-white font-medium' : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              style={{
                borderColor: 'var(--tx-border)',
                backgroundColor: isActive ? 'var(--tx-bg-editor)' : 'transparent',
              }}
              title={path}
            >
              {isActive && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px]"
                  style={{ background: 'linear-gradient(90deg, #00e5ff, #3b82f6, #8b5cf6)' }}
                />
              )}
              <FileIcon path={path} theme={iconTheme} className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{basename(path)}</span>
              {isDirty && <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 shrink-0" title="Unsaved changes" />}
              <button
                type="button"
                onClick={(ev) => {
                  ev.stopPropagation();
                  onCloseTab(path);
                }}
                aria-label={`Close ${basename(path)}`}
                className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-white opacity-70 group-hover:opacity-100 cursor-pointer shrink-0"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          );
        })}
      </div>

      {activeTab && (
        <div
          className="hidden sm:flex items-center gap-0.5 px-1.5 border-l h-full shrink-0"
          style={{ borderColor: 'var(--tx-border)' }}
        >
          {showColorPickerBtn && (
            <button
              type="button"
              onClick={onOpenColorPicker}
              title="Insert Color (Color Picker Extension)"
              className="p-1.5 rounded text-pink-300/80 hover:text-pink-200 hover:bg-white/5 cursor-pointer"
            >
              <Pipette className="w-3.5 h-3.5" />
            </button>
          )}
          {showFormatBtn && (
            <button
              type="button"
              onClick={onFormat}
              title="Format Document (Shift+Alt+F)"
              className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-medium text-cyan-300/90 hover:text-cyan-200 hover:bg-white/5 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Format</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
