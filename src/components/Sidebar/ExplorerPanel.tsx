import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  FolderPlus,
  Pencil,
  Trash2,
  Upload,
  Archive,
  Search,
  X,
  Puzzle,
  FolderInput,
  CloudOff,
  Loader2,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { IconThemeId, InstalledExtensionState, ProjectFile } from '../../types/ide';
import { FileSyncStatus } from '../../types/sync';
import { FileIcon, FolderIcon } from '../../utils/fileIcons';
import { basename, collectParentFolders, dirname, isProtectedSystemPath, normalizePath, validateWorkspacePath } from '../../utils/pathUtils';
import { resolveExtensions } from '../../extensions/extensionManager';

interface TreeNode {
  name: string;
  path: string;
  kind: 'folder' | 'file';
  children: TreeNode[];
  file?: ProjectFile;
}

function buildTree(files: ProjectFile[], folders: string[]): TreeNode[] {
  const root: TreeNode = { name: '', path: '', kind: 'folder', children: [] };
  const folderMap = new Map<string, TreeNode>([['', root]]);

  const ensureFolder = (folderPath: string): TreeNode => {
    const clean = normalizePath(folderPath);
    if (!clean) return root;
    const existing = folderMap.get(clean);
    if (existing) return existing;
    const parent = ensureFolder(dirname(clean));
    const node: TreeNode = {
      name: basename(clean),
      path: clean,
      kind: 'folder',
      children: [],
    };
    parent.children.push(node);
    folderMap.set(clean, node);
    return node;
  };

  for (const d of folders) ensureFolder(d);
  const seenFiles = new Set<string>();
  for (const f of files) {
    const clean = normalizePath(f.path);
    if (!clean || seenFiles.has(clean)) continue;
    seenFiles.add(clean);
    for (const p of collectParentFolders(clean)) ensureFolder(p);
    const parent = ensureFolder(dirname(clean));
    parent.children.push({
      name: basename(clean),
      path: clean,
      kind: 'file',
      children: [],
      file: f,
    });
  }

  const sortNodes = (nodes: TreeNode[]) => {
    nodes.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const n of nodes) if (n.children.length > 0) sortNodes(n.children);
  };
  sortNodes(root.children);
  return root.children;
}

function countFolderContents(
  folderPath: string,
  files: ProjectFile[],
  folders: string[]
): { fileCount: number; subFolderCount: number } {
  const prefix = `${normalizePath(folderPath)}/`;
  const fileCount = files.filter((f) => normalizePath(f.path).startsWith(prefix)).length;
  const subFolderSet = new Set<string>();
  for (const d of folders) {
    const norm = normalizePath(d);
    if (norm.startsWith(prefix)) subFolderSet.add(norm);
  }
  for (const f of files) {
    const norm = normalizePath(f.path);
    if (norm.startsWith(prefix)) {
      for (const p of collectParentFolders(norm)) {
        if (p.startsWith(prefix)) subFolderSet.add(p);
      }
    }
  }
  return { fileCount, subFolderCount: subFolderSet.size };
}

interface ExplorerPanelProps {
  projectName: string;
  files: ProjectFile[];
  folders: string[];
  activeTab: string | null;
  iconTheme: IconThemeId;
  extensionStates: Map<string, InstalledExtensionState>;
  fileSyncStatuses?: Record<string, FileSyncStatus>;
  showQuickExtensions?: boolean;
  onOpenFile: (path: string) => void;
  onCreateFile: (path: string) => void;
  onCreateFolder: (path: string) => void;
  onRenamePath: (oldPath: string, newPath: string, isFolder: boolean) => void;
  onDeletePath: (path: string, isFolder: boolean) => void;
  onDeleteProject?: () => void;
  onDuplicateFile: (path: string) => void;
  onDownloadFile: (file: ProjectFile) => void;
  onUploadFiles: (fileList: FileList, targetFolder?: string) => void;
  onImportZip: (file: File) => void;
  onDownloadZip: () => void;
  onMoveItem: (srcPath: string, targetFolder: string, isFolder: boolean) => void;
  onInstallExtension: (id: string) => void;
  onOpenExtensionsPanel: () => void;
  onRequestPrompt: (opts: {
    title: string;
    label: string;
    defaultValue?: string;
    placeholder?: string;
    onConfirm: (value: string) => void;
  }) => void;
  onRequestConfirm: (opts: {
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => void;
  }) => void;
}

export function ExplorerPanel({
  projectName,
  files,
  folders,
  activeTab,
  iconTheme,
  extensionStates,
  fileSyncStatuses,
  showQuickExtensions = true,
  onOpenFile,
  onCreateFile,
  onCreateFolder,
  onRenamePath,
  onDeletePath,
  onDeleteProject,
  onDuplicateFile,
  onDownloadFile,
  onUploadFiles,
  onImportZip,
  onDownloadZip,
  onMoveItem,
  onInstallExtension,
  onOpenExtensionsPanel,
  onRequestPrompt,
  onRequestConfirm,
}: ExplorerPanelProps): React.ReactElement {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['src', 'data', 'assets']));
  const [filterText, setFilterText] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  const [dragOverFolder, setDragOverFolder] = useState<string | null>(null);
  const [extFilter, setExtFilter] = useState('');
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);

  const tree = useMemo(() => buildTree(files, folders), [files, folders]);

  const filteredFiles = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return null;
    return files
      .filter((f) => f.path.toLowerCase().includes(q))
      .sort((a, b) => a.path.localeCompare(b.path));
  }, [files, filterText]);

  const toggleFolder = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleNewFile = (parent = '') => {
    onRequestPrompt({
      title: 'New File',
      label: parent ? `Create file inside "${parent}/"` : 'Create file in project root',
      placeholder: parent ? `${parent}/utils.js` : 'src/helper.js',
      defaultValue: parent ? `${parent}/` : '',
      onConfirm: (val) => {
        if (!val.trim()) return;
        const checked = validateWorkspacePath(val);
        onCreateFile(val);
        if (checked.valid) {
          const p = dirname(checked.path);
          if (p) setExpanded((prev) => new Set([...prev, ...collectParentFolders(checked.path)]));
        }
      },
    });
  };

  const handleNewFolder = (parent = '') => {
    onRequestPrompt({
      title: 'New Folder',
      label: parent ? `Create folder inside "${parent}/"` : 'Create folder in project root',
      placeholder: parent ? `${parent}/components` : 'assets',
      defaultValue: parent ? `${parent}/` : '',
      onConfirm: (val) => {
        if (!val.trim()) return;
        const checked = validateWorkspacePath(val);
        onCreateFolder(val);
        if (checked.valid) {
          setExpanded((prev) => new Set([...prev, ...collectParentFolders(checked.path), checked.path]));
        }
      },
    });
  };

  const handleDropOnFolder = (ev: React.DragEvent, targetFolder: string) => {
    ev.preventDefault();
    ev.stopPropagation();
    setDragOverFolder(null);
    if (ev.dataTransfer.files && ev.dataTransfer.files.length > 0) {
      const first = ev.dataTransfer.files[0];
      if (ev.dataTransfer.files.length === 1 && first.name.toLowerCase().endsWith('.zip')) {
        onImportZip(first);
      } else {
        onUploadFiles(ev.dataTransfer.files, targetFolder);
      }
      return;
    }
    const payload = ev.dataTransfer.getData('application/x-trizhax-path');
    if (payload) {
      try {
        const parsed = JSON.parse(payload) as { path: string; isFolder: boolean };
        if (parsed.path && parsed.path !== targetFolder) {
          onMoveItem(parsed.path, targetFolder, parsed.isFolder);
        }
      } catch {
      }
    }
  };

  const quickExtensions = useMemo(() => {
    const all = resolveExtensions(extensionStates);
    const q = extFilter.trim().toLowerCase();
    const list = q
      ? all.filter((e) => e.manifest.name.toLowerCase().includes(q) || e.manifest.description.toLowerCase().includes(q))
      : all;
    return list.slice(0, 4);
  }, [extensionStates, extFilter]);

  const renderNode = (node: TreeNode, depth: number): React.ReactElement => {
    const isFolder = node.kind === 'folder';
    const isOpen = expanded.has(node.path);
    const isActive = !isFolder && activeTab === node.path;
    const isDragTarget = isFolder && dragOverFolder === node.path;
    const isProtected = isProtectedSystemPath(node.path);

    return (
      <div key={node.path}>
        <div
          draggable
          onDragStart={(ev) => {
            ev.dataTransfer.setData(
              'application/x-trizhax-path',
              JSON.stringify({ path: node.path, isFolder })
            );
            ev.dataTransfer.effectAllowed = 'move';
          }}
          onDragOver={(ev) => {
            ev.preventDefault();
            if (isFolder) setDragOverFolder(node.path);
          }}
          onDragLeave={() => {
            if (isFolder && dragOverFolder === node.path) setDragOverFolder(null);
          }}
          onDrop={(ev) => {
            if (isFolder) handleDropOnFolder(ev, node.path);
          }}
          onClick={() => (isFolder ? toggleFolder(node.path) : onOpenFile(node.path))}
          className={`group flex items-center justify-between gap-1 pr-1.5 py-1.5 rounded-lg text-xs cursor-pointer transition-colors select-none ${
            isActive
              ? 'bg-blue-500/25 text-white border border-cyan-400/30'
              : isDragTarget
              ? 'bg-cyan-500/20 border border-dashed border-cyan-400'
              : 'text-slate-300 hover:bg-white/5 border border-transparent'
          }`}
          style={{ paddingLeft: `${8 + depth * 13}px` }}
          title={node.path}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {isFolder ? (
              <>
                {isOpen ? (
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <FolderIcon open={isOpen} theme={iconTheme} className="w-4 h-4 shrink-0" />
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" />
                <FileIcon path={node.path} theme={iconTheme} className="w-4 h-4 shrink-0" />
              </>
            )}
            <span className="truncate">{node.name}</span>
            {!isFolder && fileSyncStatuses && fileSyncStatuses[node.path] && (() => {
              const st = fileSyncStatuses[node.path];
              if (st === 'syncing') {
                return <Loader2 className="w-3 h-3 animate-spin text-cyan-400 shrink-0" aria-label="Syncing" />;
              }
              if (st === 'synced') {
                return <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400/85 shrink-0" aria-label="Synced to Google Drive" />;
              }
              if (st === 'conflict' || st === 'failed') {
                return <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" aria-label={st === 'conflict' ? 'Sync conflict' : 'Sync failed'} />;
              }
              if (st === 'offline') {
                return <CloudOff className="w-2.5 h-2.5 text-slate-400 shrink-0" aria-label="Queued offline" />;
              }
              return <span className="w-1.5 h-1.5 rounded-full bg-amber-400/70 shrink-0" title="Saved locally" />;
            })()}
          </div>

          <div
            className="flex lg:hidden lg:group-hover:flex lg:group-focus-within:flex items-center gap-0.5 shrink-0 bg-[#0d1424]/90 rounded px-0.5"
            onClick={(ev) => ev.stopPropagation()}
          >
            {isFolder ? (
              <>
                <button
                  type="button"
                  onClick={() => handleNewFile(node.path)}
                  className="p-1 text-slate-400 hover:text-cyan-300 rounded cursor-pointer"
                  title="New file here"
                  aria-label={`New file in ${node.path}`}
                >
                  <FilePlus2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleNewFolder(node.path)}
                  className="p-1 text-slate-400 hover:text-cyan-300 rounded cursor-pointer"
                  title="New subfolder"
                  aria-label={`New folder in ${node.path}`}
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onDuplicateFile(node.path)}
                  className="p-1 text-slate-400 hover:text-cyan-300 rounded cursor-pointer"
                  title="Duplicate file"
                  aria-label={`Duplicate ${node.path}`}
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => node.file && onDownloadFile(node.file)}
                  className="p-1 text-slate-400 hover:text-emerald-300 rounded cursor-pointer"
                  title="Download file"
                  aria-label={`Download ${node.path}`}
                >
                  <Download className="w-3 h-3" />
                </button>
              </>
            )}
            <button
              type="button"
              disabled={isProtected}
              onClick={() =>
                onRequestPrompt({
                  title: isFolder ? 'Rename Folder' : 'Rename / Move File',
                  label: `Enter new path for "${node.path}"`,
                  defaultValue: node.path,
                  onConfirm: (val) => {
                    if (!val.trim()) return;
                    const checked = validateWorkspacePath(val);
                    if (checked.valid && checked.path === node.path) return;
                    onRenamePath(node.path, val, isFolder);
                    if (checked.valid && isFolder) {
                      const fromPrefix = `${node.path}/`;
                      setExpanded((prev) => {
                        const next = new Set<string>();
                        for (const d of prev) {
                          if (d === node.path) next.add(checked.path);
                          else if (d.startsWith(fromPrefix)) next.add(`${checked.path}/${d.slice(fromPrefix.length)}`);
                          else next.add(d);
                        }
                        return next;
                      });
                    }
                  },
                })
              }
              className="p-1 text-slate-400 hover:text-amber-300 rounded cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              title={isProtected ? 'Protected system path' : 'Rename / Move'}
              aria-label={`Rename ${node.path}`}
            >
              <Pencil className="w-3 h-3" />
            </button>
            <button
              type="button"
              disabled={isProtected}
              onClick={() => {
                if (isFolder) {
                  const { fileCount, subFolderCount } = countFolderContents(node.path, files, folders);
                  const message =
                    fileCount === 0 && subFolderCount === 0
                      ? `Permanently delete empty folder "${node.path}"?`
                      : `Permanently delete folder "${node.path}" containing ${fileCount} file${fileCount === 1 ? '' : 's'}${
                          subFolderCount > 0
                            ? ` and ${subFolderCount} subfolder${subFolderCount === 1 ? '' : 's'}`
                            : ''
                        }?`;
                  onRequestConfirm({
                    title: fileCount === 0 && subFolderCount === 0 ? 'Delete Empty Folder?' : 'Delete Folder?',
                    message,
                    confirmLabel: 'Delete',
                    onConfirm: () => {
                      onDeletePath(node.path, true);
                      const prefix = `${node.path}/`;
                      setExpanded((prev) => {
                        const next = new Set<string>();
                        for (const d of prev) {
                          if (d !== node.path && !d.startsWith(prefix)) next.add(d);
                        }
                        return next;
                      });
                    },
                  });
                } else {
                  onRequestConfirm({
                    title: 'Delete File?',
                    message: `Permanently delete file "${node.path}"?`,
                    confirmLabel: 'Delete',
                    onConfirm: () => onDeletePath(node.path, false),
                  });
                }
              }}
              className="p-1 text-slate-400 hover:text-rose-400 rounded cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              title={isProtected ? 'Protected system path' : 'Delete'}
              aria-label={`Delete ${node.path}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        </div>
        {isFolder && isOpen && <div>{node.children.map((c) => renderNode(c, depth + 1))}</div>}
      </div>
    );
  };

  return (
    <div
      className="h-full flex flex-col overflow-hidden"
      onDragOver={(ev) => {
        ev.preventDefault();
        setDragOverFolder('');
      }}
      onDragLeave={() => setDragOverFolder(null)}
      onDrop={(ev) => handleDropOnFolder(ev, '')}
    >
      <div
        className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
        style={{ borderColor: 'var(--tx-border)' }}
      >
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
          Explorer
        </span>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => handleNewFile('')}
            className="p-1.5 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
            title="New File"
            aria-label="New File"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => handleNewFolder('')}
            className="p-1.5 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
            title="New Folder"
            aria-label="New Folder"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowFilter((v) => !v)}
            className={`p-1.5 rounded-md hover:bg-white/5 cursor-pointer ${
              showFilter ? 'text-cyan-300' : 'text-slate-400 hover:text-cyan-300'
            }`}
            title="Filter files"
            aria-label="Filter files"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="p-1.5 rounded-md text-slate-400 hover:text-cyan-300 hover:bg-white/5 cursor-pointer"
            title="Upload files"
            aria-label="Upload files"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => zipInputRef.current?.click()}
            className="p-1.5 rounded-md text-slate-400 hover:text-purple-300 hover:bg-white/5 cursor-pointer"
            title="Import ZIP project"
            aria-label="Import ZIP project"
          >
            <FolderInput className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDownloadZip}
            className="p-1.5 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-white/5 cursor-pointer"
            title="Export project as ZIP"
            aria-label="Export project as ZIP"
          >
            <Archive className="w-3.5 h-3.5" />
          </button>
        </div>
        <input
          ref={uploadInputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(ev) => {
            if (ev.target.files && ev.target.files.length > 0) {
              onUploadFiles(ev.target.files, '');
            }
            ev.target.value = '';
          }}
        />
        <input
          ref={zipInputRef}
          type="file"
          accept=".zip,application/zip"
          className="hidden"
          onChange={(ev) => {
            const f = ev.target.files?.[0];
            if (f) onImportZip(f);
            ev.target.value = '';
          }}
        />
      </div>

      {showFilter && (
        <div className="px-2.5 py-1.5 border-b shrink-0" style={{ borderColor: 'var(--tx-border)' }}>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/30 border border-slate-700/60">
            <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              placeholder="Filter file name..."
              className="w-full bg-transparent text-xs text-slate-100 placeholder-slate-500 outline-none"
            />
            {filterText && (
              <button type="button" onClick={() => setFilterText('')} className="text-slate-400 hover:text-white cursor-pointer">
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-2 py-2 space-y-0.5 min-h-0">
        <div
          className={`flex items-center justify-between gap-1.5 px-2 py-1 rounded-lg text-xs font-semibold text-slate-200 mb-1 ${
            dragOverFolder === '' ? 'bg-cyan-500/15 border border-dashed border-cyan-400' : ''
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <FolderIcon open theme={iconTheme} className="w-4 h-4 shrink-0" />
            <span className="truncate">{projectName}/</span>
          </div>
          {onDeleteProject && (
            <button
              type="button"
              onClick={() =>
                onRequestConfirm({
                  title: 'Delete Project?',
                  message: `Permanently delete project "${projectName}" and all of its files and folders from local storage?`,
                  confirmLabel: 'Delete',
                  onConfirm: onDeleteProject,
                })
              }
              className="p-1 rounded text-slate-400 hover:text-rose-400 hover:bg-white/5 shrink-0 cursor-pointer"
              title={`Delete project "${projectName}"`}
              aria-label={`Delete project ${projectName}`}
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>

        {filteredFiles ? (
          filteredFiles.length > 0 ? (
            filteredFiles.map((f) => (
              <button
                key={f.path}
                type="button"
                onClick={() => onOpenFile(f.path)}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-left cursor-pointer ${
                  activeTab === f.path
                    ? 'bg-blue-500/25 text-white border border-cyan-400/30'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                <FileIcon path={f.path} theme={iconTheme} />
                <div className="min-w-0">
                  <div className="truncate">{basename(f.path)}</div>
                  <div className="text-[10px] text-slate-500 truncate">{f.path}</div>
                </div>
              </button>
            ))
          ) : (
            <div className="px-3 py-4 text-xs text-slate-500 text-center">No matching files</div>
          )
        ) : tree.length > 0 ? (
          tree.map((node) => renderNode(node, 0))
        ) : (
          <div className="px-3 py-6 text-center text-xs text-slate-500">
            Empty project. Create a file or drop files / ZIP here.
          </div>
        )}

        <p className="px-2 pt-3 text-[10px] text-slate-500">
          Tip: Drag files to move into folders, or drop files / .zip archives here.
        </p>
      </div>

      {showQuickExtensions && (
        <div
          className="shrink-0 border-t px-2.5 py-2.5 space-y-2"
          style={{
            borderColor: 'var(--tx-border)',
            backgroundColor: 'rgba(8, 12, 24, 0.6)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
              <Puzzle className="w-3.5 h-3.5 text-purple-400" />
              Extensions
            </span>
            <button
              type="button"
              onClick={onOpenExtensionsPanel}
              className="text-[10px] text-cyan-400 hover:underline cursor-pointer"
            >
              Manage all
            </button>
          </div>
          <div className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/35 border border-slate-700/60">
            <Search className="w-3 h-3 text-slate-400 shrink-0" />
            <input
              value={extFilter}
              onChange={(e) => setExtFilter(e.target.value)}
              placeholder="Search extensions..."
              className="w-full bg-transparent text-[11px] text-slate-100 placeholder-slate-500 outline-none"
            />
          </div>
          <div className="space-y-1.5">
            {quickExtensions.map(({ manifest, installed, enabled }) => (
              <div
                key={manifest.id}
                className="flex items-center justify-between gap-2 px-1.5 py-1 rounded-lg hover:bg-white/5"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 text-[10px] font-bold border"
                    style={{
                      color: manifest.color,
                      backgroundColor: `${manifest.color}1e`,
                      borderColor: `${manifest.color}44`,
                    }}
                  >
                    {manifest.name.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-slate-100 truncate leading-tight">
                      {manifest.name}
                    </div>
                    <div className="text-[9.5px] text-slate-400 truncate leading-tight">
                      {manifest.category}
                    </div>
                  </div>
                </div>
                {installed ? (
                  <button
                    type="button"
                    onClick={onOpenExtensionsPanel}
                    className="px-2 py-0.5 rounded-md text-[10px] font-semibold border border-emerald-500/35 bg-emerald-500/15 text-emerald-300 shrink-0 cursor-pointer"
                  >
                    {enabled ? 'Active' : 'Off'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onInstallExtension(manifest.id)}
                    className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-600 hover:bg-blue-500 text-white shrink-0 cursor-pointer"
                  >
                    Install
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
