import React from 'react';
import {
  FileCode2,
  FileJson,
  FileText,
  FileType,
  Folder,
  FolderOpen,
  Image,
  Database,
  Terminal,
  Settings2,
} from 'lucide-react';
import { IconThemeId } from '../types/ide';
import { extname, basename } from './pathUtils';

export function FileIcon({
  path,
  theme = 'cyber-neon',
  className = 'w-4 h-4 shrink-0',
}: {
  path: string;
  theme?: IconThemeId;
  className?: string;
}): React.ReactElement {
  const ext = extname(path);
  const base = basename(path).toLowerCase();

  if (theme === 'minimal') {
    if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp'].includes(ext)) {
      return <Image className={`${className} text-slate-400`} />;
    }
    if (['.sql', '.db', '.sqlite'].includes(ext)) {
      return <Database className={`${className} text-slate-400`} />;
    }
    if (['.sh', '.bash'].includes(ext)) {
      return <Terminal className={`${className} text-slate-400`} />;
    }
    if (['.json', '.yaml', '.yml', '.toml', '.ini', '.env'].includes(ext)) {
      return <Settings2 className={`${className} text-slate-400`} />;
    }
    if (['.md', '.txt'].includes(ext)) {
      return <FileText className={`${className} text-slate-400`} />;
    }
    return <FileCode2 className={`${className} text-slate-400`} />;
  }

  const badge = (label: string, color: string, bg: string) => (
    <span
      className={`inline-flex items-center justify-center rounded-[4px] font-mono font-bold text-[8.5px] leading-none shrink-0 ${
        theme === 'cyber-neon' ? 'border' : ''
      }`}
      style={{
        width: 16,
        height: 16,
        color,
        backgroundColor: bg,
        borderColor: theme === 'cyber-neon' ? `${color}66` : 'transparent',
        boxShadow: theme === 'cyber-neon' ? `0 0 6px ${color}33` : undefined,
      }}
    >
      {label}
    </span>
  );

  if (ext === '.py' || ext === '.pyw') return badge('PY', '#38bdf8', 'rgba(56,189,248,0.16)');
  if (ext === '.js' || ext === '.mjs' || ext === '.cjs') return badge('JS', '#facc15', 'rgba(250,204,21,0.16)');
  if (ext === '.ts' || ext === '.mts') return badge('TS', '#60a5fa', 'rgba(96,165,250,0.18)');
  if (ext === '.tsx' || ext === '.jsx') return badge('RX', '#00e5ff', 'rgba(0,229,255,0.16)');
  if (ext === '.html' || ext === '.htm') return badge('HT', '#fb923c', 'rgba(251,146,60,0.18)');
  if (ext === '.css' || ext === '.scss') return badge('CS', '#c084fc', 'rgba(192,132,252,0.18)');
  if (ext === '.cpp' || ext === '.cc' || ext === '.hpp') return badge('C+', '#818cf8', 'rgba(129,140,248,0.18)');
  if (ext === '.c' || ext === '.h') return badge('C', '#60a5fa', 'rgba(96,165,250,0.18)');
  if (ext === '.java') return badge('JV', '#fb923c', 'rgba(251,146,60,0.18)');
  if (ext === '.cs') return badge('C#', '#a78bfa', 'rgba(167,139,250,0.18)');
  if (ext === '.php') return badge('PH', '#93c5fd', 'rgba(147,197,253,0.18)');
  if (ext === '.go') return badge('GO', '#22d3ee', 'rgba(34,211,238,0.18)');
  if (ext === '.rs') return badge('RS', '#f97316', 'rgba(249,115,22,0.18)');
  if (ext === '.rb') return badge('RB', '#fb7185', 'rgba(251,113,133,0.18)');
  if (ext === '.kt') return badge('KT', '#c084fc', 'rgba(192,132,252,0.18)');
  if (ext === '.dart') return badge('DT', '#38bdf8', 'rgba(56,189,248,0.18)');
  if (ext === '.sql') return <Database className={`${className} text-teal-400`} />;
  if (ext === '.sh' || ext === '.bash') return <Terminal className={`${className} text-emerald-400`} />;
  if (ext === '.json') return <FileJson className={`${className} text-amber-400`} />;
  if (ext === '.md') return <FileType className={`${className} text-sky-300`} />;
  if (['.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp', '.ico'].includes(ext)) {
    return <Image className={`${className} text-pink-400`} />;
  }
  if (base === 'requirements.txt' || ext === '.txt') {
    return <FileText className={`${className} text-slate-300`} />;
  }
  return <FileCode2 className={`${className} text-cyan-300`} />;
}

export function FolderIcon({
  open,
  theme = 'cyber-neon',
  className = 'w-4 h-4 shrink-0',
}: {
  open: boolean;
  theme?: IconThemeId;
  className?: string;
}): React.ReactElement {
  const colorClass =
    theme === 'minimal'
      ? 'text-slate-400'
      : open
      ? 'text-cyan-400'
      : 'text-amber-400/90';
  return open ? (
    <FolderOpen className={`${className} ${colorClass}`} />
  ) : (
    <Folder className={`${className} ${colorClass}`} />
  );
}
